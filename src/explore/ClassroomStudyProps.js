import { Box3, BufferGeometry, Group, Mesh, Sphere, Vector3 } from 'three';

const groupName = 'ClassroomStudyProps';

// The two rooms have the same desk layout and orientation. The offset measured
// between their desktops also matches the lectern positions.
const roomOffset = new Vector3(-0.0015, 0, -9.135);
const deskMaterials = [
  164, 172, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212,
  225, 226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239,
  240, 241, 242, 267, 268, 269, 270, 286, 287, 288, 293, 297, 298,
];

function box(min, max) {
  return new Box3(new Vector3(...min), new Vector3(...max));
}

const studentDesks = {
  materials: new Set(deskMaterials),
  // Split along the aisles to omit the matching pair of desks beside the window.
  regions: [
    box([31.10, 6.605, 1.80], [38.59, 6.89, 5.61]),
    box([33.50, 6.605, 0.87], [38.59, 6.89, 1.80]),
  ],
  unbatched: new Set(),
  // This material also covers the desk frames, which end at y=6.609.
  materialMinY: { 164: 6.62 },
};
const lectern = {
  materials: new Set([164, 237, 243, 245, 295, 296, 297, 298, 338]),
  regions: [box([34.24, 7.035, -0.406], [35.004, 7.121, -0.061])],
  // Transparent parts of the original glasses were left as individual nodes.
  unbatched: new Set(['node18998', 'node18999', 'node19000', 'node19001', 'node19004']),
};

function copyProps(source, prop, target) {
  const materialSlot = Number(/^batch(\d+)NORMAL/.exec(source.name)?.[1]);
  if (!prop.materials.has(materialSlot) && !prop.unbatched.has(source.name)) return;

  const { geometry } = source;
  if (!geometry.index || !geometry.boundingBox) return;
  const sourceBounds = geometry.boundingBox.clone().applyMatrix4(source.matrixWorld);
  const regions = prop.regions.filter(region => region.intersectsBox(sourceBounds));
  if (!regions.length) return;

  const minY = prop.materialMinY?.[materialSlot] ?? -Infinity;
  const indices = [];
  const localBounds = new Box3();
  const local = [new Vector3(), new Vector3(), new Vector3()];
  const world = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < geometry.index.count; i += 3) {
    const triangle = [geometry.index.getX(i), geometry.index.getX(i + 1), geometry.index.getX(i + 2)];
    for (let corner = 0; corner < 3; corner++) {
      local[corner].fromBufferAttribute(geometry.attributes.position, triangle[corner]);
      world[corner].copy(local[corner]).applyMatrix4(source.matrixWorld);
    }
    if (!regions.some(region => world.every(vertex => vertex.y >= minY && region.containsPoint(vertex)))) continue;
    indices.push(...triangle);
    for (const vertex of local) localBounds.expandByPoint(vertex);
  }
  if (!indices.length) return;

  // Spatial batches also hold other objects. Share their vertex buffers and
  // material, and give the copy an index containing only the selected prop faces.
  const subset = new BufferGeometry();
  for (const [key, attribute] of Object.entries(geometry.attributes)) subset.setAttribute(key, attribute);
  subset.setIndex(indices);
  subset.boundingBox = localBounds;
  subset.boundingSphere = localBounds.getBoundingSphere(new Sphere());

  const mesh = new Mesh(subset, source.material);
  source.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
  mesh.position.add(roomOffset);
  mesh.raycast = () => {};
  target.add(mesh);
}

export function installClassroomStudyProps(scene, school) {
  const existing = scene.getObjectByName(groupName);
  if (existing) return existing;

  const props = new Group();
  props.name = groupName;
  school.updateMatrixWorld(true);
  school.traverse(source => {
    if (!source.isMesh) return;
    copyProps(source, studentDesks, props);
    copyProps(source, lectern, props);
  });
  scene.add(props);
  return props;
}
