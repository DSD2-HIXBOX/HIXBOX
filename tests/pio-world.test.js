import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';import fs from 'node:fs';import {gunzipSync} from 'node:zlib';
import {ExploreCollision} from '../src/explore/ExploreCollision.js';import {CompactCollider} from '../src/explore/CompactCollider.js';import {DoorSlab} from '../src/explore/HingedDoors.js';
import {PioCollision,PioPathfinder,PioLocomotion} from '../src/story/PioNavigation.js';
const plane=()=>{const c=new ExploreCollision();c.addSurface(-50,50,-50,50,0);return c;};
function plan(planner){for(let i=0;i<1000&&planner.state==='planning';i++)planner.step({nodes:100,milliseconds:50});return planner.path;}
test('actor dimensions do not change player collision; A* takes a swept detour around a desk',()=>{
 const c=plane();c.addBox(new T.Vector3(-.5,0,-3.2),new T.Vector3(.5,2,-2.2));const n=new PioCollision(c);assert.equal(c.radius,.18);assert.equal(c.height,1.7);
 const from=new T.Vector3(0,0,-1),goal=new T.Vector3(0,0,-5),p=new PioPathfinder(n);p.begin(from,goal);const route=plan(p);assert.ok(route);assert.ok(route.some(v=>Math.abs(v.x)>.7));
 let previous=from;for(const node of route){assert.ok(n.trace(previous,node));previous=node;}assert.equal(c.radius,.18);assert.equal(c.height,1.7);
});
test('lead mode follows translation at roughly 2m, never follows mouse look, and stops when player stops',()=>{
 const n=new PioLocomotion(new PioCollision(plane())),p=new T.Vector3();assert.ok(n.spawn(p,new T.Vector3(0,0,-1)));
 const before=n.position.clone();for(let i=0;i<180;i++)n.update(1/60,p);assert.deepEqual(n.position.toArray(),before.toArray());
 for(let i=0;i<480;i++){p.z-=.03;const last=n.position.clone();n.update(1/60,p);assert.ok(n.position.distanceTo(last)<=4.2/60+.001);}
 assert.ok(n.position.distanceTo(p)>1.5&&n.position.distanceTo(p)<2.3,n.position.distanceTo(p));
 const stopped=n.position.clone();for(let i=0;i<120;i++)n.update(1/60,p);assert.deepEqual(n.position.toArray(),stopped.toArray());assert.equal(n.moving,false);
 for(const mode of ['idle','talk','stop']){n.setMode(mode);const old=n.position.clone();p.x+=.1;n.update(1/60,p);assert.deepEqual(n.position.toArray(),old.toArray());}
});
test('closed doorway cannot be crossed and opening it allows replanning',()=>{
 const c=plane();c.addBox(new T.Vector3(-10,0,-3.2),new T.Vector3(-.4,3,-3));c.addBox(new T.Vector3(.4,0,-3.2),new T.Vector3(10,3,-3));
 const door=c.addBox(new T.Vector3(-.4,0,-3.2),new T.Vector3(.4,2.3,-3));const nav=new PioCollision(c),from=new T.Vector3(0,0,-2),goal=new T.Vector3(0,0,-5);
 assert.equal(nav.trace(from,goal),null);door.enabled=false;assert.ok(nav.trace(from,goal));
 const planner=new PioPathfinder(nav);planner.begin(from,goal);assert.equal(planner.state,'ready');
});

// Original support triangles, all floor ramps, exterior support, and authored door slab bounds.
function school(){const c=new ExploreCollision(JSON.parse(fs.readFileSync('public/models/explore/navigation.json')));const bytes=fs.readFileSync('public/models/explore/collision.bin');c.staticCollider=new CompactCollider(new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4));c.meshes.push(c.staticCollider);
 for(const name of ['outdoor-support.bin.gz','outdoor-boundary.bin.gz']){const b=gunzipSync(fs.readFileSync('public/models/explore/'+name)),collider=new CompactCollider(new Float32Array(b.buffer,b.byteOffset,b.byteLength/4));if(name.startsWith('outdoor-support'))c.outdoorSupport=collider;else c.meshes.push(collider);}
 const manifest=JSON.parse(fs.readFileSync('public/models/explore/doors.json'));c.exits=manifest.doors.filter(d=>d.motion==='hinge');
 for(const d of manifest.doors)for(let j=0;j<d.leaves.length;j++){const leaf=d.leaves[j],pivot=new T.Group();pivot.position.fromArray(leaf.pivot);const box=new T.Box3(new T.Vector3(...leaf.min),new T.Vector3(...leaf.max)).translate(pivot.position.clone().negate());if(d.motion==='hinge')pivot.rotation.y=leaf.angle;else if(j===(d.movingLeaf??0)){const a=d.axis==='x'?0:2,other=d.leaves[1-j];pivot.position[d.axis]+=(other.min[a]+other.max[a]-leaf.min[a]-leaf.max[a])/2;}pivot.updateMatrixWorld(true);c.meshes.push(new DoorSlab(pivot,box));}
 return c;}
test('original school collision supports the world agent from classroom through stairs and the outdoor safe ground',()=>{
 const c=school(),player=new T.Vector3(36,5.7496,-6),nav=new PioLocomotion(new PioCollision(c));assert.ok(nav.spawn(player,new T.Vector3(0,0,-1)));
 const xz=[[36,-9.8],[40.4,-9.8],[40.4,-37.6],[39.23,-37.6],[39.23,-42.15],[40.6,-42.15],[40.6,-37.6],[39.4,-37.6],[39.4,3.6],[39,3.6],[39,8],[35,8],[35,8.4],[33.8,8.4],[33.8,8.8],[31.4,8.8],[31.4,16.8],[31,16.8],[31,20.05],[24.5,20.05],[24.5,19.6],[17.8,19.6],[17.8,18],[15.8,18],[15.8,17.6],[1.4,17.6],[-11,5]],waypoints=[];
 for(const[x,z]of xz){for(let i=0;i<7000&&Math.hypot(player.x-x,player.z-z)>.018;i++){const d=new T.Vector2(x-player.x,z-player.z).normalize().multiplyScalar(.025);const last=player.clone();c.move(player,d.x,d.y);assert.ok(player.distanceTo(last)>1e-8,'fixture route blocked');}assert.ok(Math.hypot(player.x-x,player.z-z)<.02);waypoints.push(player.clone());}
 const last=waypoints.pop();nav.guideTo(last,{waypoints});let maxStep=0,steps=0;
 for(;steps<9000&&nav.mode!=='idle';steps++){if(steps%500===0)fs.writeFileSync('/private/tmp/pio-world-progress.json',JSON.stringify({steps,state:nav.getState(),target:nav.destination?.toArray(),remaining:nav.waypoints.length}));const old=nav.position.clone();nav.update(1/30,new T.Vector3(36,5.7496,-6));maxStep=Math.max(maxStep,Math.abs(nav.position.y-old.y));assert.ok(!nav.collision.run(b=>b.blocked(nav.position.x,nav.position.y,nav.position.z)),`NPC intersected ${nav.position.toArray()}`);if(nav.planner.state==='unreachable')assert.fail('NPC path unreachable '+JSON.stringify(nav.getState())+' goal '+nav.destination?.toArray());}
 assert.equal(nav.mode,'idle',JSON.stringify(nav.getState())+' target '+nav.destination?.toArray());assert.ok(nav.position.distanceTo(last)<.2);assert.ok(maxStep<.311);console.log('World Pio reached safe ground',nav.position.toArray(),'steps',steps,'max elevation step',maxStep);
});

test('lead agent continuously accompanies a walking player through classroom, corridor and both stair flights',()=>{
 const c=school(),p=new T.Vector3(36,5.7496,-6),nav=new PioLocomotion(new PioCollision(c));assert.ok(nav.spawn(p,new T.Vector3(0,0,-1)));
 const path=[[36,-9.8],[40.4,-9.8],[40.4,-37.6],[39.23,-37.6],[39.23,-42.15],[40.6,-42.15],[40.6,-37.6],[40.4,-25]];let maxJump=0,total=0;
 for(const[x,z]of path){for(let i=0;i<6000&&Math.hypot(p.x-x,p.z-z)>.025;i++){
  const d=new T.Vector2(x-p.x,z-p.z).normalize().multiplyScalar(.03),oldP=p.clone();c.move(p,d.x,d.y);assert.ok(p.distanceTo(oldP)>1e-8);const before=nav.position.clone();nav.update(1/60,p,{doorStamp:'all-open'});maxJump=Math.max(maxJump,Math.hypot(nav.position.x-before.x,nav.position.z-before.z));assert.ok(!nav.collision.run(b=>b.blocked(nav.position.x,nav.position.y,nav.position.z)));total++;if(total%100===0)fs.writeFileSync('/private/tmp/pio-follow-progress.json',JSON.stringify({total,player:p.toArray(),agent:nav.getState(),goal:nav.goal?.toArray(),path:nav.path.length}));
 }
 assert.ok(Math.hypot(p.x-x,p.z-z)<.03);}
 assert.ok(maxJump<=4.2/60+.001);assert.ok(Math.abs(nav.position.y-2.6996)<.33,JSON.stringify(nav.getState()));assert.ok(nav.position.distanceTo(p)<4,JSON.stringify(nav.getState()));
 console.log('Lead school route',JSON.stringify({player:p.toArray(),agent:nav.getState(),maxJump,total}));
});

test('after waiting behind the player, Pio uses a shoulder lane and regains the lead in open space',()=>{
 const n=new PioLocomotion(new PioCollision(plane())),p=new T.Vector3();assert.ok(n.spawn(p,new T.Vector3(0,0,-1)));n.setMode('idle');
 for(let i=0;i<120;i++){p.z-=.03;n.update(1/60,p);}n.setMode('lead');
 for(let i=0;i<600;i++){p.z-=.03;n.update(1/60,p);}
 assert.ok(n.position.z<p.z-1.2,JSON.stringify(n.getState())+' player '+p.toArray());assert.ok(n.position.distanceTo(p)<2.6);assert.ok(n.position.distanceTo(p)>.48);
});
