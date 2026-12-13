import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Vector3 } from 'three';
import { ExploreCollision } from '../src/explore/ExploreCollision.js';
import { CompactCollider } from '../src/explore/CompactCollider.js';
import { createFloodStairEncouragement } from '../src/story/FloodStairEncouragement.js';

test('either stairwell triggers encouragement only on the first ascent from floor three', () => {
  const nav = JSON.parse(readFileSync('public/models/explore/navigation.json'));
  const bytes = gunzipSync(readFileSync('public/models/explore/collision.bin.gz'));
  const collider = new CompactCollider(new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4));
  const paths = [[40.7, -37.5, 0, -1], [36.1, 23.5, 1, 0]];
  for (const path of paths) {
    const captions = [];
    const ui = { speak: ({ text }) => captions.push(text) };
    const update = createFloodStairEncouragement(nav, collider, { ui, bot: {} });
    function walk([x, z, dx, dz], y, from, to) {
      const point = i => ({ x: x + i * dx * 0.04, y, z: z + i * dz * 0.04 });
      const step = Math.sign(to - from);
      for (let i = from; i !== to; i += step) update(point(i), point(i + step));
    }
    walk(path, nav.levels[1], 0, 32);
    walk(path, nav.levels[2], 32, 0);
    assert.equal(captions.length, 0);
    walk(path, nav.levels[2], 0, 32);
    assert.deepEqual(captions, ['잘하고 있어!']);
    for (const next of paths) {
      walk(next, nav.levels[2], 32, 0);
      walk(next, nav.levels[2], 0, 32);
    }
    assert.equal(captions.length, 1);
  }
});

test('walking up either staircase plays the greeting on the third-floor landing', () => {
  const nav = JSON.parse(readFileSync('public/models/explore/navigation.json'));
  const bytes = gunzipSync(readFileSync('public/models/explore/collision.bin.gz'));
  const collision = new ExploreCollision(nav);
  const collider = new CompactCollider(new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4));
  collision.staticCollider = collider;
  collision.meshes.push(collider);
  for (const route of [
    [[36.2, 23.5], [40.7, 23.5], [40.7, 20], [36.2, 20]],
    [[40.6, -37.6], [40.6, -42.15], [39.23, -42.15], [39.23, -37.6]],
  ]) {
    const p = new Vector3(route[0][0], nav.levels[1], route[0][1]);
    const surfaces = [];
    const ui = { speak() { surfaces.push(collider.floorAt(p.x, p.z, p.y)); } };
    const update = createFloodStairEncouragement(nav, collider, { ui, bot: {} });
    for (const [x, z] of route.slice(1)) {
      for (let i = 0; i < 160; i++) {
        const dx = x - p.x, dz = z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.01) break;
        const before = p.clone(), scale = Math.min(0.05 / dist, 1);
        collision.move(p, dx * scale, dz * scale);
        update(before, p);
      }
      assert.ok(Math.hypot(x - p.x, z - p.z) < 0.01);
    }
    assert.equal(surfaces.length, 1);
    assert.ok(Math.abs(surfaces[0] - nav.levels[2]) < 0.04);
  }
});
