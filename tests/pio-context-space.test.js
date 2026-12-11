import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {createBrain} from '../src/agents/pio/PioBrain.js';
import {pioStage} from '../src/story/PioUIChannel.js';
import {isFreeConversation,canHearDialogue,isEvacuating} from '../src/story/DialoguePolicy.js';
import {EmergencyReaction,REACTION_FALLBACK} from '../src/story/EmergencyReaction.js';
import {PioPersonalSpace,PIO_SPACE} from '../src/story/PioPersonalSpace.js';
import {ExploreCollision} from '../src/explore/ExploreCollision.js';
import {PioCollision,PioLocomotion} from '../src/story/PioNavigation.js';
const flush=()=>new Promise(r=>setImmediate(r));
const state={stage:1,intro:{enabled:true,phase:'free',freeSeconds:24},position:[36,5.75,-4.8]};
test('free INTRO and completed safe zone permit all topics; evacuation and pause/settings remain separate',()=>{
 assert.ok(isFreeConversation(state));
 const safe={started:true,stage:7,finale:{arrived:true,phase:'complete'}};
 assert.ok(isFreeConversation(safe));assert.equal(isEvacuating(safe),false);
 assert.ok(canHearDialogue(safe,{paused:true,page:'result'}));
 assert.equal(canHearDialogue(safe,{paused:true,page:'settings'}),false);
 assert.equal(canHearDialogue(state,{paused:true,page:'pause'}),false);
 assert.ok(isEvacuating({started:true,stage:5}));
 assert.match(pioStage(state).detail,/주제 제한 없는/);
 assert.match(pioStage(safe).detail,/안전 구역 자유 대화/);
});
test('emergency preparation preserves recent and in-flight dialogue without aborting normal AI or mutating history',async()=>{
 const requests=[],brain=createBrain({ai:{complete:q=>new Promise(resolve=>requests.push({q,resolve}))}});
 brain.setStage(pioStage(state));const answer=brain.respond({kind:'child',text:'나는 축구를 좋아해'});
 const revision=brain.revision,controller=new AbortController();
 const prepared=brain.prepareEvent('직전 대화 도중 지진 발생',{stage:{id:'quake',detail:'[지진 발생] [대피 중]'},signal:controller.signal});
 assert.equal(requests.length,2);assert.equal(requests[0].q.signal.aborted,false);
 assert.ok(requests[1].q.messages.some(m=>m.content.includes('축구')));
 assert.match(requests[1].q.messages.at(-1).content,/지진 발생/);
 requests[1].resolve({say:'어? 잠깐! 지진이야!',motion:'warn',nudges:[]});
 assert.ok((await prepared).say.includes('지진'));assert.equal(brain.revision,revision);assert.equal(brain.historyLength,0);
 brain.abort();requests[0].resolve({say:'무슨 포지션이 좋아?',motion:'none',nudges:[]});
 await assert.rejects(answer,e=>e.code==='cancelled');assert.equal(brain.historyLength,0);
});
test('quake uses only ready current-context AI, immediately falls back on delay/failure, and ignores late or restarted work',async()=>{
 let resolve;const reaction=new EmergencyReaction(()=>new Promise(r=>resolve=r));
 assert.equal(reaction.prefetch({...state,intro:{...state.intro,freeSeconds:23}},1),false);
 assert.ok(reaction.prefetch(state,1));await flush();
 assert.deepEqual(reaction.take(1),{text:REACTION_FALLBACK,source:'fallback'});
 resolve({say:'축구 얘기는 잠깐! 지진이야!'});await flush();assert.equal(reaction.cached,null);
 reaction.reset();reaction.prepare=async()=>({say:'어? 축구 얘기는 나중에! 지진이야!'});
 reaction.prefetch(state,2);await flush();assert.equal(reaction.take(2).source,'ai');
 reaction.reset();reaction.prefetch(state,2);await flush();assert.equal(reaction.take(3).source,'fallback');
 reaction.reset();reaction.prepare=async()=>{throw Error('offline');};reaction.prefetch(state,4);await flush();assert.equal(reaction.take(4).source,'fallback');reaction.reset();
});
function actors(){const c=new ExploreCollision();c.addSurface(-20,20,-20,20,0);const n=new PioLocomotion(new PioCollision(c));n.visible=n.placed=true;n.position.set(0,0,-1.5);n.mode='talk';const p=new Vector3(),space=new PioPersonalSpace(n);return {c,n,p,space};}
test('personal retreat is smooth, respects geometry, preserves guide destination and stops with hysteresis',()=>{
 const {n,p,space}=actors();n.guideTo(new Vector3(0,0,-8));const goal=n.destination.clone();
 for(let i=0;i<80;i++){const previous=n.position.clone();space.update(1/30,p);assert.ok(n.position.distanceTo(previous)<=4.2/30+.001);assert.ok(n.collision.clear(n.position));}
 assert.ok(n.position.distanceTo(p)>=1.9);assert.ok(n.position.distanceTo(p)<2.1);assert.deepEqual(n.destination,goal);
 const stopped=n.position.clone();for(let i=0;i<20;i++)space.update(1/30,p);assert.deepEqual(n.position,stopped);
});
test('player cannot step over sprite, can escape an overlap; walls and other floors do not create invisible personal barriers',()=>{
 const {c,n,p,space}=actors();space.update(1/30,p,{blocked:true});
 const original=c.meshes;for(let i=0;i<80;i++){try{c.meshes=[...original,space.obstacle];c.move(p,0,-.05);}finally{c.meshes=original;}space.update(1/30,p,{blocked:true});}
 assert.ok(n.position.distanceTo(p)>=PIO_SPACE.minimum-.001);c.meshes=original;
 assert.equal(space.obstacle.intersects(n.position.x,3,n.position.z),false);
 p.copy(n.position).add(new Vector3(.6,0,0));space.update(1/30,p,{blocked:true});
 assert.equal(space.obstacle.intersects(p.x+.1,p.y,p.z),false);
 assert.equal(space.obstacle.intersects(p.x-.1,p.y,p.z),true);
 const b=actors();b.c.addBox(new Vector3(-10,0,-.9),new Vector3(10,3,-.7));b.space.update(1/30,b.p);assert.equal(b.space.lineClear,false);assert.equal(b.space.obstacle.intersects(0,0,-1),false);
});
