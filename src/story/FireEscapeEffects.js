import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export function smokeDensity(elapsed) {
  return .52 + .55 * THREE.MathUtils.smoothstep(elapsed, 0, 17)
    + .48 * THREE.MathUtils.smoothstep(elapsed, 6, 62);
}

function circularLine(radius, color) {
  const points = Array.from({length: 48}, (_, index) => {
    const angle = index * Math.PI / 24;
    return new THREE.Vector3(radius * Math.cos(angle), radius * Math.sin(angle), 0);
  });
  return new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({color, transparent: true, depthWrite: false}),
  );
}

function boxPiece(parent, size, position, color) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(...size),
    new THREE.MeshStandardMaterial({color, roughness: .92}),
  );
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function smokeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 24; i++) {
    const angle = i * 2.39996;
    const distance = 8 + (i * 19 % 62);
    const x = 128 + Math.cos(angle) * distance;
    const y = 128 + Math.sin(angle) * distance;
    const radius = 38 + (i * 7 % 21);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(255,255,255,.28)');
    gradient.addColorStop(.5, 'rgba(255,255,255,.12)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return new THREE.CanvasTexture(canvas);
}

function flameMaterial(seed) {
  return new THREE.ShaderMaterial({
    uniforms: {time: {value: 0}, seed: {value: seed}, reveal: {value: 0}},
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 flameUV;
      void main() {
        flameUV = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 flameUV;
      uniform float time;
      uniform float seed;
      uniform float reveal;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 w = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);
      }
      void main() {
        float y = flameUV.y;
        vec2 stream = vec2(flameUV.x * 3.9 + seed, y * 5.7 - time * 4.2);
        float turbulence = noise(stream) * 0.58 + noise(stream * 2.15) * 0.29
          + noise(stream * 4.38) * 0.13;
        float twist = (noise(vec2(y * 4.7 - time * 3.1, seed + 7.0)) - 0.5) * 0.39 * y;
        float x = abs(flameUV.x - 0.5 + twist);
        float width = mix(0.42, 0.035, y) * (0.61 + turbulence * 0.66);
        float tip = y + (turbulence - 0.44) * 0.33;
        float body = 1.0 - smoothstep(width * 0.55, width + 0.027, x);
        float breakup = smoothstep(y * 0.43 - 0.09, y * 0.45 + 0.17, turbulence);
        float opacity = body * breakup * (1.0 - smoothstep(0.68, 0.98, tip))
          * smoothstep(0.015, 0.11, y);
        float heat = clamp((1.0 - y) * 0.54 + turbulence * 0.55 - x * 0.75, 0.0, 1.0);
        vec3 color = mix(vec3(0.85, 0.13, 0.022), vec3(1.0, 0.53, 0.06), smoothstep(0.25, 0.64, heat));
        color = mix(color, vec3(1.0, 0.91, 0.64), smoothstep(0.58, 0.90, heat) * body);
        gl_FragColor = vec4(color, opacity * reveal * 0.96);
      }
    `,
  });
}

const CORRIDOR_SMOKE = [38.77, 40.98, 6.67, 8.57, -20, -1.55];
const NORTH_CORRIDOR_SMOKE = [36.8, 41.6, 6.55, 8.59, -1.55, 21.7];

const LOBBY_SMOKE = [26.1, 39.1, 3.37, 5.45, 18.55, 25.2];
const SIDE_ROOM_SMOKE = [27.3, 37.55, 3.04, 5.45, 13.7, 18.55];
const STAIR_SMOKE = [36.8, 41.6, 3.45, 7.15, 18.2, 25.55];
const CLASSROOM_SMOKE = [31.8, 38.60, 6.86, 8.60, -10.45, -1.64];

function inSmokeBounds({x, y, z}, [minX, maxX, minY, , minZ, maxZ]) {
  return x >= minX && x <= maxX && z >= minZ && z <= maxZ && y < minY && y + 1.7 >= minY;
}

const bounds = (x0, x1, y0, y1, z0, z1) => [
  new THREE.Plane(new THREE.Vector3(1, 0, 0), -x0),
  new THREE.Plane(new THREE.Vector3(-1, 0, 0), x1),
  new THREE.Plane(new THREE.Vector3(0, 1, 0), -y0),
  new THREE.Plane(new THREE.Vector3(0, -1, 0), y1),
  new THREE.Plane(new THREE.Vector3(0, 0, 1), -z0),
  new THREE.Plane(new THREE.Vector3(0, 0, -1), z1),
];

export class FireEscapeEffects {
  constructor(scene, door, school) {
    this.root = new THREE.Group();
    scene.add(this.root);
    this.door = door;
    const {max} = door.config;

    this.belongings = new THREE.Group();
    // The rendered wood top is above the simplified collision surface.
    const desktopHeight = 6.637;
    this.belongings.position.set(35.25, desktopHeight + .007, -8.13);
    const book = new THREE.Group();
    book.position.set(-.305, 0, .015);
    book.rotation.y = -.16;
    book.scale.set(1.38, 1.2, 1.24);
    boxPiece(book, [.22, .034, .18], [0, .017, 0], 0xe6ddbd);
    for (const y of [.004, .034]) boxPiece(book, [.232, .008, .19], [0, y, 0], 0x507eb4);
    boxPiece(book, [.10, .002, .044], [0, .039, -.025], 0xaed6ed);
    const bag = new THREE.Group();
    const bagScale = 1.52;
    bag.position.set(.055, .115 * bagScale, -.02);
    bag.rotation.set(Math.PI / 2, -.14, 0, 'YXZ');
    bag.scale.setScalar(bagScale);
    const shell = new THREE.Mesh(
      new RoundedBoxGeometry(.242, .122, .23, 3, .046),
      new THREE.MeshStandardMaterial({color: 0x8c5277, roughness: .93}),
    );
    shell.position.y = .061;
    bag.add(shell);
    boxPiece(bag, [.15, .023, .092], [0, .102, .057], 0xb6719b);
    boxPiece(bag, [.125, .009, .012], [0, .117, .06], 0x4b324e);
    boxPiece(bag, [.026, .013, .028], [.049, .12, .059], 0xe4d5c8);
    boxPiece(bag, [.082, .026, .027], [0, .052, -.109], 0x4b324e);

    this.belongingObjects = [book, bag];
    this.belongingTargets = this.belongingObjects.flatMap(object => [...object.children]);
    this.belongings.add(...this.belongingObjects);

    // The existing indicator is on the teaching wall, facing into the classroom (+Z).
    this.alarm = new THREE.Group();
    this.alarm.position.set(38.0234, 8.1238, -10.35);
    const indicator = school.getObjectByName('node21755');
    if (indicator?.isMesh) {
      this.alarmMaterial = indicator.material.clone();
      indicator.material = this.alarmMaterial;
    }
    this.rings = [circularLine(.07, 0xff5752), circularLine(.07, 0xff8c76)];
    this.alarm.add(...this.rings);

    this.texture = smokeTexture();
    this.geometry = new THREE.PlaneGeometry(1, 1);
    // The neighboring classroom occupies the west side of the wall (x < 38.62).
    // Its existing door frame spans z=-14.75 to -13.40 in the school model.
    this.fireOrigin = new THREE.Vector3(37.39, 6.50, -12.92);
    this.sourceDoorZ = -14.08;
    this.sourceRoom = this.addSmoke(12, bounds(35.5, 38.63, 6.58, 8.6, -14.96, -10.7), 0x545257);
    this.sourceDoor = this.addSmoke(7, bounds(38.46, 39.42, 6.78, 8.13, -14.73, -13.4), 0x57555b);
    this.corridor = this.addSmoke(28, bounds(...CORRIDOR_SMOKE), 0x66646a);
    this.northCorridor = this.addSmoke(42, bounds(...NORTH_CORRIDOR_SMOKE), 0x77757b);

    this.lobbySmoke = this.addSmoke(23, bounds(...LOBBY_SMOKE), 0xa8a5a7);
    this.sideRoomSmoke = this.addSmoke(34, bounds(...SIDE_ROOM_SMOKE), 0x57545b);
    this.stairSmoke = this.addSmoke(17, bounds(...STAIR_SMOKE), 0xb7b3b6);
    this.room = this.addSmoke(30, bounds(...CLASSROOM_SMOKE), 0xaaa7aa);
    const openingZ = door.openingCenter.z;
    this.seam = this.addSmoke(4, bounds(38.45, 39.1, max[1] - .15, max[1] + .09, openingZ - .28, openingZ + .28), 0x888487);
    this.fireLight = new THREE.PointLight(0xffa44c, 0, 2.55, 2);
    this.fireLight.position.copy(this.fireOrigin).add(new THREE.Vector3(0, .55, 0));
    this.root.add(this.fireLight);
    this.flames = Array.from({length: 7}, (_, index) => {
      const flame = new THREE.Mesh(this.geometry, flameMaterial(index * 2.3));
      this.root.add(flame);
      return flame;
    });
    this.root.add(this.belongings, this.alarm);
    this.reset();
  }

  addSmoke(count, clippingPlanes, color) {
    return Array.from({length: count}, (_, index) => {
      const material = new THREE.MeshBasicMaterial({
        map: this.texture, color, transparent: true, depthWrite: false,
        opacity: 0, clippingPlanes, toneMapped: false,
      });
      // Fade smoke before it reaches each room boundary.
      material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace("#include <clipping_planes_fragment>", `
          for (int i = 0; i < UNION_CLIPPING_PLANES; i++) {
            vec4 plane = clippingPlanes[i];
            float inside = plane.w - dot(vClipPosition, plane.xyz);
            diffuseColor.a *= smoothstep(0.0, 0.42, inside);
          }
        `);
      };
      const sheet = new THREE.Mesh(this.geometry, material);
      sheet.userData.seed = (index * .6180339) % 1;
      this.root.add(sheet);
      return sheet;
    });
  }

  setAlarmGlow(intensity) {
    if (!this.alarmMaterial) return;
    this.alarmMaterial.emissive.setHex(0xff3c39);
    this.alarmMaterial.emissiveIntensity = intensity;
  }

  reset() {
    this.indoorTime = 0;
    this.lowerSmokeFill = 0;
    this.northwardSmoke = NORTH_CORRIDOR_SMOKE[4];
    for (const flame of this.flames) flame.visible = false;
    this.fireLight.intensity = 0;
    this.rings.forEach(ring => { ring.visible = false; });
    for (const cloud of [...this.sourceRoom, ...this.sourceDoor, ...this.corridor, ...this.northCorridor, ...this.lobbySmoke, ...this.sideRoomSmoke, ...this.stairSmoke, ...this.room, ...this.seam]) cloud.visible = false;
    this.alarm.visible = false;
    this.setAlarmGlow(0);
  }

  update(story, camera, dt) {
    const time = story.elapsed;
    const alarmTime = story.smokeSeconds;
    const ringing = story.alarm && alarmTime < 9;
    this.alarm.visible = ringing;
    this.setAlarmGlow(ringing ? .24 + .58 * (.5 + .5 * Math.sin(alarmTime * 4.5)) : 0);
    this.rings.forEach((ring, index) => {
      ring.visible = ringing;
      const wave = (alarmTime / 1.8 + index * .5) % 1;
      ring.scale.setScalar(1 + wave * 2.7);
      ring.material.opacity = (1 - wave) * .62;
    });

    const strength = smokeDensity(time);
    this.sourceRoom.forEach((cloud, index) => {
      const seed = cloud.userData.seed;
      const drift = (seed + time * .078) % 1;
      this.cloud(cloud, camera, 37.18 + drift * 1.08, 6.95 + seed * 1.44,
        this.fireOrigin.z - (index % 4) * .54, 1.45 + seed * 1.65, .78 + seed * .82,
        Math.min(.93, strength) * Math.sin(Math.PI * drift) * .9, time);
    });
    this.sourceDoor.forEach(cloud => {
      const seed = cloud.userData.seed;
      const drift = (seed + time * .115) % 1;
      this.cloud(cloud, camera, 38.52 + drift * .76, 7.35 + seed * .45,
        this.sourceDoorZ + (seed - .5) * .53, 1.32, .63 + seed * .42,
        Math.min(.94, strength) * Math.sin(Math.PI * drift), time);
    });
    this.corridor.forEach((cloud, index) => {
      const seed = cloud.userData.seed;
      const nearWindow = index < 8;
      const cycle = (seed + time * (.025 + (index % 4) * .003)) % 1;
      const reach = THREE.MathUtils.lerp(4.5, 11, THREE.MathUtils.smoothstep(time, 0, 50));
      const z = nearWindow ? -9.65 + cycle * 2.4 : this.sourceDoorZ + cycle * reach;
      const density = THREE.MathUtils.lerp(1, .30, cycle);
      this.cloud(cloud, camera, 39.07 + (index % 6) * .28, 7.05 + seed * 1.3, z,
        1.48 + seed * 2.35, .75 + seed * .84,
        Math.min(.96, strength * density * Math.sin(Math.PI * cycle) * (nearWindow ? .72 : 1)), time);
    });

    const startZ = NORTH_CORRIDOR_SMOKE[4];
    const endZ = NORTH_CORRIDOR_SMOKE[5];
    this.northwardSmoke = Math.min(endZ, startZ + Math.max(0, alarmTime - 3) * 1.05);
    this.northCorridor.forEach((cloud, index) => {
      const seed = cloud.userData.seed;
      const z = startZ + (endZ - startZ) * index / (this.northCorridor.length - 1);
      const age = alarmTime - 3 - (z - startZ) / 1.05;
      const fill = THREE.MathUtils.smoothstep(age, 0, 14);
      const drift = Math.sin(time * .21 + seed * 12);
      const x = (z < 13 ? 39.60 : 38.85) + drift * (z < 13 ? .55 : 1.1);
      const y = 8.13 - .40 * fill + drift * .12;
      this.cloud(cloud, camera, x, y, z, 2.4 + seed * 1.5, .85 + fill * .35,
        fill * (.38 + seed * .38), time);
    });


    this.lowerSmokeFill = THREE.MathUtils.smoothstep(alarmTime, 12, 30);
    const lowerFill = this.lowerSmokeFill;
    this.lobbySmoke.forEach((cloud, i) => {
      const seed = cloud.userData.seed;
      const drift = Math.sin(time * .27 + seed * 12);
      this.cloud(cloud, camera, 26.8 + (i % 8) * 1.69, 4.73 + drift * .23,
        19.3 + Math.floor(i / 8) * 2.28 + drift * .42, 2.5, 1.12, lowerFill * (.13 + seed * .16), time);
    });
    this.sideRoomSmoke.forEach((cloud, i) => {
      const seed = cloud.userData.seed;
      const drift = Math.sin(time * .25 + i);
      this.cloud(cloud, camera, 27.75 + (i % 6) * 1.58 + drift * .42,
        3.40 + (Math.floor(i / 6) % 3) * .77 + drift * .18,
        14.2 + (i % 5) * 1.07, 2.75 + seed * 1.1, 1.44, lowerFill * (.35 + .38 * seed), time);
    });
    this.stairSmoke.forEach((cloud, i) => {
      const seed = cloud.userData.seed;
      const drift = Math.sin(time * .22 + seed * 11);
      const x = 37.05 + (i % 6) * .65;
      const nearFlight = i < 9;
      const y = nearFlight ? 6.65 - (x - 37.05) * .52 : 3.88 + (x - 37.05) * .56;
      this.cloud(cloud, camera, x, y + .12 * drift, (nearFlight ? 19.1 : 22.3) + seed * 1.7,
        1.85, .98, lowerFill * (.16 + .13 * seed), time);
    });

    const doorOpening = this.door.progress;
    const inlet = story.alarm ? THREE.MathUtils.lerp(.72, 1, doorOpening) : 0;
    this.indoorTime += dt * inlet * .85;
    const fireReveal = story.alarm ? THREE.MathUtils.smoothstep(doorOpening, .28, .85) : 0;
    const flicker = 1.4 + Math.sin(time * 7.7) * .25 + Math.sin(time * 12.3 + 1.5) * .14;
    this.fireLight.intensity = fireReveal * flicker;
    this.flames.forEach((flame, index) => {
      flame.visible = fireReveal > 0;
      if (!flame.visible) return;
      const height = .75 + ((index * 3) % 7) * .132 + .12 * Math.sin(time * 4.4 + index * 2.5);
      flame.position.copy(this.fireOrigin);
      flame.position.x += (index % 3 - 1) * .135;
      flame.position.y += height * .53;
      flame.position.z += (index - 3) * .145;
      flame.scale.set(.34 + (index % 3) * .09, height, 1);
      flame.quaternion.copy(camera.quaternion);
      flame.material.uniforms.time.value = time;
      flame.material.uniforms.reveal.value = fireReveal;
    });
    this.seam.forEach(cloud => {
      const seed = cloud.userData.seed;
      this.cloud(cloud, camera, 38.79, this.door.config.max[1] - .04,
        this.door.openingCenter.z + seed * .26 - .13, .64, .23,
        inlet * Math.min(this.indoorTime * .19, .58), time);
    });
    const roomAge = this.indoorTime;
    this.room.forEach((cloud, index) => {
      const seed = cloud.userData.seed;
      const lower = index >= 15;
      const column = index % 5;
      const row = Math.floor((index % 15) / 5);
      const centerX = 38.13 - column * 1.24;
      const centerZ = -9.15 + row * 2.75;
      const distance = Math.hypot(38.6 - centerX, (this.door.openingCenter.z - centerZ) * .72);
      const arrival = Math.max(0, distance - .9) * 1.2 + (lower ? 3 : 0);
      const fill = THREE.MathUtils.smoothstep(roomAge, arrival, arrival + (lower ? 15 : 9));
      const opacity = fill * (lower ? .52 : .68) * (.85 + seed * .15);
      const x = centerX + Math.sin(time * .21 + seed * 9) * .33;
      const y = (lower ? 7.30 : 8.04) + Math.sin(time * .2 + seed * 15) * .12;
      const z = centerZ + Math.cos(time * .18 + seed * 12) * .47;
      this.cloud(cloud, camera, x, y, z, 3.1 + seed * 1.2, lower ? 1.23 : 1.12, opacity, time);
    });
  }

  passedSmokeCorridor({x, y, z}) {
    const [minX, maxX, minY, , , farEnd] = CORRIDOR_SMOKE;
    return x >= minX && x <= maxX && z > farEnd && y < minY && y + 1.7 >= minY;
  }

  isInCorridor(position) {
    return inSmokeBounds(position, CORRIDOR_SMOKE) || inSmokeBounds(position, NORTH_CORRIDOR_SMOKE);
  }

  smokeAt(position) {

    if (this.lowerSmokeFill >= .10) {
      const {x, y, z} = position;
      const lowerStairs = y >= 2.5 && y < 5.90 &&
        x >= STAIR_SMOKE[0] && x <= STAIR_SMOKE[1] && z >= STAIR_SMOKE[4] && z <= STAIR_SMOKE[5];
      if (lowerStairs || inSmokeBounds(position, LOBBY_SMOKE)) return 'light';
      if (inSmokeBounds(position, SIDE_ROOM_SMOKE)) return this.lowerSmokeFill >= .45 ? 'dense' : 'light';
    }
    let clouds;
    if (inSmokeBounds(position, CORRIDOR_SMOKE)) clouds = this.corridor;
    else if (position.z < this.northwardSmoke && inSmokeBounds(position, NORTH_CORRIDOR_SMOKE)) clouds = this.northCorridor;
    else if (this.indoorTime >= 3 && inSmokeBounds(position, CLASSROOM_SMOKE)) clouds = this.room;
    else return null;

    // Use the local rendered plume, independent of the player's current eye height.
    const dense = clouds.some(cloud => {
      if (!cloud.visible) return false;
      const distance = Math.hypot(position.x - cloud.position.x, position.z - cloud.position.z);
      const reach = cloud.scale.x * .5;
      return cloud.material.opacity * Math.max(0, 1 - distance / reach) >= .34;
    });
    return dense ? 'dense' : 'light';
  }

  cloud(mesh, camera, x, y, z, width, height, opacity, time) {
    mesh.visible = opacity > .003;
    if (!mesh.visible) return;
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, 1);
    mesh.quaternion.copy(camera.quaternion);
    mesh.rotateZ(.16 * Math.sin(time * .43 + mesh.userData.seed * 12));
    mesh.material.opacity = opacity;
  }
}
