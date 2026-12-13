import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createBubbleBotNavigation } from '../src/character/BubbleBotNavigation.js';

test('a distant or abruptly reversed target is reached by continuous, speed-limited flight', () => {
  const nav = createBubbleBotNavigation(() => false);
  const bot = new Vector3(), target = new Vector3(18, 3, 0), viewer = new Vector3(19.5, 3, 0);
  let fastest = 0;
  for (let frame = 0; frame < 600; frame++) {
    if (frame === 12) { target.x = -18; viewer.x = -19.5; }
    const previous = bot.clone();
    nav.move(bot, target, viewer, 1 / 60);
    const speed = bot.distanceTo(previous) * 60;
    assert.ok(speed <= 6.501);
    if (frame === 12) assert.ok(bot.x > previous.x, 'retain momentum on reversal');
    fastest = Math.max(fastest, speed);
  }
  assert.ok(fastest > 5);
  assert.ok(bot.distanceTo(target) < 0.03);
});

test('flies around a solid partition and waits safely when the passage is closed', () => {
  let sealed = true;
  const blocked = p => Math.abs(p.x) < 0.38 && (sealed || Math.abs(p.z) < 1.45);
  const nav = createBubbleBotNavigation(blocked);
  const bot = new Vector3(-1.8, 2, 0), target = new Vector3(1.8, 2, 0), viewer = new Vector3(3, 2, 0);
  for (let frame = 0; frame < 1400; frame++) {
    if (frame === 150) { assert.ok(bot.x < 0); sealed = false; }
    nav.move(bot, target, viewer, 1 / 60);
    assert.ok(!blocked(bot));
  }
  assert.ok(bot.distanceTo(target) < 0.03);
});
