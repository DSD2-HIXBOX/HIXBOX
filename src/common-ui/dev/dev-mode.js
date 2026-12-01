import { Mesh, MeshStandardMaterial, Vector3, SphereGeometry } from 'three';
import { accents, scenarios } from '../config.js';
import { outlineDefaults, outlineLimits } from '../outline.js';
import './dev-mode.css';

const first = { number: 1, progress: 35, title: '테스트 · 미션 카드', goal: '목표 문구와 강조색을 확인하세요.' };
const next = { number: 2, progress: 0, title: '테스트 · 다음 미션', goal: '미션 전환 효과를 확인하세요.' };
const warning = '테스트 경고 · 배너와 경고음 확인';
const announcement = '흔들림이 멈췄습니다. 주변의 위험을 확인하고 안전한 경로로 대피하세요.';

function playSample({ volume }) {
  const audio = new Audio(new URL('audio/step3-announcement.wav', document.baseURI));
  audio.volume = volume;
  const finished = new Promise((resolve, reject) => {
    audio.addEventListener('ended', resolve, { once: true });
    audio.addEventListener('error', reject, { once: true });
    audio.play().catch(reject);
  });
  return {
    finished,
    pause: () => audio.pause(),
    resume: () => audio.play().catch(() => audio.dispatchEvent(new Event('error'))),
    stop: () => { audio.pause(); audio.removeAttribute('src'); audio.load(); },
    setVolume: value => { audio.volume = value; },
  };
}

export function evaluateDemo(events) {
  const practices = events.filter(event => event.type === 'dev-check');
  return {
    stars: 1 + practices.filter(event => event.success).length,
    strengths: practices.filter(event => event.success).map(event => event.label),
    improvements: practices.filter(event => !event.success).map(event => event.label),
  };
}

export function mountDevMode({ ui, scene, camera, outlines, selections, explorationChoices, previewDoor }) {
  const sample = new Mesh(new SphereGeometry(.055, 24, 16), new MeshStandardMaterial({ color: '#26364A', roughness: .65 }));
  const direction = new Vector3();
  const offset = new Vector3();
  sample.visible = false;
  scene.add(sample);
  let showHint = false;
  let outlinesEnabled = true;
  let glowing = false;
  let missionVisible = false;

  function outline(enabled) {
    glowing = enabled;
    if (enabled) {
      camera.getWorldPosition(sample.position);
      camera.getWorldDirection(direction);
      sample.position.addScaledVector(direction, .65);
      camera.getWorldQuaternion(sample.quaternion);
      sample.position.add(offset.set(.14, .025, 0).applyQuaternion(sample.quaternion));
    }
    sample.visible = enabled;
  }

  const panel = document.createElement('details');
  panel.className = 'hix-dev';
  panel.open = true;
  panel.innerHTML = '<summary>Dev Mode</summary><div class="hix-dev-body"></div>';
  const body = panel.querySelector('.hix-dev-body');
  const label = document.createElement('label');
  label.textContent = '재난 유형';
  const select = document.createElement('select');
  for (const [value, item] of Object.entries(scenarios)) select.add(new Option(item.label, value));
  label.append(select);
  const agent = document.createElement('output');
  body.append(label, agent);
  const tuning = document.createElement('details');
  tuning.className = 'hix-dev-outline';
  tuning.innerHTML = `<summary>테두리 조정</summary>
    <label>색상 <input type="color" name="color"></label>
    <label>두께 <input type="range" name="thickness" min="${outlineLimits.thickness.min}" max="${outlineLimits.thickness.max}" step=".1" value="${outlineDefaults.thickness}"></label>
    <label>발광 <input type="range" name="glow" min="${outlineLimits.glow.min}" max="${outlineLimits.glow.max}" step=".1" value="${outlineDefaults.glow}"></label>`;
  const colorInput = tuning.querySelector('[name="color"]');
  const thicknessInput = tuning.querySelector('[name="thickness"]');
  const glowInput = tuning.querySelector('[name="glow"]');
  tuning.addEventListener('input', () => {
    outlines.setColor(colorInput.value);
    outlines.setStyle({ thickness: thicknessInput.valueAsNumber, glow: glowInput.valueAsNumber });
  });

  function changeScenario() {
    ui.setScenario(select.value);
    colorInput.value = accents[select.value];
    outlines.setColor(colorInput.value);
    agent.textContent = ui.agent.name;
    panel.style.setProperty('--dev-accent', accents[select.value]);
  }

  function reset() {
    ui.reset();
    outline(false);
    showHint = false;
    missionVisible = false;
    outlinesEnabled = true;
    selections.setChoices(explorationChoices);
    thicknessInput.value = outlineDefaults.thickness;
    glowInput.value = outlineDefaults.glow;
    outlines.setStyle();
    select.value = 'earthquake';
    changeScenario();
  }

  function mission(value) {
    missionVisible = true;
    ui.mission(value);
  }

  function subtitle(text, expression) {
    ui.speak({ text, expression, kind: 'feedback' });
  }

  function testDoor(preset, choices = []) {
    outline(false);
    showHint = false;
    outlinesEnabled = true;
    selections.setChoices(choices);
    previewDoor(preset);
  }

  const actions = [
    ['시작 교실 문', () => testDoor('start')],
    ['여러 선택지', () => {
      testDoor('outside', explorationChoices);
      outline(true);
    }],
    ['문 조준', () => testDoor('aim')],
    ['문 접근', () => testDoor('near')],
    ['복도에서 보기', () => testDoor('corridor', explorationChoices)],
    ['실외에서 보기', () => testDoor('outside', explorationChoices)],
    ['테두리 켜기 / 끄기', () => { outlinesEnabled = !outlinesEnabled; }],
    ['시작 조작 안내', () => ui.introduction()],
    ['미션 표시', () => mission(first)],
    ['미션 변경', () => mission(next)],
    ['진행률 70%', () => ui.updateMissionProgress(70)],
    ['미션 완료', () => {
      if (!missionVisible) mission(first);
      ui.completeMission(next);
    }],
    ['테두리 발광', () => outline(!glowing)],
    ['상호작용 키', () => { showHint = !showHint; }],
    ['에이전트 등장', () => subtitle('에이전트 이름과 자막 위치를 확인해 보세요.')],
    ['에이전트 퇴장', () => ui.dismissSpeech()],
    ['음성·자막', () => {
      if (ui.agent.play) subtitle('음성과 자막을 확인해 보세요.');
      else ui.speak({ text: announcement }, { name: '기존 방송 샘플', play: playSample });
    }],
    ['정답 피드백', () => subtitle('잘했어요! 다음 안내를 확인해 보세요.', 'correct')],
    ['오답 피드백', () => subtitle('괜찮아요. 한 번 더 살펴볼까요?', 'incorrect')],
    ['긴급 경고', () => ui.warning(warning)],
    ['경고 끄기', () => ui.warning(null)],
    ['일시 정지', () => ui.pause()],
    ['설정', () => ui.settings()],
    ['결과 화면', () => {
      ui.reset();
      missionVisible = false;
      ui.record({ type: 'dev-check', success: true, label: '조작 안내 확인' });
      ui.record({ type: 'dev-check', success: true, label: '상호작용 키 확인' });
      ui.record({ type: 'dev-check', success: false, label: '다음에는 경고 안내도 확인해 보세요.' });
      ui.finish();
    }],
    ['동시 표시', () => {
      mission(first);
      outline(true);
      showHint = true;
      subtitle('여러 공통 UI가 동시에 표시되는 화면입니다.');
      ui.warning(warning);
    }],
    ['전체 초기화', reset],
  ];

  const buttons = document.createElement('div');
  buttons.className = 'hix-dev-grid';
  for (const [title, run] of actions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = title;
    button.onclick = run;
    buttons.append(button);
  }
  body.append(tuning, buttons);
  document.body.append(panel);
  select.onchange = changeScenario;
  changeScenario();

  return {
    get outlinesEnabled() { return outlinesEnabled; },
    get hint() { return showHint ? '테스트 · 사물 상호작용' : undefined; },
    get sample() { return glowing ? sample : null; },
  };
}
