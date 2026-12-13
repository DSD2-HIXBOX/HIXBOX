// Classroom footprints inside the exterior window and corridor walls, in
// school-model coordinates. The wings repeat these layouts on each floor.
const classrooms = [
  { min: [31.05, -19.8], max: [38.65, 16.2] },
  { min: [22.4, -43], max: [38.4, -29.85] },
  { min: [26.35, 25.4], max: [34, 47.9] },
  { min: [36.45, 25.4], max: [41.7, 47.9] },
];
const lobby = { min: [31.8, -29.6], max: [41.82, -20.05] };
// Include the hall finishes at the edges so the floor and walls fade together.
const secondFloorCorridors = [
  { min: [38.4, -43.4], max: [42.12, 19.1] },
  { min: [30.95, 17.98], max: [42.12, 25.76] },
];
const secondFloorRange = { low: 5.70, high: 8.79 };
const fadeWidth = 0.45;

// Interior finishes along the two window banks of the starting classroom.
// Their frames lie outside the classroom footprint, on either side of x=30.85.
const windowWall = { min: [30.74, 5.75, -10.66], max: [31.32, 8.78, -1.44] };
const windowFinishes = new Set(['Front Default', 'window frame', '[Cladding Stucco White]1', 'floor terrazzo']);
const windowWallMask = `
  vec3 p = classroomWorldPosition;
  vec3 low = vec3(${windowWall.min.join(', ')});
  vec3 high = vec3(${windowWall.max.join(', ')});
  vec3 fade = vec3(0.03, 0.05, 0.08);
  vec3 inside = smoothstep(low, low + fade, p) * (1.0 - smoothstep(high - fade, high, p));
  float windowWallMask = inside.x * inside.y * inside.z;
  // Exterior views (including CCTV) see the original sunlit frame surfaces.
  windowWallMask *= smoothstep(30.97, 31.11, cameraPosition.x);
`;

export function installFloodClassroomLighting(meshBounds, onBlackout, stairWells = []) {
  const stairs = stairWells.map(({ min, max }) => ({
    min: [min[0] - 0.25, min[2] - 0.25],
    max: [max[0] + 0.25, max[2] + 0.25],
  }));
  const secondFloorPaths = [...secondFloorCorridors, ...stairs];
  const lightingAreas = [...classrooms, lobby, ...secondFloorPaths];
  const power = { value: 1 };
  const selectedMaterials = new Set();
  const windowMaterials = new Set();
  for (const { o, box } of meshBounds) {
    if (box.max.y < 2.6 || box.min.y > 14.95) continue;
    const inLightingArea = lightingAreas.some(({ min, max }) =>
      box.max.x >= min[0] && box.min.x <= max[0] &&
      box.max.z >= min[1] && box.min.z <= max[1]);
    const atWindowWall = box.max.x >= windowWall.min[0] && box.min.x <= windowWall.max[0]
      && box.max.z >= windowWall.min[2] && box.min.z <= windowWall.max[2]
      && box.max.y >= windowWall.min[1] && box.min.y <= windowWall.max[1];

    for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!material.isMeshStandardMaterial || material.transparent) continue;
      if (atWindowWall && windowFinishes.has(material.name.trim())) windowMaterials.add(material);
      if (inLightingArea) selectedMaterials.add(material);
    }
  }

  const vector = (point) => `vec2(${point.map(value => value.toFixed(2)).join(', ')})`;
  const classroomMask = classrooms.map(({ min, max }) =>
    `classroomMask = max(classroomMask, classroomCoverage(${vector(min)}, ${vector(max)}));`
  ).join('\n');
  const pathMask = secondFloorPaths.map(({ min, max }) =>
    `pathMask = max(pathMask, classroomCoverage(${vector(min)}, ${vector(max)}));`
  ).join('\n');
  for (const material of new Set([...selectedMaterials, ...windowMaterials])) {
    const targetsWindow = windowMaterials.has(material);
    // Preserve the elevator shaft cut on school meshes that share this material.
    const compileBase = material.onBeforeCompile;
    const baseProgramKey = material.customProgramCacheKey();
    material.customProgramCacheKey = () => `${baseProgramKey}|flood-classroom-lighting|${targetsWindow}`;
    material.onBeforeCompile = (shader, renderer) => {
      compileBase.call(material, shader, renderer);
      shader.uniforms.classroomPower = power;
      shader.vertexShader = `varying vec3 classroomWorldPosition;\n${shader.vertexShader}`.replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nclassroomWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
      shader.fragmentShader = `
        varying vec3 classroomWorldPosition;
        uniform float classroomPower;
        float classroomCoverage(vec2 low, vec2 high) {
          vec2 edge = min(classroomWorldPosition.xz - low, high - classroomWorldPosition.xz);
          return smoothstep(0.0, ${fadeWidth}, min(edge.x, edge.y));
        }
        ${shader.fragmentShader}
      `.replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        if (classroomWorldPosition.y >= 2.6 && classroomWorldPosition.y <= 14.95) {
          float classroomMask = 0.0;
          ${classroomMask}
          float lobbyMask = classroomWorldPosition.y < 5.74
            ? classroomCoverage(${vector(lobby.min)}, ${vector(lobby.max)}) : 0.0;
          float pathMask = 0.0;
          if (classroomWorldPosition.y >= ${secondFloorRange.low.toFixed(2)} &&
              classroomWorldPosition.y <= ${secondFloorRange.high.toFixed(2)}) {
            ${pathMask}
          }
          float coverage = max(max(classroomMask, lobbyMask), 0.83 * pathMask);
          ${targetsWindow ? `
            ${windowWallMask}
            coverage = max(coverage, 0.90 * windowWallMask);
            float shade = windowWallMask * (1.0 - classroomPower);
            reflectedLight.directDiffuse *= 1.0 - 0.20 * shade;
            reflectedLight.directSpecular *= 1.0 - 0.20 * shade;
          ` : ''}
          float outage = coverage * (1.0 - classroomPower);
          // Retain enough indirect light for navigation.
          reflectedLight.indirectDiffuse *= 1.0 - 0.72 * outage;
          reflectedLight.indirectSpecular *= 1.0 - 0.55 * outage;
          reflectedLight.indirectDiffuse += diffuseColor.rgb *
            vec3(0.36, 0.32, 0.25) * (max(classroomMask, 0.52 * pathMask) * classroomPower);
        }
      `);
    };
    material.needsUpdate = true;
  }

  // Opening: steady until 0.3 s, flicker, then full outage at 0.6 s.
  const stages = [
    { duration: 0.3, target: 1 },
    { duration: 0.05, target: 0.32 },
    { duration: 0.05, target: 0.9 },
    { duration: 0.06, target: 0.2 },
    { duration: 0.05, target: 0.7 },
    { duration: 0.09, target: 0 },
  ];
  let stageIndex = 0;
  let age = 0;
  let from = 1;
  return (dt) => {
    const stage = stages[stageIndex];
    if (!stage) return;
    age += dt;
    const progress = Math.min(age / stage.duration, 1);
    const eased = progress * progress * (3 - 2 * progress);
    power.value = from + (stage.target - from) * eased;
    if (progress === 1) {
      from = stage.target;
      age -= stage.duration;
      stageIndex++;
      if (stageIndex === stages.length) onBlackout?.();
    }
  };
}
