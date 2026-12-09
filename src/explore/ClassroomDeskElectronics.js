import {
  BoxGeometry, CatmullRomCurve3, Group, Mesh, MeshStandardMaterial, TubeGeometry, Vector3,
} from 'three';

export const powerStripSize = { width: 0.32, height: 0.028, depth: 0.066 };

export function installClassroomDeskElectronics(scene) {
  const props = new Group();
  props.name = 'ClassroomDeskElectronics';
  scene.add(props);

  const ivory = new MeshStandardMaterial({ color: 0xe5e1d8, roughness: 0.63 });
  const dark = new MeshStandardMaterial({ color: 0x24272a, roughness: 0.73 });
  const silver = new MeshStandardMaterial({ color: 0x828a91, metalness: 0.35, roughness: 0.55 });
  const glass = new MeshStandardMaterial({ color: 0x172127, roughness: 0.27 });
  const box = new BoxGeometry(1, 1, 1);
  function part(parent, material, width, height, depth, x, y, z) {
    const mesh = new Mesh(box, material);
    mesh.scale.set(width, height, depth);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  function cable(material, radius, segments, points) {
    const path = new CatmullRomCurve3(points.map(point => new Vector3(...point)));
    props.add(new Mesh(new TubeGeometry(path, segments, radius, 5, false), material));
  }

  // Desktop directly beside the puddle desk. Original top is at y=6.6366.
  const desktop = 6.637;
  const strip = new Group();
  strip.name = 'ClassroomPowerStrip';
  strip.position.set(32.62, desktop, -8.23);
  props.add(strip);
  const { width, height, depth } = powerStripSize;
  part(strip, ivory, width, height, depth, 0, height / 2, 0);
  part(strip, dark, 0.024, 0.005, 0.023, 0.126, height, 0); // Power switch
  part(strip, dark, 0.044, 0.024, 0.038, 0.045, height + 0.012, 0);
  part(strip, dark, 0.041, 0.018, 0.039, -0.041, height + 0.009, 0);
  part(strip, ivory, 0.054, 0.031, 0.044, -0.119, height + 0.0155, 0);

  // Laptop faces the aisle, with the hinge at the back of the keyboard.
  part(props, silver, 0.30, 0.018, 0.21, 32.25, desktop + 0.009, -8.01);
  part(props, dark, 0.23, 0.002, 0.091, 32.25, desktop + 0.019, -8.05);
  part(props, silver, 0.079, 0.002, 0.049, 32.25, desktop + 0.019, -7.967);
  const lid = new Group();
  lid.position.set(32.25, desktop + 0.016, -8.113);
  lid.rotation.x = -0.22;
  props.add(lid);
  part(lid, silver, 0.30, 0.19, 0.012, 0, 0.095, 0);
  part(lid, glass, 0.28, 0.17, 0.002, 0, 0.095, 0.007);

  part(props, dark, 0.073, 0.013, 0.145, 32.58, desktop + 0.0065, -7.945);
  part(props, glass, 0.065, 0.001, 0.132, 32.58, desktop + 0.013, -7.945);
  part(props, dark, 0.056, 0.021, 0.042, 32.73, desktop + 0.0105, -8.04);

  // Plug seated in the original faceplate below the TV. The lead drops to
  // the floor and comes up the desk's outside edge before reaching the strip.
  part(props, dark, 0.033, 0.034, 0.035, 31.752, 6.154, -10.431);
  cable(dark, 0.006, 34, [
    [31.752, 6.146, -10.411], [31.752, 6.082, -10.391], [31.76, 5.802, -10.399],
    [31.81, 5.763, -10.31], [32.54, 5.763, -9.19], [32.72, 5.763, -8.48],
    [32.80, 5.81, -8.391], [32.812, 6.26, -8.387], [32.812, 6.58, -8.366],
    [32.81, 6.649, -8.29], [32.78, 6.651, -8.23],
  ]);

  // The white USB lead, laptop lead, and small power adapter share the strip.
  cable(ivory, 0.0026, 16, [
    [32.501, 6.68, -8.207], [32.473, 6.655, -8.155], [32.49, 6.641, -7.943],
    [32.53, 6.641, -7.842], [32.58, 6.644, -7.8725],
  ]);
  cable(dark, 0.0031, 13, [
    [32.579, 6.674, -8.208], [32.546, 6.65, -8.172], [32.435, 6.641, -8.174],
    [32.376, 6.645, -8.131], [32.40, 6.649, -8.087],
  ]);
  cable(dark, 0.0031, 13, [
    [32.665, 6.677, -8.209], [32.696, 6.649, -8.173], [32.754, 6.641, -8.123],
    [32.73, 6.648, -8.061],
  ]);

  return strip;
}
