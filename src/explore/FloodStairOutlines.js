import { Box3, BufferGeometry, Float32BufferAttribute, Mesh, Vector3 } from 'three';

// Use the horizontal terrazzo tread faces of the authored stairs as outline
// masks. Keep them out of the scene, collision world and interaction raycast.
export function createFloodStairOutlines(root, navigation, player, maskMaterial) {
  root.updateWorldMatrix(true, true);
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const box = new Box3(), size = new Vector3(), center = new Vector3();
  const wells = navigation.wells.map(well => ({
    well, axis: navigation.ramps.find(r => r.well === well.id).axis, faces: [],
  }));
  root.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material?.name?.startsWith('floor terrazzo')) return;
    const { index, attributes: { position } } = mesh.geometry;
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      a.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(mesh.matrixWorld);
      box.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
      box.getSize(size);
      if (size.y > 0.002) continue;
      box.getCenter(center);
      for (const { well, axis, faces } of wells) {
        if (center.x < well.min[0] || center.x > well.max[0] ||
            center.z < well.min[2] || center.z > well.max[2] ||
            center.y < navigation.levels[0] || center.y > well.max[1] + 0.02) continue;
        // Match the tread dimensions used by the school's navigation importer.
        if (size[axis] < 0.08 || size[axis] > 0.4 || size[axis === 'x' ? 'z' : 'x'] < 0.8) continue;
        faces.push({ height: center.y, vertices: [...a.toArray(), ...b.toArray(), ...c.toArray()] });
      }
    }
  });
  return wells.filter(({ faces }) => faces.length).map(({ well, faces }) => {
    faces.sort((first, second) => first.height - second.height);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(faces.flatMap(f => f.vertices), 3));
    const target = new Mesh(geometry, maskMaterial);
    target.name = 'AscendingStairOutline-' + well.id;
    return { target, isSelectable() {
      // Only light the remaining ascent to the next floor, including the
      // second flight after the intermediate landing and the rooftop stairs.
      const nextFloor = navigation.levels.find(y => y > player.y + 0.05) ?? Infinity;
      const first = faces.findIndex(f => f.height > player.y + 0.025);
      if (first < 0 || faces[first].height > nextFloor + 0.01) return false;
      let end = first + 1;
      while (end < faces.length && faces[end].height <= nextFloor + 0.01) end++;
      geometry.setDrawRange(first * 3, (end - first) * 3);
      return true;
    } };
  });
}
