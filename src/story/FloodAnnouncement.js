const message = '학생 여러분, 집중호우로 인해 학교 1층이 침수되고 있습니다. 침수된 장소에 접근하지 말고 안내에 따라 안전한 장소로 대피해 주시기 바랍니다';

// The broadcast ends when speech finishes. Fallbacks: 18 s if speech never
// starts and 35 s once it starts. The timers stop while paused.
function pausableTimer(ms, done) {
  let remaining = ms;
  let started = 0;
  let id;
  const run = () => { started = performance.now(); id = setTimeout(done, remaining); };
  run();
  return {
    pause() { clearTimeout(id); remaining -= performance.now() - started; },
    resume: run,
    clear() { clearTimeout(id); },
  };
}

// Media adapter for the common UI: { finished, pause, resume, stop, setVolume }.
// Free Korean TTS from the browser's built-in Web Speech API.
// Optional hooks report when the voice actually starts, reaches a word, and stops.
export function playKoreanSpeech(text, { volume = 1, rate = 0.88, pitch = 0.96, gain = 0.9, onStart, onWord, onStop } = {}) {
  let settle;
  const finished = new Promise(resolve => { settle = resolve; });
  if (onStop) finished.then(onStop);
  let timer;
  let paused = false;
  let ended = false;
  const schedule = ms => {
    timer?.clear();
    timer = pausableTimer(ms, settle);
    if (paused) timer.pause();
  };
  schedule(18000);

  const synthesis = globalThis.speechSynthesis;
  const Utterance = globalThis.SpeechSynthesisUtterance;
  let speech;
  if (synthesis && Utterance) {
    speech = new Utterance(text);
    const koreanVoices = synthesis.getVoices().filter(({ lang }) => /^ko(?:-|$)/i.test(lang));
    speech.voice = koreanVoices.find(({ localService }) => localService) ?? koreanVoices[0] ?? null;
    speech.lang = 'ko-KR';
    speech.rate = rate;
    speech.pitch = pitch;
    speech.volume = gain * volume;
    speech.onstart = () => { schedule(35000); onStart?.(); };
    if (onWord) speech.onboundary = event => { if (event.name !== 'sentence') onWord(); };
    speech.onend = () => { ended = true; timer?.clear(); settle(); };
    speech.onerror = speech.onend; // A failed voice must not keep the controls locked.
    synthesis.speak(speech);
  }

  return {
    finished,
    pause() {
      if (paused) return;
      paused = true;
      timer?.pause();
      if (speech && !ended) synthesis.pause();
    },
    resume() {
      if (!paused) return;
      paused = false;
      timer?.resume();
      if (speech && !ended) synthesis.resume();
    },
    stop() {
      timer?.clear();
      if (speech && !ended) { ended = true; synthesis.cancel(); }
      settle();
    },
    setVolume() { /* Web Speech cannot change the volume of an utterance in progress. */ },
  };
}

const playBroadcast = ({ volume = 1 }) => playKoreanSpeech(message, { volume });

export const floodBroadcaster = Object.freeze({ name: '교내 안내 방송', play: playBroadcast });

// Shown in the common UI subtitle bubble; the UI owns pause, volume and cleanup.
// onEnd runs once the caption of this broadcast is finished.
export function playFloodAnnouncement(ui, onEnd) {
  const play = options => {
    const audio = playBroadcast(options);
    audio.finished.then(() => onEnd?.());
    return audio;
  };
  ui.speak({ text: message, timeoutMs: 60000 }, { ...floodBroadcaster, play });
}
