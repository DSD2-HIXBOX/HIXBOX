// The collision asset stores static triangles without object names. Select the
// narrow jamb, sill and header strips around each sliding-door assembly.
function collectFrameTriangles(collider, door, frames) {
  const along = door.axis === 'x' ? 0 : 2;
  const across = 2 - along;
  const min = [...door.min], max = [...door.max];
  min[along] -= 0.045;
  max[along] += 0.045;
  min[across] -= 0.1;
  max[across] += 0.1;
  min[1] = door.floor - 0.015;
  max[1] += 0.06;
  const { cellSize, cells, limits } = collider;
  for (let x = Math.floor(min[0] / cellSize); x <= Math.floor(max[0] / cellSize); x++) {
    for (let z = Math.floor(min[2] / cellSize); z <= Math.floor(max[2] / cellSize); z++) {
      for (const index of cells.get(x + ',' + z) ?? []) {
        const k = index * 6;
        if (limits[k] < min[0] || limits[k + 3] > max[0] ||
            limits[k + 1] < min[1] || limits[k + 1] > max[1] ||
            limits[k + 2] < min[2] || limits[k + 5] > max[2]) continue;
        // The outer jamb faces extend above the leaf to the top of the surround.
        if (limits[k + 4] > max[1] + 0.8) continue;
        if (limits[k + along + 3] <= door.min[along] + 0.035 ||
            limits[k + along] >= door.max[along] - 0.035 ||
            limits[k + 4] <= door.min[1] + 0.035 ||
            (limits[k + 1] >= door.max[1] - 0.035 && limits[k + 4] <= max[1])) frames.add(index);
      }
    }
  }
}

export function createBubbleBotCollision(collision, doors) {
  const collider = collision.staticCollider;
  const frames = new Set(), leaves = new Set();
  for (const door of doors) {
    if (door.config.motion !== 'single-slide') continue;
    collectFrameTriangles(collider, door.config, frames);
    for (const leaf of door.leaves) leaves.add(leaf.slab);
  }
  return {
    staticBlocked(x, y, z, height, radius) {
      return collider.intersects(x, y, z, height, radius, frames);
    },
    isBlocked(point) {
      const radius = 0.28;
      const bottom = point.y - radius - Math.max(0.08, collider.stepClearance ?? 0.11);
      const height = point.y + radius - bottom;
      return collision.meshes.some(mesh => !leaves.has(mesh) &&
        mesh.intersects(point.x, bottom, point.z, height, radius, mesh === collider ? frames : undefined));
    },
  };
}
