import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Vector3 } from 'three';
import { CompactCollider } from '../src/explore/CompactCollider.js';
import { ExploreCollision } from '../src/explore/ExploreCollision.js';
import { prepareRooftopCollision } from '../src/explore/RooftopAccess.js';

test('north stairs and both exits lead to the roof decks without removing rail collision', () => {
  const binary = readFileSync('public/models/explore/collision.bin');
  const original = new Float32Array(binary.buffer, binary.byteOffset, binary.byteLength / 4);
  const positions = prepareRooftopCollision(original);
  assert.equal((original.length - positions.length) / 9, 44);

  const navigation = JSON.parse(readFileSync('public/models/explore/navigation.json', 'utf8'));
  const collision = new ExploreCollision(navigation);
  collision.staticCollider = new CompactCollider(positions);
  collision.meshes.push(collision.staticCollider);
  const position = new Vector3(36.2, 11.8496, 23.5);
  const route = [
    [40.7, 23.5], [40.7, 20], [37.55, 20], [35.7, 20],
    [34.9, 19], [34.9, 17], [34.9, 20],
    [35.1, 24.7], [35.1, 27], [35.1, 24.7],
  ];
  for (const [x, z] of route) {
    for (let step = 0; step < 220; step++) {
      const dx = x - position.x, dz = z - position.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.02) break;
      const fraction = Math.min(0.035 / distance, 1);
      collision.move(position, dx * fraction, dz * fraction);
    }
    assert.ok(Math.hypot(x - position.x, z - position.z) < 0.02, `cannot reach ${x}, ${z}`);
  }

  assert.ok(Math.abs(position.y - 14.896) < 0.002);
  assert.ok(!collision.blocked(position.x, position.y, position.z));
  assert.ok(collision.blocked(41.7, 14.896, 30));
});
