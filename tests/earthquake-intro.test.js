import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {EarthquakeSession} from '../src/story/EarthquakeSession.js';
import {createEarthquakeIntro,INTRO_LINE} from '../src/story/EarthquakeIntro.js';
const pos={x:36,y:5.75,z:-6};
const tick=(s,seconds,active=true)=>{for(let i=0;i<seconds*20;i++)s.update(.05,pos,{active});};
test('INTRO waits for greeting completion; activity and general dialogue cannot reset ten seconds',()=>{
 const s=new EarthquakeSession([],{intro:true});s.beginIntro();tick(s,20);assert.equal(s.state.stage,1);assert.equal(s.state.intro.freeSeconds,0);
 s.introPhase('greeting');s.greetingFinished('stopped');assert.equal(s.state.intro.phase,'greeting');s.greetingFinished('completed');
 tick(s,4);s.action('move');s.action('general_conversation');tick(s,20,false);assert.ok(Math.abs(s.state.intro.freeSeconds-4)<1e-8);tick(s,5.95);assert.equal(s.state.stage,1);tick(s,.05);
 assert.equal(s.state.stage,2);assert.equal(s.state.intro.step02Ready,true);assert.equal(s.state.shaking,false);tick(s,20);assert.equal(s.state.stage,2);assert.equal(s.state.events.filter(e=>e.type==='step02_ready').length,1);
 assert.equal(s.action('door_open').result,'neutral');
});
test('restart resets free time; developer skip guarded; fallback speech records its true result',()=>{
 const s=new EarthquakeSession([],{intro:true,development:true});s.beginIntro();s.introPhase('greeting');s.greetingFinished('no-tts');tick(s,4);s.restartIntro();assert.equal(s.state.intro.phase,'waiting');assert.equal(s.state.intro.freeSeconds,0);assert.equal(s.state.intro.enabled,true);s.finishIntro({debug:true});assert.equal(s.state.intro.step02Ready,true);assert.throws(()=>new EarthquakeSession([],{intro:true}).finishIntro({debug:true}));
});
test('presentation approaches using existing navigation then greets; stale speech cannot advance a restarted run',async()=>{
 const session=new EarthquakeSession([],{intro:true});let resolveSpeech,line,mode;
 const nav={placed:true,position:new Vector3(36,5.75,-8),mode:'lead',moving:false,collision:{floor:()=>5.75}};
 const agent={world:{nav,guideTo:()=>{nav.mode='guide';},setMode:m=>mode=m},enter(){},stop(){},setConversationEnabled(){},say:t=>{line=t;return new Promise(r=>resolveSpeech=r);}};
 const controller=createEarthquakeIntro({session,agent,rig:{position:new Vector3(36,5.75,-6)}});
 controller.update(true);assert.equal(session.state.intro.phase,'approaching');assert.equal(nav.mode,'guide');nav.mode='idle';controller.update(true);assert.equal(mode,'talk');assert.equal(line,INTRO_LINE);
 session.restart();resolveSpeech({reason:'completed'});await Promise.resolve();assert.equal(session.state.intro.phase,'waiting');controller.destroy();
});
