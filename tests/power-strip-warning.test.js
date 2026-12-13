import { fakeAudio } from './fake-bubblebot-audio.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { powerStripWarning, powerStripWarningLines, installPowerStripWarning } from '../src/story/FloodPowerStripWarning.js';
import { playBubbleBotLines } from '../src/story/BubbleBotSpeech.js';

const tick = () => new Promise(r => setTimeout(r, 0));

// Minimal common UI: a new speak() stops the current media first, like the real one.
function fakeUI() {
  const ui = { agent: { name: '버블봇' }, shown: [], current: null,
  speak({ text }, identity) { ui.current?.stop(); ui.shown.push(text); ui.current = identity.play({ volume: 1, setCaption: text => ui.shown.push(text) }); } };
  return ui;
}
test('warning lines together are exactly the requested script', () => {
  assert.equal(powerStripWarningLines.join(' '), powerStripWarning);
});

test('pressing E on the strip warns once, faces the player, and ignores presses while playing', async t => {
  const clips = fakeAudio(t);
  const ui = fakeUI();
  const looks = [];
  const bot = { lookAtViewer: c => looks.push(c), voice: undefined };
  const strip = { userData: {} };
  const warning = installPowerStripWarning(strip, { ui, bot, camera: 'cam' });
  assert.equal(strip.userData.interactionLabel(), 'E · 멀티탭 빼기');
  assert.equal(warning.hasWarned, false);
  strip.userData.onInteract();
  assert.equal(warning.hasWarned, true);
  strip.userData.onInteract();
  strip.userData.onInteract();
  assert.deepEqual(ui.shown, [powerStripWarningLines[0]]);
  assert.equal(clips.length, 1);
  assert.deepEqual(looks, ['cam']);
  assert.match(clips[0].src, /power-strip[.]mp3$/);
  clips[0].advance(3.2);
  clips[0].advance(8);
  assert.equal(warning.playing, true);
  clips[0].onended();
  await tick();
  assert.deepEqual(ui.shown, powerStripWarningLines);
  assert.equal(warning.playing, false);
  assert.equal(warning.hasWarned, true);
  strip.userData.onInteract(); // after it finished, it can warn again
  assert.equal(ui.shown.length, powerStripWarningLines.length + 1);
});

test('a new BubbleBot speech cuts off the one playing; the cut-off sequence stops', async t => {
  const clips = fakeAudio(t);
  const ui = fakeUI();
  const ends = [];
  playBubbleBotLines(ui, 'elevator', ['a1', 'a2'], { onEnd: e => ends.push(['a', e.interrupted]) });
  playBubbleBotLines(ui, 'first-window', ['b1'], { onEnd: e => ends.push(['b', e.interrupted]) });
  await tick();
  assert.ok(clips[0].paused);
  clips[0].advance(5);
  clips[0].onended();
  assert.deepEqual(ends, [['a', true]]);
  clips[1].onended(); await tick();
  assert.deepEqual(ui.shown, ['a1', 'b1']); // 'a2' never plays
  assert.deepEqual(ends, [['a', true], ['b', false]]);
});
