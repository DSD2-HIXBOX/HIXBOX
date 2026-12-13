import {
  Color, DataTexture, DoubleSide, LinearFilter, Mesh, PlaneGeometry, RedFormat, ShaderMaterial,
} from 'three';

// The first-floor exterior windows span 3.90–5.60 m; the second floor is at 5.75 m.
const initialLevel = 1.87;
const firstFloorLevel = 2.6956;
// Keep the original 2.05 m flood depth and rise speed, one storey higher.
const floodDepth = 2.05;
const risePerSecond = (firstFloorLevel + floodDepth - initialLevel) / (137.5 / 1.2);

const surfaceWidth = 120, surfaceLength = 116;
const surfaceX = 7, surfaceZ = 5;
const groundMin = 1, groundRange = 3.5;

export function cameraFloodDepth({ x, y, z }, waterHeight) {
  if (!Number.isFinite(waterHeight) || Math.abs(x - surfaceX) > surfaceWidth / 2 ||
      Math.abs(z - surfaceZ) > surfaceLength / 2) return 0;
  return waterHeight - y;
}

function sampleFloodGround(collider) {
  // Bake a small height map from existing walkable geometry once at load.
  const resolution = 128;
  const heights = new Uint8Array(resolution * resolution);
  for (let row = 0; row < resolution; row++) {
    const z = surfaceZ + surfaceLength * (0.5 - (row + 0.5) / resolution);
    for (let column = 0; column < resolution; column++) {
      const x = surfaceX + surfaceWidth * ((column + 0.5) / resolution - 0.5);
      const height = collider?.floorAt(x, z, firstFloorLevel)
        ?? collider?.floorAt(x, z, 2.16)
        ?? collider?.floorAt(x, z, 1.65)
        ?? collider?.floorAt(x, z, 3.30)
        ?? 2.0;
      heights[row * resolution + column] = Math.round(255 * (height - groundMin) / groundRange);
    }
  }
  const texture = new DataTexture(heights, resolution, resolution, RedFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function installFloodWater(scene, collider, secondFloorLevel = firstFloorLevel + 3.05) {
  const maximumLevel = secondFloorLevel + floodDepth;
  const material = new ShaderMaterial({
    transparent: true,
    side: DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    uniforms: {
      elapsed: { value: 0 },
      sky: { value: scene.background },
      ground: { value: sampleFloodGround(collider) },
      silt: { value: new Color('#3e5463') },
      glint: { value: new Color('#7894a3') },
    },
    vertexShader: `
      varying vec2 surfaceUv;
      varying vec3 worldPosition;
      void main() {
        surfaceUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        worldPosition = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float elapsed;
      uniform vec3 sky;
      uniform sampler2D ground;
      uniform vec3 silt;
      uniform vec3 glint;
      varying vec2 surfaceUv;
      varying vec3 worldPosition;
      vec2 hashCell(vec2 cell) {
        vec3 bits = fract(cell.xyx * vec3(0.1031, 0.1030, 0.0973));
        bits += dot(bits, bits.yzx + 33.33);
        return fract((bits.xx + bits.yz) * bits.zy);
      }

      float rainRing(vec2 coordinates) {
        vec2 cell = floor(coordinates);
        vec2 seed = hashCell(cell);
        float cycle = elapsed * mix(0.52, 0.88, seed.y) + seed.x;
        float age = fract(cycle);
        vec2 impact = hashCell(cell + floor(cycle) * 5.17);
        vec2 center = mix(vec2(0.26), vec2(0.74), impact);
        float radius = mix(0.08, 0.24, fract(impact.x * 6.71)) * sqrt(age);
        float distanceToRing = abs(length(fract(coordinates) - center) - radius);
        float footprint = length(fwidth(coordinates));
        float width = mix(0.009, 0.025, impact.y) + min(footprint * 0.6, 0.05);
        float ring = 1.0 - smoothstep(0.0, width, distanceToRing);
        float clarity = mix(0.28, 1.0, fract(impact.y * 8.32));
        return ring * clarity * smoothstep(0.0, 0.14, age) *
               (1.0 - smoothstep(0.16, 1.0, age)) *
               (1.0 - smoothstep(0.04, 0.23, footprint));
      }

      const vec3 northMin = vec3(16.0, 2.7, -43.3);
      const vec3 northMax = vec3(41.9, 15.0, -20.1);
      const vec3 middleMin = vec3(30.9, 2.7, -20.1);
      const vec3 middleMax = vec3(41.9, 15.0, 18.2);
      const vec3 southMin = vec3(26.2, 2.7, 18.2);
      const vec3 southMax = vec3(41.9, 15.0, 48.4);

      bool insideWing(vec2 p, vec3 low, vec3 high) {
        return all(greaterThan(p, low.xz)) && all(lessThan(p, high.xz));
      }

      // Approximate the school wings in the reflection without a scene pass.
      float facadeHit(vec3 ray, vec3 low, vec3 high) {
        vec3 a = (low - worldPosition) * ray;
        vec3 b = (high - worldPosition) * ray;
        vec3 near = min(a, b);
        vec3 far = max(a, b);
        float enter = max(max(near.x, near.y), near.z);
        float leave = min(min(far.x, far.y), far.z);
        return enter > 0.02 && enter <= leave ? enter : 200.0;
      }

      void main() {
        vec2 p = worldPosition.xz;
        float turn = sin(dot(p, vec2(0.26, -0.37)) + elapsed * 0.4);
        float phaseA = dot(p, vec2(1.73, 2.38)) + elapsed * 1.3 + 1.4 * turn;
        float phaseB = dot(p, vec2(-3.12, 0.96)) - elapsed * 1.8
                     + 0.8 * sin(dot(p, vec2(0.41, 0.18)) - elapsed * 0.61);
        float waveA = sin(phaseA);
        float waveB = sin(phaseB);
        float detail = 1.0 - smoothstep(0.35, 2.1, max(fwidth(phaseA), fwidth(phaseB)));
        float crest = smoothstep(0.70, 0.98, 0.57 * waveA + 0.43 * waveB) * detail;
        float rings = rainRing(p * 1.65);

        vec3 viewDirection = normalize(cameraPosition - worldPosition);
        float grazing = 1.0 - clamp(abs(viewDirection.y), 0.0, 1.0);
        float reflection = 0.12 + 0.26 * grazing * grazing;
        vec3 reflected = sky;
        bool indoors = insideWing(p, northMin, northMax) || insideWing(p, middleMin, middleMax)
                    || insideWing(p, southMin, southMax);
        if (indoors) {
          reflection *= 0.34;
        } else {
          vec3 normal = normalize(vec3(0.035 * waveA * detail, 1.0, 0.035 * waveB * detail));
          vec3 direction = reflect(-viewDirection, normal);
          vec3 ray = 1.0 / (step(0.0, direction) * 2.0 - 1.0)
                   / max(abs(direction), vec3(0.0001));
          float hit = min(facadeHit(ray, northMin, northMax), facadeHit(ray, middleMin, middleMax));
          hit = min(hit, facadeHit(ray, southMin, southMax));
          vec3 facade = worldPosition + hit * direction;
          float floorBand = smoothstep(0.12, 0.36, abs(fract((facade.y - 2.7) / 3.05) - 0.5));
          vec3 wallTint = sky * mix(vec3(0.48, 0.50, 0.53), vec3(0.83, 0.77, 0.67), floorBand);
          reflected = mix(sky, wallTint, 0.68 * (1.0 - smoothstep(32.0, 85.0, hit)));
        }
        float groundHeight = ${groundMin.toFixed(1)} + ${groundRange} * texture2D(ground, surfaceUv).r;
        float depth = max(worldPosition.y - groundHeight, 0.0);
        float cloudiness = smoothstep(0.06, 1.8, depth * (1.0 + 0.22 * grazing));
        vec3 body = silt * mix(1.25, 0.83, cloudiness);
        vec3 water = mix(body, reflected, reflection) * (1.0 + 0.036 * waveB * detail);
        water = mix(water, glint, 0.047 * crest + 0.16 * rings);
        vec2 edge = min(surfaceUv, 1.0 - surfaceUv);
        float bank = smoothstep(0.0, 0.04, min(edge.x, edge.y));
        gl_FragColor = vec4(water, bank * mix(0.30 + 0.15 * grazing, 0.97, cloudiness));
        #include <colorspace_fragment>
      }
    `,
  });
  // One quad covers the playground and ground floor; opaque terrain hides
  // any portion of the surface that is still below the ground.
  const surface = new Mesh(new PlaneGeometry(surfaceWidth, surfaceLength), material);
  surface.name = 'FloodWater';
  surface.rotation.x = -Math.PI / 2;
  surface.position.set(surfaceX, initialLevel, surfaceZ);
  surface.renderOrder = -3; // Draw before the rain and translucent window panes.
  scene.add(surface);

  return (dt) => {
    material.uniforms.elapsed.value += dt;
    surface.position.y = Math.min(maximumLevel, initialLevel + risePerSecond * material.uniforms.elapsed.value);
    return surface.position.y;
  };
}
