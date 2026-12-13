import { fakeAudio } from './fake-bubblebot-audio.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFloodStayWarning } from '../src/story/FloodStayWarning.js';

test('flood warning follows occupied time, shares speech and stops on the second-floor landing', async t => {
  const navigation = JSON.parse(readFileSync('public/models/explore/navigation.json'));
  const first = { x: 34, y: navigation.levels[0], z: -6 };
  const landing = { ...first, y: navigation.levels[1] };
  const stairs = { x: 40, y: 4.2, z: -42 };
  const topTread = { x: 39.2, y: navigation.levels[1], z: -38.5 };
  const captions = [], mouth = [], alerts = [];
  let current;
  const ui = { warning(text) { alerts.push(text); }, speak({ text }, identity) {
    current?.stop();
    captions.push(text);
    const audio = current = identity.play({ volume: 1, setCaption: text => captions.push(text) });
    return () => { if (current === audio) { audio.stop(); current = null; } };
  } };
  t.mock.method(globalThis, 'setTimeout', () => 0);
  const spoken = fakeAudio(t);
  const tick = createFloodStayWarning(navigation, { floorAt: () => 5.596 }, { ui, bot: { voice: {
    start: () => mouth.push('start'), stop: () => mouth.push('stop'),
  } } });
  tick(16, first, 2); // Floor still dry.
  tick(16, { ...first, x: 0 }, 4);
  tick(3, first, 4);
  tick(4.75, stairs, 4);
  assert.equal(spoken.length, 0);
  assert.deepEqual(alerts, []);
  tick(0.25, stairs, 4);
  assert.equal(spoken.length, 1);
  assert.deepEqual(alerts, ['위험해! 물이 계속 차오르고 있어!']);
  assert.match(spoken[0].src, /stay-downstairs[.]mp3$/);
  tick(15, stairs, 4); // Still speaking: skip this interval.
  assert.equal(spoken.length, 1);
  spoken[0].advance(3);
  spoken[0].onended();
  await Promise.resolve();
  assert.equal(captions.join(' '), '위험해! 물이 계속 차오르고 있어! 여기에 더 오래 있으면 위험할 수 있으니, 서둘러 계단을 이용해 위층으로 올라가자!');
  tick(14.75, topTread, 4);
  assert.equal(spoken.length, 1);
  tick(0.25, topTread, 4);
  assert.equal(spoken.length, 2);
  tick(0.01, landing, 4);
  await Promise.resolve();
  tick(32, landing, 4);
  assert.equal(current, null);
  assert.deepEqual(mouth, ['start','stop','start','stop']);
  assert.deepEqual(alerts, [captions[0], null]);
  tick(7.99, first, 4);
  assert.equal(spoken.length, 2);
});
