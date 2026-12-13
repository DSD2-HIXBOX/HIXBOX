import { fakeAudio } from './fake-bubblebot-audio.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSecondFloorWarning } from '../src/story/FloodSecondFloorWarning.js';

test('water at floor two starts a grace period only after the first line ends', async t => {
  const nav = JSON.parse(readFileSync('public/models/explore/navigation.json'));
  const level = nav.levels[1], room = { x: 34, y: level, z: -6 };
  const south = { x: 40.7, z: -38.5, y: level }, north = { x: 36.9, z: 23.5, y: level };
  const spoken = fakeAudio(t);
  for (const timing of ['before flood', 'during speech', 'at deadline', 'no ascent']) {
    const captions = [], alerts = [], mouth = [];
    const ui = {
      warning(text) { alerts.push(text); return () => alerts.push(null); },
      speak({ text }, identity) { captions.push(text); identity.play({ volume: 1, setCaption: text => captions.push(text) }); },
    };
    const tick = createSecondFloorWarning(nav, { floorAt: () => level + 0.12 }, {
      ui, bot: { voice: { start: () => mouth.push(true), stop: () => mouth.push(false) } },
    });
    tick(10, timing === 'before flood' ? south : room, level - 0.001);
    assert.equal(captions.length, 0);
    tick(0.03, timing === 'before flood' ? south : room, level);
    if (timing === 'before flood') {
      assert.equal(captions.length, 0);
      tick(0.03, { ...room, y: level + 0.15 }, level + 0.04);
    }

    tick(8, timing === 'during speech' ? north : room, level);
    assert.deepEqual(captions, ['벌써 2층까지 물이 올라왔어. 서둘러서 올라가야 할 것 같아.']);
    assert.match(spoken.at(-1).src, /second-floor[.]mp3$/);
    spoken.at(-1).onended();
    await Promise.resolve();
    tick(4.75, room, level);
    assert.deepEqual(alerts, []);
    tick(0.25, timing === 'at deadline' ? south : room, level);
    if (['no ascent', 'before flood'].includes(timing)) {
      assert.match(spoken.at(-1).src, /second-floor-urgent[.]mp3$/);
      assert.equal(captions[1], '이제 진짜 위험해. 서둘러서 이동하자!');
      assert.deepEqual(alerts, [captions[1]]);
      spoken.at(-1).onended();
      await Promise.resolve();
      assert.deepEqual(alerts, [captions[1], null]);
      assert.deepEqual(mouth, [true, false, true, false]);
    } else {
      assert.deepEqual(alerts, []);
    }
    tick(20, room, level);
    assert.equal(captions.length, ['no ascent', 'before flood'].includes(timing) ? 2 : 1);
  }
});
