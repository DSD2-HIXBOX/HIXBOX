import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { createFloodRoofArrival } from '../src/story/FloodRoofArrival.js';
import { installRooftopDoors } from '../src/explore/RooftopDoors.js';
import { installDoors } from '../src/explore/HingedDoors.js';
import { ExploreInteraction } from '../src/explore/ExploreInteraction.js';
import { CompactCollider } from '../src/explore/CompactCollider.js';
import { ExploreCollision } from '../src/explore/ExploreCollision.js';
import { prepareRooftopCollision } from '../src/explore/RooftopAccess.js';

test('north stairs and both exits lead to the roof decks without removing rail collision', () => {
  const binary = readFileSync('public/models/explore/collision.bin');
  const original = new Float32Array(binary.buffer, binary.byteOffset, binary.byteLength / 4);
  const positions = prepareRooftopCollision(original);
  assert.equal((original.length - positions.length) / 9, 32);

  const navigation = JSON.parse(readFileSync('public/models/explore/navigation.json', 'utf8'));
  const collision = new ExploreCollision(navigation);
  collision.staticCollider = new CompactCollider(positions);
  collision.meshes.push(collision.staticCollider);
  // The original ceiling slab and the three enclosing walls block bodies.
  for (const [x, y, z] of [[38, 16.7, 20], [38, 15.5, 18.45],
                           [38, 15.5, 25.27], [41.53, 15.5, 22]]) {
    assert.ok(collision.staticCollider.intersects(x, y, z, 0.4, 0.08));
  }
  const root = new Group();
  const registry = installDoors(root, { doors: [] }, new Map(), collision);
  installRooftopDoors(root, registry, collision);
  const interaction = new ExploreInteraction({ ...registry, root, occluders: [] });
  const camera = new PerspectiveCamera();
  for (const [i, door] of registry.doors.entries()) {
    const { x, z } = door.openingCenter;
    const inside = i === 0 ? 1 : -1;
    assert.ok(collision.blocked(x, 14.896, z));
    camera.position.set(x, 16.1, z + inside * 2.1);
    camera.lookAt(door.openingCenter);
    camera.updateMatrixWorld();
    const target = interaction.fromCamera(camera);
    assert.equal(target, door.leaves[0].pivot);
    interaction.activate(target);
    registry.update(0.05);
    assert.ok(door.progress > 0 && door.progress < 1);
    assert.ok(target.rotation.y * inside < 0);
    for (let frame = 0; frame < 100; frame++) registry.update(0.02);
    assert.equal(door.progress, 1);
    assert.ok(!collision.blocked(x, 14.896, z));
  }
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
  for (const door of registry.doors) {
    interaction.activate(door.leaves[0].pivot);
    for (let frame = 0; frame < 100; frame++) registry.update(0.02);
    assert.equal(door.progress, 0);
    assert.ok(collision.blocked(door.openingCenter.x, 14.896, door.openingCenter.z));
  }
});

test('either door reports a crossing after the whole body clears the exterior wall', () => {
  const root = new Group(), collision = new ExploreCollision();
  const registry = installDoors(root, { doors: [] }, new Map(), collision);
  const exits = installRooftopDoors(root, registry, collision);
  for (const first of exits) {
    registry.reset();
    let arrivals = 0;
    const update = createFloodRoofArrival(exits, collision.radius, () => { arrivals++; });
    for (const exit of [first, ...exits.filter(other => other !== first)]) {
      const { door, outward, outerZ } = exit;
      const { x, z } = door.openingCenter;
      const point = at => new Vector3(x, door.floor, at);
      const inside = point(z - outward * 0.5);
      const threshold = point(outerZ);
      const outside = point(outerZ + outward * (collision.radius + 0.01));
      const count = arrivals;
      update(inside, outside); // Closed door.
      door.leaves[0].pivot.userData.onInteract();
      registry.update(2);
      update(inside, inside); // Only opened the door.
      update(inside, threshold);
      update(threshold, inside); // Turned back.
      update(outside, inside); // Entering the stairwell.
      update(inside, threshold);
      const partial = point(outerZ + outward * (collision.radius - 0.01));
      update(threshold, partial);
      assert.equal(arrivals, count);
      update(partial, outside);
      assert.equal(arrivals, count + 1);
    }
  }
});
