export function fakeAudio(t) {
  const clips = [];
  globalThis.Audio = class {
    constructor(src) { this.src = src; clips.push(this); }
    play() { this.paused = false; this.onplaying(); return Promise.resolve(); }
    pause() { this.paused = true; }
    advance(seconds) { this.currentTime = seconds; this.ontimeupdate(); }
  };
  t.after(() => { delete globalThis.Audio; });
  return clips;
}
