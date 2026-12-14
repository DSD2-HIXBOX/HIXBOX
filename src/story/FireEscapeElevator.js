
import * as THREE from 'three';
import {ELEVATOR} from '../explore/ElevatorSystem.js';

export function finishFireElevator(landing, accent) {
  const {x0, x1, z} = ELEVATOR;
  const middle = (x0 + x1) / 2;
  const frame = new THREE.MeshStandardMaterial({color: '#989da3', metalness: .65, roughness: .3});
  const trim = new THREE.MeshStandardMaterial({color: '#303941', metalness: .5, roughness: .38});
  const section = new THREE.Group();
  landing.doorMeshes[0].parent.add(section);
  function box(w, h, depth, x, y, material, zOffset = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), material);
    mesh.position.set(x, y, z + zOffset);
    section.add(mesh);
  }

  for (const x of [x0 - .035, x1 + .035]) box(.075, 2.38, .16, x, 1.19, frame);
  box(x1 - x0 + .15, .26, .17, middle, 2.24, frame);
  box(x1 - x0 + .14, .035, .18, middle, .016, trim);
  box(.014, 2.09, .013, middle, 1.058, trim);
  for (const direction of [-1, 1]) {
    box(.29, .105, .013, middle, 2.25, trim, direction * .092);
    const display = document.createElement('canvas');
    display.width = 128;
    display.height = 48;
    const ctx = display.getContext('2d');
    ctx.fillStyle = '#182229';
    ctx.fillRect(0, 0, 128, 48);
    ctx.fillStyle = '#ffd89a';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('2', 64, 25);
    const texture = new THREE.CanvasTexture(display);
    texture.colorSpace = THREE.SRGBColorSpace;
    const indicator = new THREE.Mesh(new THREE.PlaneGeometry(.25, .09),
      new THREE.MeshBasicMaterial({map: texture, toneMapped: false}));
    indicator.position.set(middle, 2.25, z + direction * .101);
    indicator.rotation.y = direction === -1 ? Math.PI : 0;
    section.add(indicator);
  }
  for (const door of landing.doorMeshes) {
    door.material.map = null;
    door.material.color.set('#a9afb6');
    door.material.metalness = .76;
    door.material.roughness = .35;
    door.material.emissive.set(accent);
    door.material.emissiveIntensity = 0;
  }
}
