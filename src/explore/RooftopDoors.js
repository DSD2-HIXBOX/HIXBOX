import { Box3, BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { bindDoorInteraction, DoorSlab } from './HingedDoors.js';
import { rooftopDoorways } from './RooftopAccess.js';

// Only the old stationary leaf faces are replaced. The jambs and lintels
// share the same model batches and must remain in the static scene.
function removeStationaryLeaf(mesh, aperture) {
  if (!mesh) return;
  mesh.updateWorldMatrix(true, false);
  const geometry = mesh.geometry;
  const { index, attributes: { position } } = geometry;
  const pt = new Vector3(), keep = [];
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const face = [0, 1, 2].map(j => index ? index.getX(i + j) : i + j);
    if (!face.every(j => aperture.containsPoint(pt.fromBufferAttribute(position, j)
      .applyMatrix4(mesh.matrixWorld)))) keep.push(...face);
  }
  mesh.geometry = geometry.clone();
  mesh.geometry.setIndex(keep);
}

export function installRooftopDoors(root, registry, collision) {
  const steel = new MeshStandardMaterial({ color: 0xe0e3e5, metalness: 0.58, roughness: 0.48 });
  const hardware = new MeshStandardMaterial({ color: 0xb2b8bc, metalness: 0.75, roughness: 0.3 });
  const exits = [];
  for (const [i, { min, max }] of rooftopDoorways.entries()) {
    const aperture = new Box3(new Vector3(...min), new Vector3(...max));
    const center = aperture.getCenter(new Vector3());
    removeStationaryLeaf(root.getObjectByName('batch12NORMAL,POSITION,TEXCOORD_025' + (i + 1)), aperture);
    const width = max[0] - min[0] - 0.016, height = max[1] - min[1] - 0.02;
    const pivot = new Group();
    pivot.name = 'RooftopSteelDoor-' + (i + 1);
    pivot.position.set(min[0] + 0.008, min[1] + 0.012, center.z);
    root.add(pivot);
    function part(geometry, material, x, y, z) {
      const mesh = new Mesh(geometry, material);
      mesh.position.set(x, y, z);
      pivot.add(mesh);
      registry.movingMeshes.add(mesh);
      return mesh;
    }
    const panel = part(new BoxGeometry(width, height, 0.046), steel, width / 2, height / 2, 0);
    // A vertical pull with two stand-offs on each face, opposite the hinge.
    for (const side of [-1, 1]) {
      for (const y of [0.94, 1.16]) {
        part(new CylinderGeometry(0.012, 0.012, 0.06, 12), hardware,
          width - 0.12, y, side * 0.052).rotation.x = Math.PI / 2;
      }
      part(new CylinderGeometry(0.014, 0.014, 0.248, 12), hardware, width - 0.12, 1.05, side * 0.082);
    }
    panel.geometry.computeBoundingBox();
    const slab = new DoorSlab(pivot, panel.geometry.boundingBox.clone().translate(panel.position));
    const door = {
      id: pivot.name, label: '옥상 철문', config: { motion: 'hinge', min, max }, floor: min[1],
      openingCenter: center, open: false, progress: 0, blocked: false,
      leaves: [{ pivot, slab, closedPosition: pivot.position.clone(), slide: new Vector3(),
        angle: (i === 0 ? -1 : 1) * Math.PI / 2 }],
    };
    // Outer faces of the stairwell walls, beyond the recessed door leaves.
    exits.push({ door, outward: i === 0 ? -1 : 1, outerZ: i === 0 ? 18.18 : 25.54 });
    bindDoorInteraction(pivot, door);
    registry.doors.push(door);
    registry.targets.push(pivot);
    collision.meshes.push(slab);
    pivot.updateMatrixWorld(true);
  }
  return exits;
}
