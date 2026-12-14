import test from 'node:test';
import assert from 'node:assert/strict';
import {reportKeywords} from '../src/story/FireEscapeReportPhone.js';
import {gzipSync} from 'node:zlib';
import {ANNOUNCEMENT_SECONDS, FireEscapeStory, INTRO_SECONDS} from '../src/story/FireEscapeStory.js';
import {collisionBytes} from '../src/story/FireEscapeWorld.js';
import {FireEscapeEffects, smokeDensity} from '../src/story/FireEscapeEffects.js';

const noInput = {};

test('smoke is present at startup and keeps thickening without a stage change', () => {
  const densities = [0, 6, 18, 36, 60, 75].map(smokeDensity);
  assert(densities[0] >= .5);
  assert(densities.every((density, index) => index === 0 || density > densities[index - 1]));
  assert.equal(smokeDensity(180), densities.at(-1));
});

test('alarm and announcement precede free movement to the door', () => {
  const story = new FireEscapeStory();
  story.update(INTRO_SECONDS - 1, noInput);
  assert.equal(story.alarm, false);
  assert.equal(story.canSelectBelongings, false);
  story.update(1, noInput);
  assert.equal(story.alarm, true);
  assert.equal(story.canSelectBelongings, true);
  story.update(ANNOUNCEMENT_SECONDS, {...noInput, announcementPlaying: true});
  assert.equal(story.step, 1);
  story.update(.1, noInput);
  assert.equal(story.step, 2);
  story.update(2, noInput);
  assert.equal(story.step, 2);
  story.update(.1, {...noInput, doorOpened: true});
  assert.equal(story.step, 3);
  assert.equal(story.canSelectBelongings, false);
});


test('opening the classroom door starts evacuation without a window check', () => {
  const story = new FireEscapeStory();
  story.update(INTRO_SECONDS + ANNOUNCEMENT_SECONDS, noInput);
  assert.equal(story.step, 2);
  story.update(.1, {doorOpened: true});
  assert.equal(story.step, 3);
  story.update(.1, {passedCorridor: true});
  assert.equal(story.completed, false);
  story.update(.1, {crossedClassroomDoor: true});
  assert.equal(story.completed, false);
  story.update(.1, {passedCorridor: true});

  assert.equal(story.step, 4);
  assert.equal(story.completed, false);
  assert.equal(story.reportEmergency('119'), false);
  story.update(.1, {doorOpened: true});
  assert.equal(story.step, 4);
  story.update(.1, {crossedMainExit: true});
  assert.equal(story.step, 5);
  assert.equal(story.reportEmergency('112'), false);

  assert.equal(story.reportEmergency('119'), false);
  assert.equal(story.reportEmergency('119', {school: true}), false);
  assert.equal(story.reportEmergency('119', {fire: true}), false);
  assert.equal(story.reportEmergency('119', reportKeywords('여기 공주 초등학교인데 학교에 불이 났어요!!')), true);
  assert.equal(story.reportEmergency('119', {school: true, fire: true}), false);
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

test('Pai warns after five continuous seconds upright in dense corridor smoke', () => {
  const guidance = new FireEscapeGuidance();
  guidance.update(4, 'dense', false, null);
  guidance.update(4.9, 'dense', false, null, true);
  assert.deepEqual(guidance.pending, []);
  guidance.update(.1, 'dense', true, null, true);
  guidance.update(4.9, 'dense', false, null, true);
  assert.deepEqual(guidance.pending, []);
  guidance.update(.1, 'dense', false, null, true);
  guidance.update(10, 'dense', false, null, true);
  assert.deepEqual(guidance.pending, ['smoke']);
});

test('speech keywords accept Korean spacing and attached particles', () => {
  assert.deepEqual(reportKeywords('공주초등학교인데요'), {school: true, fire: false});
  assert.deepEqual(reportKeywords('학교에 불이 났어요'), {school: false, fire: true});
  assert.deepEqual(reportKeywords('공주 초등학교에 불!'), {school: true, fire: true});
  assert.deepEqual(reportKeywords('공주초등학교에서불이났어요'), {school: true, fire: true});
  assert.deepEqual(reportKeywords('불편해요'), {school: false, fire: false});
});
