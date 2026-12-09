// Presentation only: the existing window objects own the close interaction.
export const closeWindowMission = Object.freeze({
  number: 1,
  title: '열려 있는 창문 닫기',
  goal: '빗물이 교실 안으로 들어오지 않도록 안전하게 창문을 닫아주세요.',
});

export function createFloodMissions(ui, windows) {
  const targets = windows.filter(Boolean);
  let state = 'waiting';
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
      if (state !== 'active' || targets.some(window => window.isOpen)) return;
      state = 'completed';
      ui.record({ type: 'flood-window-closed', mission: closeWindowMission.number });
      ui.completeMission(undefined, { keep: true });
    },
  };
}
