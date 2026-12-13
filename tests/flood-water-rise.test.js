import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Scene } from 'three';
import { cameraFloodDepth, installFloodWater } from '../src/story/FloodWater.js';

test('one surface rises at its original speed through the lobby camera and second floor', () => {
  const { levels } = JSON.parse(readFileSync('public/models/explore/navigation.json'));
  const scene = new Scene();
  const advance = installFloodWater(scene, null, levels[1]);
  const surface = scene.getObjectByName('FloodWater');
  const cctv = { x: 33.4, y: 5.25, z: -28.8 };
  const player = { x: 34.35, y: levels[1] + 1.6, z: -5.85 };
  const rate = (4.7456 - 1.87) / (137.5 / 1.2);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8);
  let height = advance(137.5 / 1.2);
  near(height, 4.7456);
  assert.ok(cameraFloodDepth(cctv, height) < 0);
  height = advance(30);
  near(height, 4.7456 + 30 * rate);
  assert.ok(cameraFloodDepth(cctv, height) > 0);
  assert.ok(cameraFloodDepth(player, height) < 0);
  height = advance(80);
  near(height, 4.7456 + 110 * rate);
  assert.ok(cameraFloodDepth(player, height) > 0);
  near(height, surface.position.y);
  near(advance(1000), levels[1] + 2.05);
  near(advance(10), levels[1] + 2.05);
});
