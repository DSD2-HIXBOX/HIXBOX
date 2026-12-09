import test from 'node:test';
import assert from 'node:assert/strict';
import { createFloodOpening, BROADCAST_AT } from '../src/story/FloodOpening.js';

test('flood opening strikes at 0 s, broadcasts at 1.5 s and unlocks only when the broadcast ends', () => {
  const log = [];
  let endBroadcast;
  const opening = createFloodOpening({
    strike: () => log.push('strike'),
    startBroadcast: done => { log.push('broadcast'); endBroadcast = done; },
    onFinished: () => log.push('finished'),
  });
  assert.equal(opening.locked, true);
  opening.update(0.25); // First running frame is 0 s.
  assert.deepEqual(log, ['strike']);
  for (let time = 0.25; time < BROADCAST_AT; time += 0.25) opening.update(0.25);
  assert.deepEqual(log, ['strike']);
  opening.update(0.25); // 1.5 s
  assert.deepEqual(log, ['strike', 'broadcast']);
  for (let i = 0; i < 600; i++) opening.update(1 / 60);
  assert.equal(opening.locked, true, 'stays locked until the speech really ends');
  endBroadcast();
  assert.equal(opening.locked, false);
  assert.deepEqual(log, ['strike', 'broadcast', 'finished']);
});
