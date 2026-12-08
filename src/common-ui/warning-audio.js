export function playWarningTone({ volume }) {
  const context = new AudioContext();
  const tone = context.createOscillator();
  const envelope = context.createGain();
  const output = context.createGain();
  const start = context.currentTime;
  output.gain.value = volume;
  tone.type = 'sine';
  tone.frequency.setValueAtTime(390, start);
  tone.frequency.setValueAtTime(470, start + .32);
  for (const offset of [0, .32]) {
    envelope.gain.setValueAtTime(0, start + offset);
    envelope.gain.linearRampToValueAtTime(.12, start + offset + .045);
    envelope.gain.linearRampToValueAtTime(0, start + offset + .22);
  }
  tone.connect(envelope).connect(output).connect(context.destination);
  let settle;
  const finished = new Promise(resolve => { settle = resolve; });

  function stop() {
    settle();
    if (context.state !== 'closed') context.close().catch(() => {});
  }

  tone.onended = stop;
  tone.start();
  tone.stop(start + .56);
  context.resume().catch(stop);
  return {
    finished,
    pause: () => context.suspend().catch(() => {}),
    resume: () => context.resume().catch(stop),
    stop,
    setVolume: value => { output.gain.value = value; },
  };
}
