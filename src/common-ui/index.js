import './style.css';
import { playWarningTone } from './warning-audio.js';
import { accents, resolveAgent, timing } from './config.js';
import { createControlGuide, icon } from './control-guide.js';

const actionIcons = {
  resume: 'm9 5 11 7-11 7z',
  controls: 'M3 7h18v10H3zM7 10h.01m4 0h.01m4 0h.01m3 0h.01M7 13h.01m3 1h6m2-1h.01',
  settings: 'M4 7h16M4 17h16M8 4v6m8 4v6',
  restart: 'M4 5v6h6M4.5 11a8 8 0 1 1 1 6',
  home: 'm3 10 9-7 9 7v10h-6v-6H9v6H3z',
  back: 'm14 6-6 6 6 6',
};
const star = '<span class="hix-star" aria-hidden="true"></span>';
const feedbackIcons = {
  correct: icon('m5 12 4 4 10-10'),
  incorrect: icon('M4 5v6h6M4.5 11a8 8 0 1 1 1 6'),
};

export function createCommonUI({
  scenario, agent = {}, agents = {}, extraControls = [], onPause, onInputLock, onRestart, onHome,
  onVolume, onAgentChange, evaluate, playWarning = playWarningTone, mount = document.body,
} = {}) {
  const root = document.createElement('div');
  root.className = 'hix-ui';
  root.hidden = true;
  let currentScenario = scenario;
  const identityForScenario = () => resolveAgent(currentScenario, {
    ...agents[currentScenario], ...(currentScenario === scenario ? agent : {}),
  });
  const applyAccent = () => root.style.setProperty('--hix-accent', accents[currentScenario] ?? 'var(--hix-done)');
  applyAccent();
  root.innerHTML = `
    <section class="hix-panel hix-mission" aria-live="polite" hidden>
      <div class="hix-mission-head">
        <span class="hix-mission-icon">${icon('M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0')}</span>
        <div><div class="hix-mission-meta"><span class="hix-mission-number"></span><span class="hix-mission-state"></span></div>
        <h2></h2></div>
      </div>
      <p></p>
      <div class="hix-mission-progress" hidden>
        <progress max="100" aria-label="미션 진행률"></progress><span aria-hidden="true"></span>
      </div>
      <span class="hix-check" hidden>${icon('m5 12 4 4 10-10')} 완료</span>
    </section>
    <div class="hix-actions">
      <button type="button" aria-label="일시 정지" data-action="pause">${icon('M9 5v14m6-14v14')}</button>
      <button type="button" aria-label="설정" data-action="settings">${icon('M4 7h16M4 17h16M8 4v6m8 4v6')}</button>
    </div>
    <div class="hix-reticle" aria-hidden="true"></div>
    <div class="hix-panel hix-hint" hidden><kbd>E</kbd><span></span></div>
    <section class="hix-agent" aria-live="polite" hidden>
      <img alt="" hidden><div class="hix-panel hix-bubble"><span class="hix-feedback" aria-hidden="true" hidden></span><strong></strong><span class="hix-wave" hidden>${icon('M4 11v2m4-5v8m4-11v14m4-11v8m4-5v2')}</span><p></p></div>
    </section>
    <div class="hix-warning" hidden><div class="hix-panel hix-alert" role="alert">${icon('M12 3 2 20h20zM12 9v4m0 3h.01')}<p></p></div></div>
    <dialog class="hix-panel" aria-labelledby="hix-dialog-title"></dialog>`;
  mount.append(root);
  const find = selector => root.querySelector(selector);
  const mission = find('.hix-mission');
  const missionProgress = find('.hix-mission-progress');
  const progress = missionProgress.querySelector('progress');
  function setProgress(value) {
    missionProgress.hidden = !Number.isFinite(value);
    if (missionProgress.hidden) return;
    progress.value = Math.round(Math.max(0, Math.min(value, 100)));
    missionProgress.lastElementChild.textContent = `${progress.value}%`;
  }

  const subtitle = find('.hix-agent');
  const hint = find('.hix-hint');
  const dialog = find('dialog');
  const media = new Set();
  const events = [];
  let paused = false;
  let page;
  let back = 'pause';
  let volume = 1;
  let missionJob;
  let missionTime = 0;
  let visibleMissionNumber;
  let speech;
  let exitTimer;
  let warningAudio;
  let result;

  function setPaused(value) {
    if (paused === value) return;
    paused = value;
    onPause?.(value);
    for (const audio of media) {
      if (value) audio.pause();
      else audio.resume();
    }
  }

  const button = (action, label, iconName = action, primary = false) =>
    `<button type="button" class="hix-menu-button${primary ? ' hix-primary' : ''}" data-action="${action}">${actionIcons[iconName] ? icon(actionIcons[iconName]) : ''}<span>${label}</span></button>`;
  const titles = {
    pause: '일시 정지', controls: '조작 방법', intro: '기본 조작 방법',
    settings: '설정', restart: '다시 시작할까요?', home: '메인으로 돌아갈까요?', result: '체험 완료', quiz: '화재 대피 복습 퀴즈', gameOver: '게임 오버',
  };

  function show(next) {
    page = next;
    dialog.dataset.page = next;
    dialog.innerHTML = `<h2 id="hix-dialog-title">${titles[next]}</h2>`;
    if (next === 'result' && result.title) dialog.firstElementChild.textContent = result.title;
    if (next === 'pause') {
      dialog.insertAdjacentHTML('beforeend', button('resume', '계속하기', 'resume', true) + button('controls', '조작 방법')
        + button('settings', '설정') + button('restart', '다시 시작') + button('home', '메인으로 돌아가기'));
    } else if (next === 'controls' || next === 'intro') {
      dialog.append(createControlGuide(extraControls));
      dialog.insertAdjacentHTML('beforeend', next === 'intro'
        ? button('resume', '체험 시작', 'resume', true)
        : button('back', '뒤로'));
    } else if (next === 'settings') {
      dialog.insertAdjacentHTML('beforeend', '<label>안내 음량 <input aria-label="안내 음량" type="range" min="0" max="1" step=".05"></label>' + button('back', '뒤로'));
      const range = dialog.querySelector('input');
      range.value = volume;
      range.oninput = () => {
        volume = Number(range.value);
        onVolume?.(volume);
        for (const audio of media) audio.setVolume(volume);
      };

    } else if (next === 'gameOver') {
      dialog.insertAdjacentHTML('beforeend', '<p>연기를 너무 많이 마셨어요.</p>'
        + button('restart-after-game-over', '다시 시작', 'restart', true));
    } else if (next === 'quiz' && result.renderQuiz) {
      dialog.append(result.renderQuiz());
      dialog.insertAdjacentHTML('beforeend', button('quiz-result', '결과 보기로 돌아가기', 'back'));
    } else if (next === 'result' && result.review) {
      if (result.renderQuiz) dialog.insertAdjacentHTML('beforeend', button('quiz', '복습 퀴즈 풀기', 'controls', true));
      const list = document.createElement('ol');
      list.className = 'hix-action-review';
      for (const {title, action, tip} of result.review) {
        const item = document.createElement('li');
        const heading = document.createElement('strong');
        const observed = document.createElement('p');
        const advice = document.createElement('p');
        heading.textContent = title;
        observed.textContent = action;
        advice.textContent = tip;
        item.append(heading, observed, advice);
        list.append(item);
      }
      dialog.append(list);
      dialog.insertAdjacentHTML('beforeend', button('resume', '계속 둘러보기', 'resume', true)
        + button('restart', '다시 체험하기'));
    } else if (next === 'result') {
      const stars = document.createElement('div');
      stars.className = 'hix-stars';
      stars.setAttribute('aria-label', `별 3개 중 ${result.stars}개`);
      stars.innerHTML = star.repeat(3);
      [...stars.children].forEach((item, index) => {
        item.classList.toggle('earned', index < result.stars);
        item.style.setProperty('--delay', `${index * 130}ms`);
      });
      dialog.append(stars);
      for (const [label, entries] of [['잘한 행동', result.strengths], ['개선할 행동', result.improvements]]) {
        const card = document.createElement('section');
        card.className = 'hix-panel hix-analysis';
        const heading = document.createElement('strong');
        heading.textContent = label;
        const list = document.createElement('ul');
        for (const text of entries ?? []) {
          const item = document.createElement('li');
          item.textContent = text;
          list.append(item);
        }
        card.append(heading, list);
        dialog.append(card);
      }
      dialog.insertAdjacentHTML('beforeend', button('restart', '다시 체험하기') + button('home', '메인으로 돌아가기'));
    } else {
      dialog.insertAdjacentHTML('beforeend', '<p>현재 체험 진행이 초기화됩니다.</p>' + button('confirm-' + next, '확인') + button('back', '취소'));
    }
    if (!dialog.open) {
      dialog.showModal();
      setPaused(true);
    }
    dialog.querySelector('button')?.focus();
  }

  function resume() {
    dialog.close();
    setPaused(false);
    page = undefined;
  }

  function cancel() {
    if (page === 'pause' || page === 'intro') resume();
    else if (page === 'quiz') show('result');
    else if (page !== 'result' && page !== 'gameOver') show(back);
  }

  root.addEventListener('click', event => {
    const action = event.target.closest('button')?.dataset.action;
    if (action === 'resume') resume();
    if (action === 'quiz' && page === 'result' && result?.renderQuiz) show('quiz');
    if (action === 'quiz-result' && page === 'quiz') show('result');
    if (action === 'back') show(back);
    if (action === 'pause') show('pause');
    if (['settings', 'controls', 'restart', 'home'].includes(action)) {
      back = page === 'result' ? 'result' : 'pause';
      show(action);
    }
    if (action === 'confirm-restart' || (action === 'restart-after-game-over' && page === 'gameOver')) onRestart?.();
    if (action === 'confirm-home') onHome?.();
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); cancel(); });

  function renderMission(value, duration) {
    visibleMissionNumber = value?.number;
    mission.removeAttribute('data-fading');
    mission.querySelector('.hix-check').hidden = true;
    mission.hidden = !value;
    if (!value) return;
    mission.querySelector('h2').textContent = value.title;
    const goal = mission.querySelector('p');
    goal.textContent = value.goal ?? '';
    goal.hidden = !value.goal;
    mission.querySelector('.hix-mission-number').textContent = value.number == null ? '미션' : `미션 ${value.number}`;
    mission.querySelector('.hix-mission-state').textContent = '진행 중';
    setProgress(value.progress);
    mission.animate([{ opacity: 0, translate: '0 -6px' }, { opacity: 1, translate: '0 0' }],
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : duration);
  }

  function transitionMission(value) {
    if (mission.hidden) {
      renderMission(value, timing.missionEnter);
      return;
    }
    mission.dataset.fading = '';
    missionTime = timing.missionFade;
    missionJob = () => renderMission(value, timing.missionFade);
  }

  function hideSpeech() {
    if (!speech) return;
    const current = speech;
    speech = null;
    media.delete(current.audio);
    if (current.lock) onInputLock?.(false);
    try { current.identity.setExpression?.(undefined, current.identity.model); } catch { /* Keep UI cleanup independent of the model adapter. */ }
    current.audio?.stop();
    subtitle.dataset.leaving = '';
    exitTimer = setTimeout(() => { subtitle.hidden = true; }, timing.agentExit);
  }

  return {
    get paused() { return paused; },
    get missionNumber() { return visibleMissionNumber; },
    get agent() { return identityForScenario(); },
    setScenario(value) {
      if (value === currentScenario) return;
      hideSpeech();
      const previous = identityForScenario();
      currentScenario = value;
      applyAccent();
      if (!root.hidden) onAgentChange?.(identityForScenario(), previous);
    },
    settings() { if (!root.hidden) { back = 'pause'; show('settings'); } },
    reset() {
      this.warning(null);
      missionJob = null;
      renderMission(null);
      this.hint(null);
      hideSpeech();
      clearTimeout(exitTimer);
      subtitle.hidden = true;
      events.length = 0;
      volume = 1;
      onVolume?.(volume);
      result = undefined;
      if (dialog.open) resume();
    },
    show() {
      if (!root.hidden) return;
      root.hidden = false;
      onAgentChange?.(identityForScenario());
    },
    introduction() { show('intro'); },
    pause() { if (!paused && !root.hidden) show('pause'); },
    tick(ms) {
      if (paused) return;
      if (missionJob && (missionTime -= ms) <= 0) {
        const run = missionJob;
        missionJob = null;
        run();
      }
      if (speech && (speech.remaining -= ms) <= 0) hideSpeech();
    },
    mission(value) { missionJob = null; transitionMission(value); },
    updateMissionProgress(value) { if (!mission.hidden && !missionJob) setProgress(value); },
    completeMission(next) {
      if (mission.hidden) { this.mission(next); return; }
      mission.removeAttribute('data-fading');
      mission.querySelector('.hix-check').hidden = false;
      mission.querySelector('.hix-mission-state').textContent = '';
      if (!missionProgress.hidden) setProgress(100);
      missionTime = timing.missionComplete;
      missionJob = () => transitionMission(next);
    },
    hint(label, key = 'E') {
      hint.hidden = !label;
      if (!label) return;
      const keyNode = hint.querySelector('kbd');
      const labelNode = hint.querySelector('span');
      if (keyNode.textContent !== key) keyNode.textContent = key;
      if (labelNode.textContent !== label) labelNode.textContent = label;
    },
    speak({ text, kind, expression, timeoutMs = 60000 }, identity = identityForScenario()) {
      hideSpeech();
      clearTimeout(exitTimer);
      subtitle.removeAttribute('data-leaving');
      subtitle.hidden = false;
      subtitle.querySelector('strong').textContent = identity.name ?? '';
      subtitle.querySelector('p').textContent = text;
      const feedback = subtitle.querySelector('.hix-feedback');
      const artwork = Object.hasOwn(feedbackIcons, expression) ? feedbackIcons[expression] : '';
      feedback.hidden = !artwork;
      feedback.innerHTML = artwork;
      feedback.dataset.expression = artwork ? expression : '';
      const image = subtitle.querySelector('img');
      const portrait = identity.expressions?.[expression] ?? identity.image;
      image.hidden = !portrait;
      if (portrait) image.src = portrait;
      const current = { identity, lock: kind === 'instruction', remaining: timeoutMs };
      speech = current;
      if (current.lock) onInputLock?.(true);
      const wave = subtitle.querySelector('.hix-wave');
      wave.hidden = !identity.play;
      const complete = () => { if (speech === current) hideSpeech(); };
      const captionOnly = () => {
        if (speech !== current) return;
        media.delete(current.audio);
        try { current.audio?.stop(); } catch { /* Keep the caption after a media failure. */ }
        current.audio = undefined;
        wave.hidden = true;
        if (current.lock) { current.lock = false; onInputLock?.(false); }
        current.remaining = Math.min(timeoutMs, Math.max(1800, text.length * 85));
      };
      try {
        identity.setExpression?.(expression, identity.model);
        current.audio = identity.play?.({ text, expression, volume, voice: identity.voice });
        if (current.audio) {
          media.add(current.audio);
          Promise.resolve(current.audio.finished).then(complete, captionOnly);
          if (paused) current.audio.pause();
        } else {
          captionOnly();
        }
      } catch {
        captionOnly();
      }
    },
    dismissSpeech: hideSpeech,
    warning(message) {
      media.delete(warningAudio);
      warningAudio?.stop();
      warningAudio = undefined;
      const warning = find('.hix-warning');
      warning.hidden = !message;
      warning.querySelector('p').textContent = message ?? '';
      if (!message) return;
      try {
        const audio = playWarning?.({ volume });
        if (!audio) return;
        warningAudio = audio;
        media.add(audio);
        const completed = () => {
          media.delete(audio);
          if (warningAudio === audio) warningAudio = undefined;
        };
        Promise.resolve(audio.finished).then(completed, completed);
        if (paused) audio.pause();
      } catch {
        // Keep the visual warning active when the audio cannot play.
      }
    },
    record(event) { events.push(event); },
    gameOver() { this.hint(null); show('gameOver'); },
    finish() {
      const evaluation = evaluate?.(events.slice());
      if (!evaluation) return;
      result = { ...evaluation, stars: Math.max(1, Math.min(3, Math.round(evaluation.stars))) };
      show('result');
    },
    destroy() {
      hideSpeech();
      clearTimeout(exitTimer);
      media.delete(warningAudio);
      warningAudio?.stop();
      if (dialog.open) dialog.close();
      missionJob = null;
      root.remove();
    },
  };
}
