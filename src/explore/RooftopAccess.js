import { BackSide, BufferGeometry, DoubleSide, Mesh, Vector3 } from 'three';

// The two open rooftop doorways still have thin collision panels across
// their frames. Keep the jambs, the surrounding walls and the roof railing.
export const rooftopDoorways = [
  { min: [34.026, 14.894, 18.276], max: [35.711, 16.947, 18.309] },
  { min: [34.277, 14.894, 25.407], max: [35.962, 16.947, 25.440] },
];
const roofHeight = 14.896;

export function repairRooftopStairwell(root) {
  // These are the original GLTFLoader mesh names. The wall batch also contains
  // lower-storey geometry, so limit its interior finish to roof-level faces.
  const walls = root.getObjectByName('batch126NORMAL,POSITION,TEXCOORD_0231');
  const vault = root.getObjectByName('batch126NORMAL,POSITION,TEXCOORD_0261');
  const ceiling = root.getObjectByName('batch125NORMAL,POSITION,TEXCOORD_0351');
  if (!walls) return;
  if (ceiling) ceiling.material = walls.material;
  if (vault) {
    vault.material = vault.material.clone();
    vault.material.side = DoubleSide;
  }

  walls.updateWorldMatrix(true, false);
  const { index, attributes } = walls.geometry;
  const point = new Vector3();
  const indices = [];
  for (let i = 0; i < (index?.count ?? attributes.position.count); i += 3) {
    const face = [0, 1, 2].map(j => index ? index.getX(i + j) : i + j);
    if (face.every(j => point.fromBufferAttribute(attributes.position, j)
      .applyMatrix4(walls.matrixWorld).y >= roofHeight - 0.005)) indices.push(...face);
  }
  const geometry = new BufferGeometry();
  for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
  geometry.setIndex(indices);
  const finish = walls.material.clone();
  finish.side = BackSide;
  const lining = new Mesh(geometry, finish);
  lining.name = 'RooftopStairwellInterior';
  walls.add(lining);
}

export function prepareRooftopCollision(positions) {
  let write = 0;
  for (let read = 0; read < positions.length; read += 9) {
    if (positions[read + 1] >= 14.894 && positions[read + 1] <= 17.11 &&
        rooftopDoorways.some(({ min, max }) =>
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
