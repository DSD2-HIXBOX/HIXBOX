import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {EarthquakeSession} from '../src/story/EarthquakeSession.js';
import {createEvacuationBags} from '../src/story/EvacuationBags.js';
import {positionSchoolBag} from '../src/story/SchoolBagPlacement.js';
import {quakeEnvelope} from '../src/story/QuakeEffects.js';
const pos={x:36,y:5.7496,z:-6},corridor={id:'corridor-1',type:'corridor',min:[38.8,5.5,-38],max:[41.5,6.1,18]};
function session(sheltered=false){const s=new EarthquakeSession([corridor],{intro:true,quake:true,preparation:true,development:true});s.start();s.finishIntro();s.state.quake.sheltered=sheltered;s.update(20,pos);return s;}
test('unsheltered user skips rise; mission clock starts after briefing, pauses, times out softly and completes in corridor once',()=>{
 const s=session();assert.equal(s.state.preparation.phase,'briefing');s.update(12,pos);assert.equal(s.state.preparation.elapsed,0);assert.equal(s.preparationBriefed('stopped'),false);s.preparationBriefed('completed');assert.equal(s.state.preparation.phase,'active');assert.equal(s.state.preparation.headProtection,'arms');
 s.update(8,pos);s.update(50,pos,{active:false});assert.equal(s.state.preparation.elapsed,8);s.update(12,pos);assert.equal(s.state.preparation.timedOut,true);assert.equal(s.state.stage,4);s.update(5,pos);assert.equal(s.state.events.filter(e=>e.type==='preparation_timeout').length,1);s.unbaggedEvacuation();s.unbaggedEvacuation();assert.equal(s.state.events.filter(e=>e.type==='unbagged_evacuation').length,1);
 s.update(.1,{x:40,y:5.7496,z:-2.7});assert.equal(s.state.stage,5);assert.equal(s.state.preparation.step05Ready,true);s.update(100,pos);assert.equal(s.state.stage,5);assert.equal(s.state.events.filter(e=>e.type==='preparation_completed').length,1);
});
test('sheltered user must request and finish rising; bag selection and restart are idempotent',()=>{
 const s=session(true);s.preparationBriefed('completed');assert.equal(s.state.preparation.phase,'await-rise');s.update(40,pos);assert.equal(s.state.preparation.elapsed,0);assert.equal(s.equipPreparationBag('bag-0'),false);assert.equal(s.requestRise(),true);assert.equal(s.requestRise(),false);assert.equal(s.finishRise(),true);assert.equal(s.finishRise(),false);assert.equal(s.equipPreparationBag('bag-1'),true);assert.equal(s.equipPreparationBag('bag-2'),false);assert.equal(s.state.preparation.headProtection,'bag');s.update(2,{x:40,y:5.7496,z:-2.7});assert.equal(s.state.preparation.bagId,'bag-1');s.restart();assert.equal(s.state.preparation.phase,'inactive');assert.equal(s.state.preparation.bagId,null);assert.equal(s.state.preparation.timedOut,false);assert.equal(s.state.preparation.elapsed,0);
});
test('three bags share original geometry/material, align with floor and restore every pickup on restart',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(70,1.4,.15,160);scene.add(camera);const model=new T.Group(),geometry=new T.BoxGeometry(.3,.5,.2),material=new T.MeshStandardMaterial({color:0x623344});model.add(new T.Mesh(geometry,material));const root=positionSchoolBag(model,{floor:5.7496});scene.add(root);const world={targets:[],occluders:[]},bags=createEvacuationBags({scene,camera,schoolBag:{root,model},collision:{floorAt:()=>5.7496},world});assert.equal(bags.items.length,3);
 for(const item of bags.items){const b=new T.Box3().setFromObject(item.root,true);assert.ok(Math.abs(b.min.y-5.7496)<1e-6);assert.ok(Math.abs(b.max.y-b.min.y-.42)<1e-6);item.root.traverse(o=>{if(o.isMesh){assert.equal(o.geometry,geometry);assert.equal(o.material,material);}});}
 assert.equal(bags.equip('bag-1'),true);assert.equal(bags.equip('bag-2'),false);assert.equal(bags.items[1].root.visible,false);assert.ok(!world.targets.includes(bags.items[1].root));bags.update(1);assert.equal(bags.held.visible,true);assert.equal(bags.held.parent,camera);bags.reset();assert.equal(bags.held.visible,false);assert.equal(bags.equipped,null);assert.ok(bags.items.every(v=>v.root.visible&&world.targets.includes(v.root)));bags.destroy();
});
test('last 2.5 seconds reduce earthquake envelope monotonically and reach zero exactly at twenty',()=>{
 assert.equal(quakeEnvelope(17.5),1);assert.ok(quakeEnvelope(18)>quakeEnvelope(19));assert.ok(quakeEnvelope(19)>quakeEnvelope(19.5));assert.equal(quakeEnvelope(20),0);assert.equal(quakeEnvelope(21),0);
});

test('E rises along a collision-tested return trail and raises the view only after clearing the tabletop',async()=>{
 const {createEarthquakePreparation}=await import('../src/story/EarthquakePreparation.js');const {CollisionWorld}=await import('../src/core/CollisionWorld.js');
 const c=new CollisionWorld();c.addSurface(-100,100,-100,100,0);c.addSurface(30,40,-10,-1,5.7496);c.addBox(new T.Vector3(-.6,.8,-.4),new T.Vector3(.6,.9,.4));c.height=.32;c.radius=.18;
 const s=new EarthquakeSession([],{intro:true,quake:true,preparation:true}),scene=new T.Scene(),camera=new T.PerspectiveCamera(),rig=new T.Group();scene.add(rig);rig.add(camera);const model=new T.Group();model.add(new T.Mesh(new T.BoxGeometry(.3,.5,.2),new T.MeshStandardMaterial()));const root=positionSchoolBag(model,{floor:0});scene.add(root);
 const spoken=[],agent={say:async text=>{spoken.push(text);return {reason:'completed'};},stop(){},setConversationEnabled(){},world:{setMode(){},nav:{position:new T.Vector3(2,0,0),mode:'idle'}}};
 const posture={crouched:true},smoothEye={height:.26},pc={},ui={warning(){},mission(){},completeMission(){}};
 const low={move(p,dx,dz){const old=c.height;c.height=.32;try{return c.move(p,dx,dz);}finally{c.height=old;}}};
 const controller=createEarthquakePreparation({session:s,ui,agent,rig,camera,pc,posture,smoothEye,collision:c,world:{doors:[],targets:[],occluders:[]},scene,schoolBag:{root,model},quake:{cover:{collision:low,trail:[1.2,.9,.6,.3,0].map(x=>new T.Vector3(x,0,0))}},notify(){}});
 s.start();s.state.quake.phase='shaking';s.state.quake.sheltered=true;s.endQuake();await new Promise(resolve=>setImmediate(resolve));assert.equal(s.state.preparation.phase,'await-rise');assert.equal(pc.onPrimary(),true);assert.equal(s.state.preparation.phase,'rising');
 for(let i=0;i<200&&s.state.preparation.phase==='rising';i++){const before=rig.position.clone();controller.update(.05,true);assert.ok(rig.position.distanceTo(before)<=.85*.05+.001);if(!posture.crouched)smoothEye.height+=(1.6-smoothEye.height)*.25;else assert.ok(smoothEye.height<.3);}
 assert.equal(s.state.preparation.phase,'active');assert.equal(posture.crouched,false);assert.ok(camera.children.filter(o=>o.name==='양팔 머리 보호').every(o=>!o.visible));assert.ok(Math.abs(rig.position.x)>.78||Math.abs(rig.position.z)>.58);assert.ok(!c.blocked(rig.position.x,rig.position.y,rig.position.z));assert.equal(spoken[0],'흔들림이 멈췄어! 가까이에 가방이 있다면 머리를 보호하고 밖으로 대피하자!');controller.destroy();
});

test('door guide waits ahead but uses existing lead catch-up when the player gets ahead',async()=>{const {preparationGuideMode}=await import('../src/story/EarthquakePreparation.js');const player=new T.Vector3(),goal=new T.Vector3(5,0,0);assert.equal(preparationGuideMode(new T.Vector3(3,0,0),player,goal,'guide'),'idle');assert.equal(preparationGuideMode(new T.Vector3(-3,0,0),player,goal,'idle'),'lead');assert.equal(preparationGuideMode(new T.Vector3(1,0,0),player,goal,'idle'),'guide');assert.equal(preparationGuideMode(new T.Vector3(2,0,0),player,goal,'guide'),null);});
