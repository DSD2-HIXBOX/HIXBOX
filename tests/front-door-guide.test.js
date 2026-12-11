import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as T from 'three';
import {createFrontDoorGuide,classroomFrontDoor} from '../src/story/FrontDoorGuide.js';
import {ExploreCollision} from '../src/explore/ExploreCollision.js';import {CompactCollider} from '../src/explore/CompactCollider.js';
import {PioCollision,PioLocomotion} from '../src/story/PioNavigation.js';import {installDoors} from '../src/explore/HingedDoors.js';
function fixture(){
 const c=new ExploreCollision(JSON.parse(fs.readFileSync('public/models/explore/navigation.json'))),b=fs.readFileSync('public/models/explore/collision.bin');
 c.staticCollider=new CompactCollider(new Float32Array(b.buffer,b.byteOffset,b.byteLength/4));c.meshes.push(c.staticCollider);
 const cfg=JSON.parse(fs.readFileSync('public/models/explore/doors.json')).doors.find(d=>d.id==='door-19'),root=new T.Group(),nodes=new Map();
 for(const leaf of cfg.leaves)for(const id of leaf.nodeIndices){const min=new T.Vector3(...leaf.min),max=new T.Vector3(...leaf.max),mesh=new T.Mesh(new T.BoxGeometry(...max.clone().sub(min).toArray()),new T.MeshBasicMaterial());mesh.position.copy(min.add(max).multiplyScalar(.5));root.add(mesh);nodes.set(id,mesh);}
 const system=installDoors(root,{doors:[cfg]},nodes,c),door=system.doors[0];return {c,cfg,system,door};
}
test('automatic opening waits for quake unlock, crosses actual door slabs without E, keeps fixed panel solid and releases passage reservation',()=>{
 const {c,system,door}=fixture(),player=new T.Vector3(36,5.7496,-4.8),nav=new PioLocomotion(new PioCollision(c));nav.spawn(player,new T.Vector3(0,0,-1),{distance:2.8});
 const flags=[],world={nav,setMovementHold(){},setWalkWhileSpeaking:v=>flags.push(v),setMode:m=>nav.setMode(m),guideTo:(p,o)=>nav.guideTo(p,o)};let opens=0;
 const guide=createFrontDoorGuide({agent:{world},door,onAutoOpen:()=>opens++});assert.equal(classroomFrontDoor([door]),door);guide.begin();
 const step=(mayOpen=true)=>{guide.update('active',player,{mayOpen});system.update(1/30,player,{position:nav.position,height:nav.collision.height,radius:nav.collision.radius});nav.update(1/30,player,{doorStamp:door.progress.toFixed(2)});};
 for(let i=0;i<120;i++)step(false);assert.equal(door.open,false);assert.equal(door.progress,0);
 for(let i=0;i<2200&&guide.phase!=='joined';i++){step();assert.ok(nav.collision.clear(nav.position));}
 assert.equal(guide.phase,'joined',JSON.stringify(nav.getState()));assert.equal(opens,1);assert.ok(door.progress>.98);assert.ok(nav.position.x>39.45);assert.ok(nav.position.z>door.openingCenter.z+.8);
 const inside=new T.Vector3(door.openingCenter.x-.6,5.7496,door.openingCenter.z),outside=inside.clone().add(new T.Vector3(1.2,0,0));
 assert.ok(nav.collision.geometryOnly(()=>nav.collision.trace(inside,outside)));assert.equal(door.leaves[0].pivot.userData.canInteract(),false);
 player.set(40.6,5.7496,door.openingCenter.z);guide.update('complete',player);assert.equal(door.autoReserved,false);
 const fixed=door.leaves[1-door.config.movingLeaf],fixedCenter=fixed.slab.localBox.getCenter(new T.Vector3()).applyMatrix4(fixed.pivot.matrixWorld);
 assert.ok(fixed.slab.intersects(fixedCenter.x,5.7496,fixedCenter.z,1.7,.18));
 door.leaves[0].pivot.userData.onInteract();for(let i=0;i<100;i++)system.update(1/30,player);assert.equal(door.progress,0);
 assert.equal(nav.collision.geometryOnly(()=>nav.collision.trace(inside,outside)),null);
 guide.reset();assert.equal(guide.phase,'inactive');assert.equal(flags.at(-1),false);
});
test('stationary leaf contact cannot freeze opening before the moving leaf reaches that body',()=>{
 const {door,system}=fixture(),fixed=door.config.leaves[1-door.config.movingLeaf],p=new T.Vector3((fixed.min[0]+fixed.max[0])/2,5.7496,fixed.max[2]-.1);
 assert.equal(door.movingLeaves.length,1);door.requestOpen();system.update(.05,null,{position:p,height:1.05,radius:.24});assert.ok(door.progress>.2,'fixed leaf must not stop a different moving panel');
});
