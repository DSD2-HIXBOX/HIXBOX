import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {ANNOUNCEMENT_SECONDS, FireEscapeStory, INTRO_SECONDS, WINDOW_SECONDS} from '../src/story/FireEscapeStory.js';
import {collisionBytes} from '../src/story/FireEscapeWorld.js';
import {FireEscapeEffects, smokeDensity} from '../src/story/FireEscapeEffects.js';

const noInput = {nearDoor: false, lookingAtWindow: false};
const arrival = {...noInput, nearDoor: true};
const gaze = {...noInput, lookingAtWindow: true};

test('smoke is present at startup and keeps thickening without a stage change', () => {
  const densities = [0, 6, 18, 36, 60, 75].map(smokeDensity);
  assert(densities[0] >= .5);
  assert(densities.every((density, index) => index === 0 || density > densities[index - 1]));
  assert.equal(smokeDensity(180), densities.at(-1));
});

test('alarm and announcement precede free movement to the door', () => {
  const story = new FireEscapeStory();
  story.update(INTRO_SECONDS - 1, arrival);
  assert.equal(story.alarm, false);
  assert.equal(story.canSelectBelongings, false);
  story.update(1, arrival);
  assert.equal(story.alarm, true);
  assert.equal(story.canSelectBelongings, true);
  story.update(ANNOUNCEMENT_SECONDS, {...arrival, announcementPlaying: true});
  assert.equal(story.step, 1);
  story.update(.1, arrival);
  assert.equal(story.step, 2);
  story.update(2, noInput);
  assert.equal(story.step, 2);
  story.update(.1, {...noInput, doorOpened: true});
  assert.equal(story.step, 3);
  assert.equal(story.canSelectBelongings, false);
});

test('window focus and traversing the classroom door and corridor are required to finish', () => {
  const story = new FireEscapeStory();
  story.update(INTRO_SECONDS, noInput);
  story.update(ANNOUNCEMENT_SECONDS, noInput);
  story.update(.1, arrival);
  story.update(WINDOW_SECONDS * .8, gaze);
  story.update(.1, noInput);
  story.update(WINDOW_SECONDS * .8, gaze);
  assert.equal(story.step, 3);
  story.update(.5, gaze);
  assert.equal(story.step, 4);
  story.update(.1, {...noInput, doorOpened: true, lowReady: true});
  assert.equal(story.completed, false);
  story.update(.1, {...noInput, passedCorridor: true});
  assert.equal(story.completed, false);
  story.update(.1, {...noInput, crossedClassroomDoor: true});
  assert.equal(story.completed, false);
  story.update(.1, {...noInput, passedCorridor: true});
  assert.equal(story.completed, true);
  story.reset();
  assert.deepEqual(story, new FireEscapeStory());
});

test('oxygen drains more slowly and crouching is required only in dense smoke', () => {
  const story = new FireEscapeStory();
  story.updateOxygen(1, 'light', false, true);
  assert.equal(story.oxygen, 100);
  story.updateOxygen(1, 'light', true, false);
  assert.equal(story.oxygen, 98);
  story.updateOxygen(1, 'dense', false, true);
  assert.equal(story.oxygen, 96);
  story.updateOxygen(1, 'dense', true, true);
  story.updateOxygen(1, null, false, false);
  assert.equal(story.oxygen, 96);
});

test('smoke is dense near a visible thick plume and light farther away', () => {
  const cloud = {visible: true, position: {x: 39, z: -10}, scale: {x: 2}, material: {opacity: .75}};
  const effects = {corridor: [cloud], indoorTime: 0};
  const smokeAt = position => FireEscapeEffects.prototype.smokeAt.call(effects, position);
  assert.equal(smokeAt({x: 39, y: 5.75, z: -10}), 'dense');
  assert.equal(smokeAt({x: 39, y: 5.75, z: -9}), 'light');
  assert.equal(smokeAt({x: 39, y: 5.75, z: -1}), null);
});

test('collision loader accepts both gzip payloads and HTTP-decoded triangles', () => {
  const triangles = new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const plain = new Uint8Array(triangles.buffer);
  assert.deepEqual(collisionBytes(plain), triangles);
  assert.deepEqual(collisionBytes(gzipSync(plain)), triangles);
  assert.throws(() => collisionBytes(new Uint8Array([1, 2, 3])), /충돌 데이터/);
});
import {FireEscapeGuidance, corridorRoute} from '../src/story/FireEscapeGuidance.js';

test('Pai guides once per continuous smoke exposure and wrong turn', () => {
  const guidance = new FireEscapeGuidance();
  guidance.update(9.9, 'dense', false, null);
  guidance.update(.1, 'dense', true, null);
  guidance.update(9.9, 'dense', false, null);
  guidance.update(.1, 'light', false, null);
  guidance.update(9.9, 'dense', false, null);
  assert.deepEqual(guidance.pending, []);
  guidance.update(.1, 'dense', false, 'wrong');
  guidance.update(30, 'dense', false, 'wrong');
  assert.deepEqual(guidance.pending, ['smoke', 'route']);
  guidance.update(.1, 'dense', true, 'right');
  guidance.update(.1, 'dense', true, 'wrong');
  assert.deepEqual(guidance.pending, ['smoke', 'route', 'route']);
  guidance.reset();
  assert.deepEqual(guidance.pending, []);
});

test('Pai uses corridor position relative to the classroom doorway', () => {
  const door = {config: {floor: 5.75}, openingCenter: {x: 38.65, z: -9.8}};
  const at = (x, z) => corridorRoute({x: 38.65 + x, y: 5.75, z: -9.8 + z}, door);
  assert.equal(at(-1, -5), null);
  assert.equal(at(.4, 0), null);
  assert.equal(at(.6, -1), 'wrong');
  assert.equal(at(.6, 1), 'right');
  assert.equal(at(3, 1), 'wrong');
});
