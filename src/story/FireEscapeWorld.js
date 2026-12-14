import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';
import {MeshoptDecoder} from 'meshoptimizer';
import {CompactCollider} from '../explore/CompactCollider.js';
import {ExploreCollision} from '../explore/ExploreCollision.js';
import {installDoors} from '../explore/HingedDoors.js';
import {installElevator} from '../explore/ElevatorSystem.js';
import {OcclusionCuller} from '../explore/OcclusionCuller.js';
import {DAYLIGHT, applySurfaceStability, daylightLights, isStableShell} from '../explore/RenderAppearance.js';

export function collisionBytes(bytes) {
  const decoded = bytes[0] === 0x1f && bytes[1] === 0x8b && bytes[2] === 8 ? gunzipSync(bytes) : bytes;
  if (!decoded.byteLength || decoded.byteLength % 36) throw new Error('학교 충돌 데이터 형식을 확인할 수 없습니다.');
  return new Float32Array(decoded.buffer, decoded.byteOffset, decoded.byteLength / 4);
}



const STAIR_PROTRUSION = 'batch:192:NORMAL,POSITION,TEXCOORD_0:3:2:1';
// The stair-side wall continues across several floors in the source mesh.
const STAIR_WALL_CUT = new THREE.Box3(
  new THREE.Vector3(30.61, 5.745, 18.175),
  new THREE.Vector3(32.265, 8.797, 18.265),
);

function hideStairWallExtension(school) {
  const name = THREE.PropertyBinding.sanitizeNodeName('batch:126:NORMAL,POSITION,TEXCOORD_0:2:3:1');
  const mesh = school.getObjectByName(name);
  if (!mesh?.isMesh) return false;
  const {min, max} = STAIR_WALL_CUT;
  mesh.material = mesh.material.clone();
  mesh.material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 stairWallPosition;\n' + shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nstairWallPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
    shader.fragmentShader = 'varying vec3 stairWallPosition;\n' + shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
      if (all(greaterThan(stairWallPosition, vec3(${min.toArray()})))
          && all(lessThan(stairWallPosition, vec3(${max.toArray()})))) discard;`,
    );
  };
  mesh.material.customProgramCacheKey = () => 'fire-stair-wall-extension';
  return true;
}

function trimStairWallCollision(triangles) {
  const {min, max} = STAIR_WALL_CUT;
  const bounds = [[0, 30.78, 1], [0, max.x, -1], [1, min.y, 1], [1, max.y, -1],
    [2, min.z, 1], [2, max.z, -1]];
  const changed = [];
  let write = 0;
  for (let i = 0; i < triangles.length; i += 9) {
    if (bounds.some(([axis, limit, sign]) =>
      [0, 3, 6].every(offset => (triangles[i + offset + axis] - limit) * sign < 0))) {
      if (write !== i) triangles.copyWithin(write, i, i + 9);
      write += 9;
      continue;
    }
    let remaining = [0, 3, 6].map(offset => Array.from(triangles.subarray(i + offset, i + offset + 3)));
    for (const [axis, limit, sign] of bounds) {
      const inside = [], outside = [];
      for (let j = 0; j < remaining.length; j++) {
        const a = remaining[j], b = remaining[(j + 1) % remaining.length];
        const da = (a[axis] - limit) * sign, db = (b[axis] - limit) * sign;
        (da >= 0 ? inside : outside).push(a);
        if ((da >= 0) === (db >= 0)) continue;
        const crossing = a.map((value, k) => THREE.MathUtils.lerp(value, b[k], da / (da - db)));
        inside.push(crossing);
        outside.push(crossing);
      }
      for (let j = 1; j + 1 < outside.length; j++) changed.push(...outside[0], ...outside[j], ...outside[j + 1]);
      remaining = inside;
    }
  }
  const result = new Float32Array(write + changed.length);
  result.set(triangles.subarray(0, write));
  result.set(changed, write);
  return result;
}

function closeElevatorWall(school, collision) {
  const min = new THREE.Vector3(38.55, 5.75, 12.34);
  const max = new THREE.Vector3(41.48, 8.65, 12.43);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(...max.clone().sub(min).toArray()),
    new THREE.MeshStandardMaterial({color: '#c4c3c0', roughness: .94}));
  panel.name = 'Fire escape elevator wall infill';
  panel.position.copy(min).lerp(max, .5);
  school.add(panel);
  collision.addBox(min, max);
  const base = new THREE.Mesh(new THREE.BoxGeometry(max.x - min.x, .075, .105),
    new THREE.MeshStandardMaterial({color: '#343336', roughness: .9}));
  base.position.set(panel.position.x, min.y + .038, panel.position.z);
  school.add(base);
}

export function removeStairProtrusionCollision(triangles) {
  let write = 0;
  for (let read = 0; read < triangles.length; read += 9) {
    let onPanel = true;
    for (let vertex = read; vertex < read + 9; vertex += 3) {
      const x = triangles[vertex], y = triangles[vertex + 1], z = triangles[vertex + 2];
      if (x < 39.26 || x > 41.49 || y < 5.84 || y > 8.81 || z < 12.18 || z > 12.22) {
        onPanel = false;
        break;
      }
    }
    if (onPanel) continue;
    if (write !== read) triangles.copyWithin(write, read, read + 9);
    write += 9;
  }
  return triangles.subarray(0, write);
}

export function addFireEscapeYardNavigation(collision) {
  // The visual forecourt is one sheet in the original model. Its upper surface
  // is missing from the upward-facing collision floor index.
  collision.addSurface(15.30, 23.63, 16.7, 27.5, 2.3956);
  for (const [minZ, maxZ] of [[16.8, 18.2], [25.45, 26.3]]) {
    collision.navigation.ramps.push({
      axis: 'x',
      min: [14.1, 1.5456, minZ],
      max: [15.48, 2.3956, maxZ],
      low: 1.5456,
      high: 2.3956,
      risingPositive: true,
    });
  }
}

export function addFireEscapeRouteBoundaries(collision) {
  // Collision only: leave the junctions, descending stairs, and playing field open.
  const boundaries = [
    [[38.45, 5.60, -11.35], [42.10, 8.65, -11.20]], // corridor toward the fire
    [[37.12, 5.62, 21.86], [37.27, 8.65, 25.27]],  // stairs to the upper floor
    [[32.15, 5.60, 28.10], [36.82, 8.65, 28.25]],  // corridor past the stairwell
    [[26.05, 2.55, 18.35], [37.58, 5.40, 18.50]], // vending-machine wing
    [[32.15, 2.55, 25.90], [36.82, 5.40, 26.05]], // ground-floor hall past the stairs
    [[-26.70, 1, -10.5], [-26.55, 4.2, 56.8]],    // road behind the field
  ];
  for (const [min, max] of boundaries) {
    collision.addBox(new THREE.Vector3(...min), new THREE.Vector3(...max));
  }
}

export async function loadFireEscapeWorld(canvas, status) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = DAYLIGHT.exposure;
  renderer.localClippingEnabled = true;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#c8d9df');
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, .04).texture;
  scene.environmentIntensity = DAYLIGHT.environment;
  room.dispose();
  pmrem.dispose();
  scene.add(...daylightLights());

  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(70, 1, DAYLIGHT.near, DAYLIGHT.far);
  scene.add(rig);
  rig.add(camera);
  const resize = () => {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    // Preserve the CSS layout while limiting how many pixels the GPU must shade.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5, Math.sqrt(1600 * 900 / (width * height))));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  const modelURL = new URL('./models/explore/', document.baseURI);
  async function fetchAsset(name) {
    const result = await fetch(new URL(name, modelURL));
    if (!result.ok) throw new Error(name + ' 파일을 불러오지 못했습니다.');
    return result;
  }
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [{scene: school}, navigation, doorManifest, bytes] = await Promise.all([
    loader.loadAsync(new URL('render.glb', modelURL).href, event => {
      if (event.lengthComputable) status('학교 모델을 불러오는 중 · ' + Math.round(100 * event.loaded / event.total) + '%');
    }),
    fetchAsset('navigation.json').then(result => result.json()),
    fetchAsset('doors.json').then(result => result.json()),
    fetchAsset('collision.bin.gz').then(result => result.arrayBuffer()),
  ]);
  status('학교의 문과 충돌을 연결하는 중…');
  await new Promise(requestAnimationFrame);


  const protrusion = school.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(STAIR_PROTRUSION));
  protrusion?.removeFromParent();
  applySurfaceStability(school);
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  const textures = new Set();
  const originalNodes = new Map();
  school.traverse(object => {
    if (object.userData.originalNodeIndex !== undefined) originalNodes.set(object.userData.originalNodeIndex, object);
    if (!object.isMesh) return;
    for (const material of [object.material].flat()) {
      for (const value of Object.values(material)) {
        if (value?.isTexture && !textures.has(value)) {
          textures.add(value);
          value.anisotropy = anisotropy;
        }
      }
    }
  });
  scene.add(school);
  school.updateMatrixWorld(true);
  const collision = new ExploreCollision(navigation);
  addFireEscapeYardNavigation(collision);
  addFireEscapeRouteBoundaries(collision);


  let triangles = collisionBytes(new Uint8Array(bytes));
  if (protrusion) triangles = removeStairProtrusionCollision(triangles);
  if (hideStairWallExtension(school)) triangles = trimStairWallCollision(triangles);
  closeElevatorWall(school, collision);
  collision.staticCollider = new CompactCollider(triangles);
  collision.meshes.push(collision.staticCollider);
  const elevator = await installElevator({
    root: school, scene, collision, rig, notify: () => {},
    assetURL: new URL('elevator.json', modelURL).href,
  });
  const doors = installDoors(school, doorManifest, originalNodes, collision, () => {});
  const classroomDoor = doors.doors.find(door => door.config.id === 'door-19');
  if (!classroomDoor) throw new Error('화재 대피 교실의 출입문을 찾을 수 없습니다.');
  const spawn = new THREE.Vector3(36, 5.7496, -6);
  const floor = collision.floorAt(spawn.x, spawn.z, spawn.y);
  if (floor === null || collision.blocked(spawn.x, floor, spawn.z)) throw new Error('교실 시작 위치를 확인할 수 없습니다.');
  spawn.y = floor;
  rig.position.copy(spawn);

  const occluders = [];
  school.traverse(object => {
    if (object.isMesh && !doors.movingMeshes.has(object)) occluders.push(object);
  });
  const bounds = occluders.map(object => ({o: object, box: new THREE.Box3().setFromObject(object, true)}));
  const culler = new OcclusionCuller(renderer, bounds.filter(({o}) => !isStableShell(o)));
  const interactionWorld = {
    root: school, doors: [classroomDoor], targets: [classroomDoor.leaves[0].pivot, classroomDoor.leaves[1].pivot],
    ignoreOccluderHit: elevator.ignoreHit, occluders,
  };
  let timeToCull = 0;
  const eyePosition = new THREE.Vector3();
  function render(dt) {
    camera.updateMatrixWorld(true);
    if ((timeToCull -= dt) <= 0) {
      timeToCull = .3;
      camera.getWorldPosition(eyePosition);
      for (const {o: object, box} of bounds) {
        object.userData.distanceVisible = ![object.material].flat().every(material => material.opacity === 0) &&
          box.distanceToPoint(eyePosition) < (object.userData.distanceVisible === false ? 100 : 110);
        object.visible = object.userData.distanceVisible && (object.userData.occlusionCell?.visible ?? true);
      }
    }
    culler.update(camera, doors.doors.some(door => Math.abs(door.progress - Number(door.open)) > .001));
    renderer.info.reset();
    renderer.render(scene, camera);
    culler.render(camera);
  }

  return {renderer, scene, camera, rig, collision, spawn, doors, classroomDoor, interactionWorld, elevator, render};
}
