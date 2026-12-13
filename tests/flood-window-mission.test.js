import assert from 'node:assert/strict';
import test from 'node:test';
import { createFloodMissions } from '../src/story/FloodMissions.js';

test('any first finished sash prompts once, including across a window reset', () => {
  for (const first of [0, 1, 2]) {
    const windows = Array.from({ length: 3 }, () => ({ isOpen: true, admitsRain: true }));
    const events = [];
    const ui = { mission() {}, record() {}, completeMission() { events.push('complete'); } };
    const mission = createFloodMissions(ui, windows, () => events.push('speak'));
    mission.start();
    windows[first].admitsRain = false; // Rain stops as soon as the animation starts.
    mission.update();
    assert.deepEqual(events, []);
    windows[first].isOpen = false;
    mission.update();
    mission.update();
    assert.deepEqual(events, ['speak']);

    windows[first].isOpen = true;
    mission.update();
    for (let offset = 1; offset <= 3; offset++) {
      windows[(first + offset) % 3].isOpen = false;
      mission.update();
      assert.deepEqual(events, offset === 3 ? ['speak', 'complete'] : ['speak']);
    }
  }
});

test('the final speech starts once after the last sash finishes, in every closing order', () => {
  for (const order of [[0,1,2], [0,2,1], [1,0,2], [1,2,0], [2,0,1], [2,1,0]]) {
    const windows = order.map(() => ({ isOpen: true }));
    let speeches = 0;
    const ui = { mission() {}, record() {}, completeMission() {} };
    const mission = createFloodMissions(ui, windows, undefined, () => { speeches++; });
    mission.start();
    for (const index of order) {
      mission.update();
      assert.equal(speeches, 0);
      windows[index].isOpen = false;
    }
    mission.update();
    mission.update();
    assert.equal(speeches, 1);
  }
});

test('the wet desk mission accepts only a fresh inspection after the completion speech ends', () => {
  const events = [];
  const ui = {
    mission(card) { events.push(card.number); },
    record(event) { events.push(event.type); },
    completeMission() { events.push('checked'); },
  };
  const sash = { isOpen: true };
  const missions = createFloodMissions(ui, [sash]);
  missions.start();
  missions.identifyPowerStrip();
  sash.isOpen = false;
  missions.update();
  missions.identifyPowerStrip();
  assert.deepEqual(events, [1, 'flood-window-closed', 'checked']);
  missions.startWetDeskMission();
  missions.startWetDeskMission();
  missions.identifyPowerStrip();
  missions.identifyPowerStrip();
  assert.deepEqual(events, [1, 'flood-window-closed', 'checked', 2, 'flood-power-strip-found', 'checked']);
});

test('evacuation starts after the strip warning and completes on a full roof crossing without a lower-floor visit', () => {
  for (const arrivedDuringWarning of [false, true]) {
    const events = [];
    const missions = createFloodMissions({
      mission(card, options) { events.push([card, options]); },
      completeMission(next, options) { events.push(options); },
      record() {},
    }, [{ isOpen: false }]);
    missions.start();
    missions.update();
    missions.startWetDeskMission();
    missions.completeEvacuation(); // A roof visit before mission 2 succeeds is unrelated.
    missions.startEvacuation();
    missions.identifyPowerStrip();
    assert.equal(missions.state, 'hazard-feedback');
    if (arrivedDuringWarning) missions.completeEvacuation();
    events.length = 0;
    missions.startEvacuation();
    missions.startEvacuation();
    if (!arrivedDuringWarning) assert.equal(missions.state, 'evacuating');
    missions.completeEvacuation();
    missions.completeEvacuation();
    assert.deepEqual(events, [[{
      number: 3, title: '안전한 곳으로 대피하기',
      goal: '침수된 아래층을 피해 계단을 이용해 안전한 곳으로 이동하세요.',
    }, { immediate: true }], { keep: true }]);
    assert.equal(missions.state, 'completed');
  }
});

test('final speech runs once after the completed evacuation card has had a frame to paint', t => {
  const frames = [], events = [];
  const original = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = callback => frames.push(callback);
  t.after(() => {
    if (original) globalThis.requestAnimationFrame = original;
    else delete globalThis.requestAnimationFrame;
  });
  const missions = createFloodMissions({
    mission() {}, record() {}, completeMission() { events.push('checked'); },
  }, [{ isOpen: false }], undefined, undefined, () => events.push('speech'));
  missions.completeEvacuation();
  assert.equal(frames.length, 0);
  missions.start();
  missions.update();
  missions.startWetDeskMission();
  missions.identifyPowerStrip();
  missions.startEvacuation();
  events.length = 0;
  missions.completeEvacuation();
  missions.completeEvacuation();
  assert.equal(missions.state, 'completed');
  frames.shift()();
  assert.deepEqual(events, ['checked']);
  frames.shift()();
  missions.completeEvacuation();
  assert.deepEqual(events, ['checked', 'speech']);
  assert.equal(frames.length, 0);
});
