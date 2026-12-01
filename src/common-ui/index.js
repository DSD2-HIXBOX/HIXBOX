import './style.css';
import { playWarningTone } from './warning-audio.js';
import { accents, controls, timing } from './config.js';

const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const star = icon('m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z');

export function createCommonUI({
  scenario, agent = {}, extraControls = [], onPause, onInputLock, onRestart, onHome,
  onVolume, evaluate, playWarning = playWarningTone, mount = document.body,
} = {}) {
  const root = document.createElement('div');
  root.className = 'hix-ui';
  root.hidden = true;
  root.style.setProperty('--hix-accent', accents[scenario] ?? 'var(--hix-done)');
  root.innerHTML = `
    <section class="hix-panel hix-mission" aria-live="polite" hidden>
      <h2></h2><p></p><span class="hix-check" hidden>${icon('m5 12 4 4 10-10')} 완료</span>
    </section>
    <div class="hix-actions">
      <button type="button" aria-label="일시 정지" data-action="pause">${icon('M9 5v14m6-14v14')}</button>
      <button type="button" aria-label="설정" data-action="settings">${icon('M4 7h16M4 17h16M8 4v6m8 4v6')}</button>
    </div>
    <div class="hix-reticle" aria-hidden="true"></div>
    <div class="hix-panel hix-hint" hidden><kbd>E</kbd><span></span></div>
    <section class="hix-panel hix-agent" aria-live="polite" hidden>
      <img alt="" hidden><div><strong></strong><span class="hix-wave" hidden>${icon('M4 11v2m4-5v8m4-11v14m4-11v8m4-5v2')}</span><p></p></div>
    </section>
    <div class="hix-warning" hidden><p class="hix-panel" role="alert"></p></div>
    <dialog class="hix-panel" aria-labelledby="hix-dialog-title"></dialog>`;
  mount.append(root);
  const find = selector => root.querySelector(selector);
  const mission = find('.hix-mission');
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

  const button = (action, label) => `<button type="button" data-action="${action}">${label}</button>`;
  const titles = {
    pause: '일시 정지', controls: '조작 방법', intro: '기본 조작 방법',
    settings: '설정', restart: '다시 시작할까요?', home: '메인으로 돌아갈까요?', result: '체험 완료',
  };

  function show(next) {
    page = next;
    dialog.innerHTML = `<h2 id="hix-dialog-title">${titles[next]}</h2>`;
    if (next === 'pause') {
      dialog.insertAdjacentHTML('beforeend', button('resume', '계속하기') + button('controls', '조작 방법')
        + button('settings', '설정') + button('restart', '다시 시작') + button('home', '메인으로 돌아가기'));
    } else if (next === 'controls' || next === 'intro') {
      const list = document.createElement('ul');
      for (const [key, description] of [...controls, ...extraControls]) {
        const item = document.createElement('li');
        const label = document.createElement('kbd');
        label.textContent = key;
        item.append(label, description);
        list.append(item);
      }
      dialog.append(list);
      dialog.insertAdjacentHTML('beforeend', next === 'intro' ? button('resume', '시작하기') : button('back', '뒤로'));
    } else if (next === 'settings') {
      dialog.insertAdjacentHTML('beforeend', '<label>안내 음량 <input aria-label="안내 음량" type="range" min="0" max="1" step=".05"></label>' + button('back', '뒤로'));
      const range = dialog.querySelector('input');
      range.value = volume;
      range.oninput = () => {
        volume = Number(range.value);
        onVolume?.(volume);
        for (const audio of media) audio.setVolume(volume);
      };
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
    else if (page !== 'result') show(back);
  }

  root.addEventListener('click', event => {
    const action = event.target.closest('button')?.dataset.action;
    if (action === 'resume') resume();
    if (action === 'back') show(back);
    if (action === 'pause') show('pause');
    if (['settings', 'controls', 'restart', 'home'].includes(action)) {
      back = page === 'result' ? 'result' : 'pause';
      show(action);
    }
    if (action === 'confirm-restart') onRestart?.();
    if (action === 'confirm-home') onHome?.();
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); cancel(); });

  function renderMission(value, duration) {
    mission.removeAttribute('data-fading');
    mission.querySelector('.hix-check').hidden = true;
    mission.hidden = !value;
    if (!value) return;
    mission.querySelector('h2').textContent = value.title;
    mission.querySelector('p').textContent = value.goal ?? '';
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
    current.audio?.stop();
    subtitle.dataset.leaving = '';
    exitTimer = setTimeout(() => { subtitle.hidden = true; }, timing.agentExit);
  }

  return {
    get paused() { return paused; },
    show() { root.hidden = false; },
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
    completeMission(next) {
      if (mission.hidden) { this.mission(next); return; }
      mission.removeAttribute('data-fading');
      mission.querySelector('.hix-check').hidden = false;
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
    speak({ text, kind, expression, timeoutMs = 60000 }, identity = agent) {
      hideSpeech();
      clearTimeout(exitTimer);
      subtitle.removeAttribute('data-leaving');
      subtitle.hidden = false;
      subtitle.querySelector('strong').textContent = identity.name ?? '';
      subtitle.querySelector('p').textContent = text;
      const image = subtitle.querySelector('img');
      const portrait = identity.expressions?.[expression] ?? identity.image;
      image.hidden = !portrait;
      if (portrait) image.src = portrait;
      const current = { lock: kind === 'instruction', remaining: timeoutMs };
      speech = current;
      if (current.lock) onInputLock?.(true);
      const wave = subtitle.querySelector('.hix-wave');
      wave.hidden = !identity.play;
      const complete = () => { if (speech === current) hideSpeech(); };
      try {
        current.audio = identity.play?.({ text, expression, volume });
        if (current.audio) {
          media.add(current.audio);
          Promise.resolve(current.audio.finished).then(complete, complete);
          if (paused) current.audio.pause();
        } else {
          wave.hidden = true;
          if (current.lock) { current.lock = false; onInputLock?.(false); }
          current.remaining = Math.min(timeoutMs, Math.max(1800, text.length * 85));
        }
      } catch {
        complete();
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
