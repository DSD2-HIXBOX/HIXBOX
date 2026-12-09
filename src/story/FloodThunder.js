// Short procedural thunder clap: a sharp crack followed by a low rumble.
// Returns { pause, resume, stop } so the scene can hold it while paused.
export function playFloodThunder({ volume = 1 } = {}) {
  const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Context) return null;
  const context = new Context();
  const length = 3.2;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * length), context.sampleRate);
  const data = buffer.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < data.length; i++) {
    brown = (brown + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = brown * 3.5;
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  const gain = context.createGain();
  const start = context.currentTime;
  filter.frequency.setValueAtTime(1600, start);
  filter.frequency.exponentialRampToValueAtTime(180, start + 0.5);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.9 * volume, start + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.35 * volume, start + 0.6);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(filter).connect(gain).connect(context.destination);
  const stop = () => { if (context.state !== 'closed') context.close().catch(() => {}); };
  source.onended = stop;
  source.start(start);
  source.stop(start + length);
  context.resume().catch(stop);
  return {
    pause: () => context.state === 'running' && context.suspend().catch(() => {}),
    resume: () => context.state === 'suspended' && context.resume().catch(stop),
    stop,
  };
}
