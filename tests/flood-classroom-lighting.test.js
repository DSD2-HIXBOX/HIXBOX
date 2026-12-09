import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, MeshStandardMaterial, Vector3 } from 'three';
import { installFloodClassroomLighting } from '../src/story/FloodClassroomLighting.js';

test('classroom lighting preserves the elevator shaft opening shader', () => {
  const material = new MeshStandardMaterial();
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader += '\n// Elevator shaft clipping';
  };
  material.customProgramCacheKey = () => 'elevator-shaft-v1';
  installFloodClassroomLighting([{
    o: { material },
    box: new Box3(new Vector3(37, 5.75, 12), new Vector3(38.5, 8, 13)),
  }]);

  const shader = {
    uniforms: {},
    vertexShader: '#include <worldpos_vertex>',
    fragmentShader: '#include <lights_fragment_end>',
  };
  material.onBeforeCompile(shader);

  assert.match(shader.fragmentShader, /Elevator shaft clipping/);
  assert.match(shader.fragmentShader, /classroomCoverage/);
  assert.equal(shader.uniforms.classroomPower.value, 1);
  assert.notEqual(material.customProgramCacheKey(), 'elevator-shaft-v1');
});

test('blackout is reported once, after the last light fade reaches zero', () => {
  const material = new MeshStandardMaterial();
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  let blackouts = 0;
  const update = installFloodClassroomLighting([{
    o: { material },
    box: new Box3(new Vector3(35, 5.75, -7), new Vector3(36, 8, -6)),
  }], () => {
    assert.equal(shader.uniforms.classroomPower.value, 0);
    blackouts++;
  });
  material.onBeforeCompile(shader);

  for (let frame = 0; frame < 200; frame++) update(0.05);
  assert.equal(blackouts, 0);
  for (let frame = 0; frame < 400; frame++) update(0.05);
  assert.equal(blackouts, 1);
  update(10);
  assert.equal(blackouts, 1);
});
