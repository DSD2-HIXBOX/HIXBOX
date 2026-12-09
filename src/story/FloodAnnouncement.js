const message = '학생 여러분, 집중호우로 인해 학교 1층이 침수되고 있습니다. 침수된 장소에 접근하지 말고 안내에 따라 안전한 장소로 대피해 주시기 바랍니다';

export function playFloodAnnouncement() {
  const caption = document.createElement('div');
  caption.setAttribute('role', 'status');
  caption.lang = 'ko';
  Object.assign(caption.style, {
    position: 'fixed',
    zIndex: '10',
    top: 'max(5.5rem, env(safe-area-inset-top))',
    left: '50%',
    transform: 'translateX(-50%)',
    width: 'min(46rem, calc(100% - 2rem))',
    boxSizing: 'border-box',
    color: '#f5f4e9',
    textShadow: '0 1px 3px #101719, 0 0 8px #101719',
    fontSize: 'clamp(0.9rem, 2vw, 1.1rem)',
    lineHeight: '1.6',
    textAlign: 'center',
    wordBreak: 'keep-all',
    overflowWrap: 'anywhere',
    pointerEvents: 'none',
  });
  document.body.append(caption);
  caption.textContent = message;

  const removeCaption = () => caption.remove();
  let timeout = setTimeout(removeCaption, 18000);
  const synthesis = globalThis.speechSynthesis;
  const Utterance = globalThis.SpeechSynthesisUtterance;
  if (!synthesis || !Utterance) return;

  const speech = new Utterance(message);
  const koreanVoices = synthesis.getVoices().filter(({ lang }) => /^ko(?:-|$)/i.test(lang));
  speech.voice = koreanVoices.find(({ localService }) => localService) ?? koreanVoices[0] ?? null;
  speech.lang = 'ko-KR';
  speech.rate = 0.88;
  speech.pitch = 0.96;
  speech.volume = 0.9;
  speech.onstart = () => {
    clearTimeout(timeout);
    timeout = setTimeout(removeCaption, 35000);
  };
  speech.onend = () => {
    clearTimeout(timeout);
    timeout = setTimeout(removeCaption, 1000);
  };
  synthesis.speak(speech);
}
