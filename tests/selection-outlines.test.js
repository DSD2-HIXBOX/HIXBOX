import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector4 } from 'three';
import { createOutlines } from '../src/common-ui/outline.js';
import { createSelectionTargets } from '../src/common-ui/selection-targets.js';

test('mission choices replace one another while starting doors and the existing permission check remain', () => {
  const frames = [];
  const selection = createSelectionTargets({ update: (...frame) => frames.push(frame) });
  const door = { userData: { canInteract: () => false } };
  const previous = {};
  const next = {};
  const doorGroup = {};
  selection.setDefaults([{ target: door, group: doorGroup }]);
  selection.setChoices([{ target: previous }]);
  selection.register({ target: next });
  selection.update({ aimed: previous, ms: 16 });
  assert.deepEqual([...frames[0][0]], [door, previous, next]);
  assert.equal(selection.canInteract(door), false);
  selection.setChoices([{ target: next }]);
  selection.update({ aimed: next, inRange: next, ms: 16 });
  assert.deepEqual([...frames[1][0]], [door, next]);
  assert.equal(frames[1][3], next);
  assert.equal(frames[1][4].get(door), doorGroup);
  selection.unregister(next);
  selection.update({ ms: 16 });
  assert.deepEqual([...frames[2][0]], [door]);
});

test('one mask groups both leaves, tracks movement, and leaves the original scene untouched', () => {
  const surface = new MeshBasicMaterial({ color: '#246888' });
  const geometry = new PlaneGeometry();
  const left = new Mesh(geometry, surface);
  const right = new Mesh(geometry, surface);
  const door = new Group();
  door.add(left, right);
  const scene = new Scene();
  scene.add(door);
  const camera = new PerspectiveCamera();
  const outlines = createOutlines('#e9b949');
  const groups = new Map([[left, door], [right, door]]);
  const passes = [];
  let target = null;
  const renderer = {
    autoClear: true, getViewport: viewport => viewport.copy(new Vector4(0, 0, 800, 600)),
    getRenderTarget: () => target, setRenderTarget: value => { target = value; },
    getClearColor: color => color.set(0), getClearAlpha: () => 1, setClearColor() {}, clear() {},
    render(value) { passes.push({ scene: value, target, material: value.overrideMaterial }); },
  };
  outlines.update([left, right], left, 200, left, groups);
  right.position.x = 1.2;
  scene.updateMatrixWorld();
  outlines.render(renderer, scene, camera);
  assert.equal(passes.length, 3);
  const [mask, occlusion, composite] = passes;
  const proxies = mask.scene.children;
  assert.equal(proxies.length, 2);
  assert.equal(proxies[0].material, proxies[1].material);
  assert.equal(proxies[0].material.color.r, 1);
  assert.equal(proxies[1].matrixWorld.elements[12], 1.2);
  assert.equal(occlusion.material.depthWrite, true);
  assert.equal(composite.target, null);
  const { thickness, glow } = composite.scene.children[0].material.uniforms;
  assert.equal(thickness.value, 2.5);
  assert.equal(glow.value, 2);
  outlines.setStyle({ thickness: 1, glow: 0 });
  assert.equal(thickness.value, 1);
  assert.equal(glow.value, 0);
  outlines.setStyle();
  assert.equal(thickness.value, 2.5);
  assert.equal(glow.value, 2);
  assert.equal(scene.overrideMaterial, null);
  assert.deepEqual(door.children, [left, right]);
  assert.equal(right.material, surface);
  outlines.update([], null, 200);
  assert.equal(proxies.length, 0);
  outlines.dispose();
});

test('cropped depth viewport preserves full-resolution coordinates and restores renderer state',()=>{
 const scene=new Scene(),mesh=new Mesh(new PlaneGeometry(),new MeshBasicMaterial());mesh.position.z=-5;scene.add(mesh);scene.updateMatrixWorld(true);
 const camera=new PerspectiveCamera(70,4/3,.15,160),outlines=createOutlines('#fff'),viewports=[],passes=[],scissors=[];let target=null,clipped=false;
 const renderer={autoClear:true,getScissor:v=>v.set(0,0,800,600),getScissorTest:()=>clipped,setScissor:(...v)=>scissors.push(v),setScissorTest:v=>{clipped=v;},getPixelRatio:()=>1.5,getViewport:v=>v.set(0,0,800,600),getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},getClearColor:c=>c.set(0),getClearAlpha:()=>1,setClearColor(){},clear(){},setViewport(...v){viewports.push(v);},render(s,c){passes.push({s,c,view:c.view?{...c.view}:null});}};
 outlines.update([mesh],mesh,200,mesh);outlines.render(renderer,scene,camera);const crop=passes[1].view;assert.ok(crop.enabled);assert.ok(crop.width<800);assert.equal(viewports[0][0]*1.5,crop.offsetX);assert.equal(viewports[0][2]*1.5,crop.width);assert.equal(passes[2].s.children[0].material.uniforms.thickness.value,2.5);assert.equal(camera.view,null);assert.equal(clipped,false);assert.equal(scissors[0][2],crop.width);assert.equal(scissors.length,2);assert.equal(target,null);assert.equal(scene.overrideMaterial,null);outlines.dispose();
});
