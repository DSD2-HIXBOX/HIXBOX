
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export function createFireTruck(scene, onAppear) {
  const truck = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({color: 0xc7252d, roughness: .38});
  const white = new THREE.MeshStandardMaterial({color: 0xffeee1});
  const dark = new THREE.MeshStandardMaterial({color: 0x292d33});
  const silver = new THREE.MeshStandardMaterial({color: 0x9da7ae, metalness: .65, roughness: .42});
  const glass = new THREE.MeshStandardMaterial({color: 0x446675, roughness: .27, metalness: .35});
  const beacon = new THREE.MeshStandardMaterial({color: 0xff3640, emissive: 0xff0519});
  function box(w, h, l, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), material);
    mesh.position.set(x, y, z);
    truck.add(mesh);
    return mesh;
  }
  box(1.46, .26, 3.7, 0, .39, 0, dark);
  box(1.48, 1.12, 2.1, 0, 1.01, .60, red);

  const cab = new THREE.Mesh(new RoundedBoxGeometry(1.43, 1.10, 1.37, 3, .095), red);
  cab.position.set(0, .97, -1.14);
  truck.add(cab);
  box(1.24, .38, .028, 0, 1.17, -1.73, glass);
  box(1.48, .12, 3.22, 0, .81, .17, white);
  box(1.52, .12, .13, 0, .48, -1.82, white);

  box(.98, .10, .24, 0, 1.46, -1.08, beacon);
  for (const x of [-.29, .29]) box(.06, .065, 1.75, x, 1.64, .55, silver);
  for (let z = -.26; z <= 1.4; z += .28) box(.56, .055, .044, 0, 1.64, z, silver);
  for (const z of [.16, .36, .56, .76, .96, 1.16]) box(1.50, .025, .035, 0, .60, z, silver);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 110;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff5e9';
  ctx.fillRect(0, 0, 256, 110);
  ctx.fillStyle = '#bf202d';
  ctx.font = 'italic bold 91px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('119', 128, 60);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.MeshBasicMaterial({map: texture, side: THREE.DoubleSide});
  const wheel = new THREE.CylinderGeometry(.34, .34, .22, 20);
  for (const side of [-1, 1]) {
    box(.029, .53, 1.55, side * .746, 1.22, .64, white);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.65, .46), sign);
    plate.position.set(side * .766, 1.22, .64);
    plate.rotation.y = side * Math.PI / 2;
    truck.add(plate);

    box(.026, .34, .55, side * .722, 1.24, -1.40, glass);
    box(.028, .32, .41, side * .722, 1.24, -.88, glass);
    box(.029, .10, .96, side * .728, .84, -1.15, white);
    box(.04, .105, .19, side * .767, 1.10, -1.67, dark);
    box(.22, .11, .028, side * .51, .63, -1.74, white);
    for (const z of [-1.07, 1.08]) {
      const tire = new THREE.Mesh(wheel, dark);
      tire.position.set(side * .70, .27, z);
      tire.scale.set(.79, 1, .73);
      tire.rotation.z = Math.PI / 2;
      truck.add(tire);
    }
  }
  truck.scale.set(1, 3.15, 3.65);
  scene.add(truck);
  let elapsed;
  let arrived;
  return {
    reset() { elapsed = undefined; arrived = false; truck.visible = false; },
    summon() { elapsed = 0; },
    update(dt) {
      if (elapsed === undefined) return;
      elapsed += dt;
      if (elapsed < 3) return;
      const appearing = !truck.visible;
      truck.visible = true;
      const drive = THREE.MathUtils.smoothstep(elapsed, 3, 5.7);

      // Outside the west fence, with clearance for the full truck along the road.
      truck.position.set(-30, 1.65, THREE.MathUtils.lerp(24.3, 22.65, drive));

      if (appearing) onAppear?.(truck.position);
      beacon.emissiveIntensity = Math.sin(elapsed * 16) > 0 ? 2.4 : .3;
      if (elapsed >= 6.5 && !arrived) {
        arrived = true;
        return true;
      }
      return false;
    },
  };
}
