import { Vector3 } from 'three';

// Search only when neither the target nor the player's recent route is reachable.
// Yield after each grid expansion to spread collision checks across animation frames.
function* findDetour(start, goal, clear) {
  const frontier = [{ point: start, x: 0, z: 0, cost: 0, score: 0, parent: null }];
  const visited = new Set();
  const cellSize = 0.45;
  while (frontier.length && visited.size < 700) {
    frontier.sort((a, b) => b.score - a.score);
    const node = frontier.pop();
    const key = node.x + ',' + node.z;
    if (visited.has(key)) continue;
    visited.add(key);
    if (node.parent && clear(node.point, goal)) {
      const route = [];
      for (let n = node; n.parent; n = n.parent) route.unshift(n.point);
      return route;
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = node.x + dx, z = node.z + dz;
      if (visited.has(x + ',' + z)) continue;
      const point = new Vector3(start.x + x * cellSize, start.y, start.z + z * cellSize);
      if (!clear(node.point, point)) continue;
      const cost = node.cost + cellSize;
      frontier.push({ point, x, z, cost, score: cost + point.distanceTo(goal), parent: node });
    }
    yield;
  }
  return [];
}

export function createBubbleBotNavigation(isBlocked) {
  const sample = new Vector3(), next = new Vector3(), desired = new Vector3(), velocity = new Vector3();
  const trail = [];
  let route = [], search = null, recheck = 0;

  function reset() {
    trail.length = 0;
    route = [];
    search = null;
    recheck = 0;
    velocity.set(0, 0, 0);
  }

  function move(position, goal, viewer, dt) {
    const last = trail.at(-1);
    if (!last || last.distanceToSquared(viewer) > 0.16) {
      trail.push(viewer.clone());
      if (trail.length > 100) trail.shift();
    }
    // Test the full flight segment, including vertical movement on stairs.
    function clear(from, to) {
      const steps = Math.max(1, Math.ceil(from.distanceTo(to) / 0.14));
      const personalSpace = Math.min(0.68 ** 2, from.distanceToSquared(viewer));
      for (let i = 1; i <= steps; i++) {
        sample.lerpVectors(from, to, i / steps);
        if (sample.distanceToSquared(viewer) + 1e-6 < personalSpace || isBlocked(sample)) return false;
      }
      return true;
    }
    if ((recheck -= dt) <= 0) {
      recheck = 0.25;
      if (clear(position, goal)) {
        route = [];
        search = null;
      } else if (!route.length && !search) {
        // Actual player positions carry the height through doorways, turns and stairs.
        const index = trail.findLastIndex(p => p.distanceToSquared(viewer) > 0.8 ** 2 &&
          p.distanceToSquared(position) > 0.35 ** 2 && clear(position, p));
        if (index >= 0) {
          route.push(trail[index]);
          trail.splice(0, index + 1);
        } else {
          const destination = goal.clone();
          search = findDetour(position.clone(), destination, clear);
        }
      }
    }
    if (search) {
      for (let i = 0; i < 3; i++) {
        const result = search.next();
        if (!result.done) continue;
        route = result.value;
        search = null;
        break;
      }
      if (search || !route.length) {
        velocity.set(0, 0, 0);
        return;
      }
    }

    if (route.length && position.distanceToSquared(route[0]) < 0.12 ** 2) route.shift();
    desired.subVectors(route[0] ?? goal, position);
    const distance = desired.length();
    if (distance < 0.015) { velocity.set(0, 0, 0); return; }
    const speed = Math.min(6.5, 1.8 + 0.9 * position.distanceTo(goal), distance * 6);
    desired.multiplyScalar(speed / distance);
    velocity.lerp(desired, 1 - Math.exp(-8 * dt));
    next.copy(velocity).multiplyScalar(dt).clampLength(0, distance).add(position);
    if (clear(position, next)) {
      position.copy(next);
    } else {
      velocity.set(0, 0, 0);
      route = [];
      recheck = 0;
    }
  }
  return { move, reset, stop() { velocity.set(0, 0, 0); } };
}
