// World-space bounds of the green canopy above the north staircase.
const canopyMaterial = '22재질';
// The two open rooftop doorways still have thin collision panels across
// their frames. Keep the jambs, the surrounding walls and the roof railing.
const removedCollision = [
  { min: [35.73, 16.84, 18.44], max: [41.54, 17.11, 25.28] },
  { min: [34.026, 14.894, 18.276], max: [35.711, 16.947, 18.309] },
  { min: [34.277, 14.894, 25.407], max: [35.962, 16.947, 25.440] },
];
const roofHeight = 14.896;

export function removeRooftopCanopy(root) {
  const canopy = [];
  root.traverse(mesh => {
    if (mesh.isMesh && mesh.material?.name === canopyMaterial &&
        mesh.name === 'batch125NORMAL,POSITION,TEXCOORD_0351') {
      canopy.push(mesh);
    }
  });
  for (const mesh of canopy) mesh.removeFromParent();
}

export function prepareRooftopCollision(positions) {
  let write = 0;
  for (let read = 0; read < positions.length; read += 9) {
    if (positions[read + 1] >= 14.894 && positions[read + 1] <= 17.11 &&
        removedCollision.some(({ min, max }) =>
          [0, 3, 6].every(offset => min.every((lower, axis) => {
            const coordinate = positions[read + offset + axis];
            return coordinate >= lower && coordinate <= max[axis];
          })))) continue;

    // The roof slab's top faces have downward normals in the original
    // collision data. Correct their winding so the walkable-floor query can
    // find the same surface the model already uses. Leave walls and rails alone.
    if (Math.abs(positions[read + 1] - roofHeight) < .002) {
      const [ax, , az] = positions.subarray(read, read + 3);
      const [bx, by, bz, cx, cy, cz] = positions.subarray(read + 3, read + 9);
      const normalY = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      if (Math.abs(by - roofHeight) < .002 && Math.abs(cy - roofHeight) < .002 &&
          Math.min(ax, bx, cx) >= 26.1 && Math.max(ax, bx, cx) <= 41.8 &&
          Math.min(az, bz, cz) >= -43.4 && Math.max(az, bz, cz) <= 48.5 && normalY < 0) {
        positions.set([cx, cy, cz, bx, by, bz], read + 3);
      }
    }

    if (read !== write) positions.copyWithin(write, read, read + 9);
    write += 9;
  }
  return positions.subarray(0, write);
}
