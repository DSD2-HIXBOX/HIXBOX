import { Box3, Vector3 } from 'three';

// The playground fence and the adjoining black enclosure visible behind it.
// Narrow volumes keep the nearby concrete walls and unrelated metalwork intact.
const fenceRuns = [
  new Box3(new Vector3(-28.847, 1.54, -10.128), new Vector3(-28.743, 4.55, 56.657)),
  new Box3(new Vector3(-25.147, 1.54, 56.651), new Vector3(5.271, 4.55, 56.757)),
  new Box3(new Vector3(-33.297, 2.39, -11.928), new Vector3(-33.192, 5.40, 21.427)),
  new Box3(new Vector3(-54.497, 2.39, -11.928), new Vector3(-54.392, 5.40, 21.427)),
  new Box3(new Vector3(-54.497, 2.39, -11.928), new Vector3(-33.192, 5.40, -11.773)),
  new Box3(new Vector3(-54.497, 2.39, 21.322), new Vector3(-33.192, 5.40, 21.427)),
];
const fenceMaterials = new Set(['[Fencing_Diamond_Mesh]', '[Metal_Corrogated_Shiny]2']);

export function removePlaygroundFence(root) {
  root.updateMatrixWorld(true);
  const bounds = new Box3();
  const vertices = [new Vector3(), new Vector3(), new Vector3()];
  const remove = [];
  root.traverse(mesh => {
    if (!mesh.isMesh || !fenceMaterials.has(mesh.material?.name)) return;
    const geometry = mesh.geometry;
    geometry.computeBoundingBox();
    bounds.copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    const runs = fenceRuns.filter(run => run.intersectsBox(bounds));
    if (!runs.length) return;
    if (runs.some(run => run.containsBox(bounds))) {
      remove.push(mesh);
      return;
    }

    // A few metal batches share geometry with nearby non-fence structures.
    const position = geometry.attributes.position;
    const index = geometry.index;
    const length = index?.count ?? position.count;
    const keep = [];
    for (let i = 0; i < length; i += 3) {
      const a = index ? index.getX(i) : i;
      const b = index ? index.getX(i + 1) : i + 1;
      const c = index ? index.getX(i + 2) : i + 2;
      vertices[0].fromBufferAttribute(position, a).applyMatrix4(mesh.matrixWorld);
      vertices[1].fromBufferAttribute(position, b).applyMatrix4(mesh.matrixWorld);
      vertices[2].fromBufferAttribute(position, c).applyMatrix4(mesh.matrixWorld);
      if (!runs.some(run => vertices.every(vertex => run.containsPoint(vertex)))) {
        keep.push(a, b, c);
      }
    }
    if (!keep.length) {
      remove.push(mesh);
    } else if (keep.length !== length) {
      mesh.geometry = geometry.clone();
      mesh.geometry.setIndex(keep);
    }
  });
  for (const mesh of remove) mesh.removeFromParent();
}

export function removePlaygroundFenceCollision(positions) {
  const vertex = new Vector3();
  let write = 0;
  let start = 0;
  for (let read = 0; read < positions.length; read += 9) {
    if (!fenceRuns.some(run =>
      run.containsPoint(vertex.fromArray(positions, read)) &&
      run.containsPoint(vertex.fromArray(positions, read + 3)) &&
      run.containsPoint(vertex.fromArray(positions, read + 6)))) continue;
    if (write !== start) positions.copyWithin(write, start, read);
    write += read - start;
    start = read + 9;
  }
  positions.copyWithin(write, start);
  return positions.subarray(0, write + positions.length - start);
}
