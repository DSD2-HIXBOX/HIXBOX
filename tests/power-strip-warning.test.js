import test from 'node:test';
import assert from 'node:assert/strict';
import { powerStripWarning, powerStripWarningLines, installPowerStripWarning } from '../src/story/FloodPowerStripWarning.js';
import { playBubbleBotLines } from '../src/story/BubbleBotSpeech.js';

const tick = () => new Promise(r => setTimeout(r, 0));

// Minimal common UI: a new speak() stops the current media first, like the real one.
function fakeUI() {
  const ui = { agent: { name: '버블봇' }, shown: [], current: null,
    speak({ text }, identity) { ui.current?.stop(); ui.shown.push(text); ui.current = identity.play({ volume: 1 }); } };
  return ui;
}
function fakeSpeech() {
  const queue = [];
  let cancelled = 0;
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.speechSynthesis = {
    getVoices: () => [], speak(u) { queue.push(u); }, pause() {}, resume() {},
    cancel() { cancelled++; queue.splice(0).forEach(u => u.onerror?.()); },
  };
  return { queue, get cancelled() { return cancelled; } };
}
const cleanup = () => { delete globalThis.speechSynthesis; delete globalThis.SpeechSynthesisUtterance; };

test('warning lines together are exactly the requested script', () => {
  assert.equal(powerStripWarningLines.join(' '), powerStripWarning);
});

test('pressing E on the strip warns once, faces the player, and ignores presses while playing', async () => {
  const speech = fakeSpeech();
  try {
    const ui = fakeUI();
    const looks = [];
    const bot = { lookAtViewer: c => looks.push(c), voice: undefined };
    const strip = { userData: {} };
    const warning = installPowerStripWarning(strip, { ui, bot, camera: 'cam' });
    assert.match(strip.userData.interactionLabel(), /멀티탭/);
    strip.userData.onInteract();
    strip.userData.onInteract();
    strip.userData.onInteract();
    assert.deepEqual(ui.shown, [powerStripWarningLines[0]]);
    assert.equal(speech.queue.length, 1);
    assert.deepEqual(looks, ['cam']);
    for (let i = 0; i < powerStripWarningLines.length; i++) { speech.queue.shift().onend(); await tick(); }
    assert.deepEqual(ui.shown, powerStripWarningLines);
    assert.equal(warning.playing, false);
    strip.userData.onInteract(); // after it finished, it can warn again
    assert.equal(ui.shown.length, powerStripWarningLines.length + 1);
  } finally { cleanup(); }
});

test('a new BubbleBot speech cuts off the one playing; the cut-off sequence stops', async () => {
  const speech = fakeSpeech();
  try {
    const ui = fakeUI();
    const ends = [];
    playBubbleBotLines(ui, ['a1', 'a2'], { onEnd: e => ends.push(['a', e.interrupted]) });
    playBubbleBotLines(ui, ['b1'], { onEnd: e => ends.push(['b', e.interrupted]) });
    await tick();
    assert.equal(speech.cancelled, 1);
    assert.deepEqual(ends, [['a', true]]);
    speech.queue.shift().onend(); await tick();
    assert.deepEqual(ui.shown, ['a1', 'b1']); // 'a2' never plays
    assert.deepEqual(ends, [['a', true], ['b', false]]);
  } finally { cleanup(); }
});
