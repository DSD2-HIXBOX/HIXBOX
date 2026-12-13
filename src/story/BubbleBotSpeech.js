// Seconds into each recording at which the next existing subtitle begins.
const captionCues = {
  intro: [3.85, 9.9],
  'all-windows': [3.35, 7.35],
  'power-strip': [3.05, 7.65],
  elevator: [3.7],
  downstairs: [4],
  'stay-downstairs': [2.7],
  upstairs: [1.15],
  roof: [3.75],
};

// One common-ui media handle per recording, even when the caption spans several pages.
export function playBubbleBotLines(ui, clip, lines, { mouth, onEnd } = {}) {
  const play = ({ volume, setCaption }) => {
    const audio = new Audio(new URL(`./bubblebot-audio/${clip}.mp3`, import.meta.url).href);
    const cues = captionCues[clip] ?? [];
    let page = 0, started = false, done = false, paused = false;
    let resolve;
    const finished = new Promise(r => { resolve = r; });
    finished.then(interrupted => onEnd?.({ interrupted }));

    function finish(interrupted) {
      if (done) return;
      done = true;
      audio.pause();
      mouth?.stop();
      resolve(interrupted);
    }
    function start() {
      if (done) return;
      paused = false;
      audio.play().catch(error => {
        if (error.name !== 'AbortError' && !done) finish(false);
      });
    }
    audio.volume = volume;
    audio.onplaying = () => {
      if (done || paused) return;
      if (started) mouth?.resume();
      else mouth?.start();
      started = true;
    };
    audio.onwaiting = () => { if (started && !done) mouth?.pause(); };
    audio.ontimeupdate = () => {
      if (done) return;
      while (page < cues.length && audio.currentTime >= cues[page]) {
        page++;
        setCaption?.(lines[page]);
      }
    };
    audio.onended = () => finish(false);
    // Never leave controls locked if a recording cannot be loaded.
    audio.onerror = () => finish(false);
    start();
    return {
      finished,
      pause() {
        paused = true;
        audio.pause();
        if (started && !done) mouth?.pause();
      },
      resume: start,
      stop: () => finish(true),
      setVolume(value) { audio.volume = value; },
    };
  };
  return ui.speak({ text: lines[0], timeoutMs: 60000 }, { ...ui.agent, play });
}
