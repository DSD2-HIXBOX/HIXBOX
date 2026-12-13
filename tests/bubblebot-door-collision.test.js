import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Box3, Group, Vector3 } from 'three';
import { CompactCollider } from '../src/explore/CompactCollider.js';
import { DoorSlab } from '../src/explore/HingedDoors.js';
import { createBubbleBotCollision } from '../src/explore/BubbleBotDoorCollision.js';

test('only BubbleBot passes classroom leaves and frame edges, while walls and exits still block it', () => {
  const assets = 'public/models/explore/';
  const bytes = gunzipSync(readFileSync(assets + 'collision.bin.gz'));
  const collider = new CompactCollider(new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4));
  const doors = JSON.parse(readFileSync(assets + 'doors.json')).doors.map(config => ({
    config,
    leaves: config.leaves.map(({ min, max }) => ({
      slab: new DoorSlab(new Group(), new Box3(new Vector3(...min), new Vector3(...max))),
    })),
  }));
  const meshes = [collider, ...doors.flatMap(d => d.leaves.map(l => l.slab))];
  const bot = createBubbleBotCollision({ staticCollider: collider, meshes }, doors);
  for (const { config: d } of doors) {
    const point = new Vector3(...d.min).lerp(new Vector3(...d.max), 0.5);
    assert.ok(meshes.some(mesh => mesh.intersects(point.x, d.floor, point.z, 1.7, 0.18)), d.id);
    if (d.motion === 'hinge') {
      assert.ok(bot.isBlocked(point), d.id);
      continue;
    }
    const across = d.axis === 'x' ? 'z' : 'x';
    const middle = point[across];
    for (let offset = -0.7; offset <= 0.7; offset += 0.05) {
      point[across] = middle + offset;
      assert.equal(bot.isBlocked(point), false, d.id);
    }
    point[across] = middle;
    const edge = d.min[d.axis === 'x' ? 0 : 2];
    point[d.axis] = edge - 0.4;
    assert.ok(bot.isBlocked(point), d.id + ' adjacent wall');
    let frameCleared = false;
    for (let offset = 0.24; offset <= 0.3; offset += 0.001) {
      point[d.axis] = edge + offset;
      if (collider.intersects(point.x, point.y - 0.39, point.z, 0.67, 0.28) && !bot.isBlocked(point)) {
        frameCleared = true;
        break;
      }
    }
    assert.ok(frameCleared, d.id + ' frame');
  }
});
