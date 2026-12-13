// Presentation only: the existing window objects own the close interaction.
export const closeWindowMission = Object.freeze({
  number: 1,
  title: '열려 있는 창문 닫기',
  goal: '빗물이 교실 안으로 들어오지 않도록 안전하게 창문을 닫아주세요.',
});

const wetDeskMission = Object.freeze({
  number: 2,
  title: '젖은 책상 주변의 위험한 물건 찾기',
  goal: '젖은 책상 주변을 살펴보고 위험한 물건을 찾아보세요.',
});

const evacuationMission = Object.freeze({
  number: 3,
  title: '안전한 곳으로 대피하기',
  goal: '침수된 아래층을 피해 계단을 이용해 안전한 곳으로 이동하세요.',
});

export function evaluateFlood(events) {
  const actions = new Map([
    ['flood-window-closed', '열린 창문을 모두 닫았어요.'],
    ['flood-power-strip-found', '젖은 멀티탭의 위험을 확인했어요.'],
    ['flood-rooftop-reached', '계단을 이용해 옥상으로 대피했어요.'],
  ]);
  const completed = new Set(events.map(event => event.type));
  if (!completed.has('flood-rooftop-reached')) return;
  const strengths = [...actions].filter(([type]) => completed.has(type)).map(([, text]) => text);
  return { stars: strengths.length, strengths, improvements: [] };
}

export function createFloodMissions(ui, windows, onFirstWindowClosed, onAllWindowsClosed, onEvacuationComplete) {
  const targets = windows.filter(Boolean);
  let state = 'waiting';
  let firstCloseReported = false;
  let arrivedDuringWarning = false;
  function completeEvacuation() {
    if (state === 'hazard-feedback') { arrivedDuringWarning = true; return; }
    if (state !== 'evacuating') return;
    state = 'completed';
    ui.record({ type: 'flood-rooftop-reached', mission: evacuationMission.number });
    ui.completeMission(undefined, { keep: true });
    // The first frame presents the completed card. Start speech on the following frame.
    if (onEvacuationComplete) requestAnimationFrame(() => requestAnimationFrame(onEvacuationComplete));
  }
  return {
    get state() { return state; },
    // Called once the flood broadcast has finished.
    start() {
      if (state !== 'waiting') return;
      state = 'active';
      ui.mission(closeWindowMission);
    },
    // Completes when every target window has finished closing.
    update() {
      if (state !== 'active') return;
      let closedCount = 0;
      for (const window of targets) {
        if (!window.isOpen) closedCount++;
      }
      if (closedCount === 1 && !firstCloseReported) {
        firstCloseReported = true;
        onFirstWindowClosed?.();
      }
      if (closedCount < targets.length) return;
      state = 'window-feedback';
      ui.record({ type: 'flood-window-closed', mission: closeWindowMission.number });
      ui.completeMission(undefined, { keep: true });
      onAllWindowsClosed?.();
    },
    startWetDeskMission() {
      if (state !== 'window-feedback') return;
      state = 'finding-hazard';
      ui.mission(wetDeskMission, { immediate: true });
    },
    identifyPowerStrip() {
      if (state !== 'finding-hazard') return;
      state = 'hazard-feedback';
      ui.record({ type: 'flood-power-strip-found', mission: wetDeskMission.number });
      ui.completeMission(undefined, { keep: true });
    },
    startEvacuation() {
      if (state !== 'hazard-feedback') return;
      state = 'evacuating';
      ui.mission(evacuationMission, { immediate: true });
      if (arrivedDuringWarning) completeEvacuation();
    },
    completeEvacuation,
  };
}
