import { classroomSashes } from '../explore/ClassroomWindow.js';
import {
  Box3, BufferAttribute, BufferGeometry, Color, LineBasicMaterial, LineSegments, ShaderMaterial,
  Sphere, Vector3,
} from 'three';

// Open-air strips measured from the school model's exterior window lines.
// Setbacks leave room for wind drift without crossing the building envelope.
const groundHeight = 1.5;
const rooftopHeight = 14.92;
const exteriorVolumes = [
  { x: [10, 28.5], z: [-18, 16], count: 850 }, // Classroom courtyard
  { x: [7, 23.5], z: [17, 50], count: 630 }, // West of the south wing
  { x: [45.5, 70], z: [-44, 50], count: 1560 }, // East of both wings
  { x: [15, 64], z: [-66, -46], count: 700 }, // North of the school
  { x: [24, 65], z: [51, 70], count: 560 }, // South of the school
  { x: [31.1, 41.3], z: [-14, 18], count: 150, base: rooftopHeight },
  { x: [36.65, 41.3], z: [18, 25.4], count: 95, base: rooftopHeight },
  { x: [26.65, 41.3], z: [25.5, 46], count: 125, base: rooftopHeight },
];
const fallHeight = 23;
const drift = 1;
const windowDropCount = 56;

const stormSky = new Color('#536476');
const lightningSky = new Color('#9daec2');
const flashDuration = 0.36;
const boltSegments = 8;

function installLightning(scene, sun, ambient) {
  const sky = scene.background;
  const stormSun = sun.intensity;
  const stormAmbient = ambient.intensity;
  const vertices = new Float32Array(boltSegments * 6);
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(vertices, 3);
  geometry.setAttribute('position', position);
  const material = new LineBasicMaterial({
    color: '#e3efff',
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const bolt = new LineSegments(geometry, material);
  bolt.name = 'FloodLightning';
  bolt.renderOrder = -2;
  bolt.visible = false;
  scene.add(bolt);

  let untilStrike = 4 + Math.random() * 4;
  let flashAge = flashDuration;

  function startStrike() {
    // Place the strike over open ground beyond either side of the school.
    const originX = Math.random() < 0.5 ? 8 : 69;
    const originZ = -16 + Math.random() * 32;
    let x = originX, y = 36, z = originZ;
    for (let i = 0; i < boltSegments; i++) {
      const nextX = originX + (Math.random() - 0.5) * 7;
      const nextY = 36 - 4 * (i + 1);
      const nextZ = originZ + (Math.random() - 0.5) * 5;
      vertices.set([x, y, z, nextX, nextY, nextZ], i * 6);
      x = nextX;
      y = nextY;
      z = nextZ;
    }
    position.needsUpdate = true;
    geometry.computeBoundingSphere();
    bolt.visible = true;
  }

  const update = (dt) => {
    untilStrike -= dt;
    if (untilStrike <= 0) {
      untilStrike = 8 + Math.random() * 10;
      flashAge = 0;
      startStrike();
    } else if (flashAge >= flashDuration) {
      return;
    } else {
      flashAge = Math.min(flashAge + dt, flashDuration);
    }

    const strength = (1 - flashAge / flashDuration) ** 2;
    sky.copy(stormSky).lerp(lightningSky, strength);
    sun.intensity = stormSun + 1.8 * strength;
    ambient.intensity = stormAmbient + 0.65 * strength;
    material.opacity = strength;
    bolt.visible = strength > 0.08;
  };
  // Opening strike; later strikes keep their random interval.
  update.strikeNow = () => { untilStrike = 0; };
  return update;
}

export function installFloodRain(scene, sun, ambient) {
  scene.background = stormSky.clone();
  sun.color.set('#c9d7e8');
  sun.intensity *= 0.36;

  const count = exteriorVolumes.reduce((total, volume) => total + volume.count, classroomSashes.length * windowDropCount);
  const positions = new Float32Array(count * 6);
  const drops = new Float32Array(count * 8);
  const sources = new Uint8Array(count * 2);
  let offset = 0;

  for (const volume of exteriorVolumes) {
    for (let i = 0; i < volume.count; i++) {
      const x = volume.x[0] + Math.random() * (volume.x[1] - volume.x[0]);
      const z = volume.z[0] + Math.random() * (volume.z[1] - volume.z[0]);
      const phase = Math.random() * fallHeight;
      const speed = 9 + Math.random() * 5;
      const length = 0.28 + Math.random() * 0.38;
      positions.set([x, phase, z, x, phase, z], offset);
      const base = volume.base ?? groundHeight;
      drops.set([speed, length, 0, base, speed, length, 1, base], offset / 3 * 4);
      offset += 6;
    }
  }

  // Use the same vertex buffers and draw call for short wind-driven streaks.
  // A negative base encodes the height where each streak crosses the sash.
  for (const [source, { bounds: { min, max } }] of classroomSashes.entries()) {
    for (let i = 0; i < windowDropCount; i++) {
      const z = min.z + 0.1 + Math.random() * (max.z - min.z - 0.2);
      const crossingHeight = min.y + 0.24 + Math.random() * (max.y - min.y - 0.39);
      const phase = Math.random();
      const speed = 2.4 + Math.random() * 1.6;
      const fartherDesk = i % 2 === 0;
      const length = fartherDesk ? 0.26 + Math.random() * 0.17 : 0.14 + Math.random() * 0.10;
      // Alternate desks and distribute the landing points across each desktop.
      const landingX = (fartherDesk ? 32.02 : 31.17) + Math.random() * 0.76;
      positions.set([landingX, phase, z, landingX, phase, z], offset);
      sources.fill(source, offset / 3, offset / 3 + 2);
      drops.set([speed, length, 0, -crossingHeight, speed, length, 1, -crossingHeight], offset / 3 * 4);
      offset += 6;
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('sourceIndex', new BufferAttribute(sources, 1));
  geometry.setAttribute('drop', new BufferAttribute(drops, 4));
  // Bound the entire shader animation, including both ends of each streak.
  geometry.boundingSphere = new Box3(
    new Vector3(7 - drift, groundHeight, -66),
    new Vector3(70 + drift, rooftopHeight + fallHeight + 0.66, 70),
  ).getBoundingSphere(new Sphere());

  const centers = classroomSashes.map(({ bounds }) => bounds.getCenter(new Vector3()));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      elapsed: { value: 0 },
      centers: { value: centers },
      windowOpen: { value: new Float32Array(centers.length) },
      tint: { value: new Color('#c0d2e6') },
    },
    vertexShader: `
      attribute vec4 drop;
      uniform float elapsed;
      attribute float sourceIndex;
      uniform vec3 centers[${centers.length}];
      uniform float windowOpen[${centers.length}];
      varying float opacity;
      varying float indoor;
      varying vec3 rainPosition;
      void main() {
        rainPosition = vec3(0.0);
        indoor = drop.w < 0.0 ? 1.0 : 0.0;
        if (drop.w < 0.0) {
          int source = int(sourceIndex);
          if (windowOpen[source] < 0.5) {
            opacity = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float age = fract(position.y + elapsed * drop.x);
          float entryX = centers[source].x;
          float reach = position.x - entryX;
          float slope = (-drop.w - 6.638) / reach;
          float landingZ = mix(-8.30, -7.82, fract(position.y * 19.27));
          landingZ += centers[source].z - centers[0].z;
          float crosswind = (landingZ - position.z) / reach;
          float tail = drop.y * drop.z / sqrt(1.0 + slope * slope + crosswind * crosswind);
          float travel = mix(-0.13, reach, age) - tail;
          vec3 streak = vec3(entryX + travel, -drop.w - slope * travel,
                             position.z + crosswind * travel);
          float fade = smoothstep(0.0, 0.055, age) *
                       (1.0 - smoothstep(0.95, 1.0, age));
          float strength = mix(0.66, 1.0, fract(position.y * 37.9));
          opacity = strength * mix(1.0, 0.40, drop.z) * fade;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(streak, 1.0);
          return;
        }
        float height = mod(position.y - elapsed * drop.x, ${fallHeight.toFixed(1)});
        float y = height + drop.y * drop.z;
        vec3 point = vec3(position.x + ${drift.toFixed(1)} * (0.5 - y / ${fallHeight.toFixed(1)}),
                         drop.w + y, position.z);
        rainPosition = point;
        vec4 view = modelViewMatrix * vec4(point, 1.0);
        float edge = smoothstep(0.0, 0.7, height) *
                     (1.0 - smoothstep(${fallHeight - 1}.0, ${fallHeight}.0, height));
        opacity = mix(0.78, 0.26, drop.z) * edge *
                  (1.0 - smoothstep(19.0, 50.0, -view.z));
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      uniform vec3 tint;
      varying float opacity;
      varying float indoor;
      varying vec3 rainPosition;
      void main() {
        // Clip the streak itself after wind drift, including the roof edge.
        if (rainPosition.x >= 25.97 && rainPosition.x <= 41.94 &&
            rainPosition.z >= 18.18 && rainPosition.z <= 25.54 &&
            rainPosition.y <= 17.10 && rainPosition.y >= 14.89) discard;
        gl_FragColor = vec4(mix(tint, vec3(0.86, 0.93, 1.0), indoor), opacity);
        #include <colorspace_fragment>
      }
    `,
  });
  const rain = new LineSegments(geometry, material);
  rain.name = 'FloodRain';
  rain.renderOrder = -1; // Draw rain before translucent window glass.
  scene.add(rain);

  const updateLightning = installLightning(scene, sun, ambient);
  const update = (dt, windows) => {
    for (let i = 0; i < windows.length; i++) {
      material.uniforms.windowOpen.value[i] = Number(windows[i].admitsRain);
    }
    material.uniforms.elapsed.value += dt;
    updateLightning(dt);
  };
  update.strikeNow = updateLightning.strikeNow;
  return update;
}
