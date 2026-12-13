import test from 'node:test';import assert from 'node:assert/strict';import {Vector3} from 'three';
import {EarthquakeSession} from '../src/story/EarthquakeSession.js';
import {createEarthquakeIntro,INTRO_LINE,INTRO_QUESTION} from '../src/story/EarthquakeIntro.js';
import {INTRO_TIMING} from '../src/story/IntroConversation.js';
const pos=new Vector3(36,5.7496,-4.8),flush=()=>new Promise(r=>setImmediate(r));
const tick=(s,t,active=true)=>{for(let i=0;i<Math.round(t*20);i++)s.update(.05,pos,{active});};
test('clock advances with missing voice callbacks, no answer and no API; extended introduction has a bounded watchdog',()=>{
 const s=new EarthquakeSession([],{intro:true,quake:true});s.beginIntro();tick(s,INTRO_TIMING.maximum+1);
 assert.equal(s.state.quake.phase,'shaking');assert.ok(s.state.intro.elapsed>=10&&s.state.intro.elapsed<=INTRO_TIMING.maximum);
 assert.equal(s.state.intro.freeSeconds,0);assert.equal(s.state.intro.speechResult,'timeout');
 assert.equal(s.state.events.filter(e=>e.type==='step02_ready').length,1);
});
test('pause freezes all INTRO phases; early question completion never starts answer waiting or extends deadline',()=>{
 const s=new EarthquakeSession([],{intro:true});s.beginIntro();s.introPhase('greeting');s.greetingFinished('completed');s.questionFinished('completed');
 tick(s,5);s.action('move');tick(s,60,false);assert.ok(Math.abs(s.state.intro.elapsed-5)<1e-8);assert.equal(s.state.intro.phase,'question');
 tick(s,5.1);assert.equal(s.state.stage,2);assert.equal(s.state.intro.freeSeconds,0);assert.equal(s.introSilencePrompt(),false);
});
test('restart resets the clock and developer skip remains guarded',()=>{
 const s=new EarthquakeSession([],{intro:true,development:true});s.beginIntro();tick(s,4);s.restartIntro();
 assert.equal(s.state.intro.phase,'waiting');assert.equal(s.state.intro.elapsed,0);assert.equal(s.state.intro.questionInterrupted,false);
 s.finishIntro({debug:true});assert.equal(s.state.intro.step02Ready,true);assert.throws(()=>new EarthquakeSession([],{intro:true}).finishIntro({debug:true}));
});
test('approach and greeting remain, question is interrupted without waiting for speech/API/recognition',async()=>{
 const s=new EarthquakeSession([],{intro:true,quake:true}),pending=[],lines=[];let stops=0,mic=0,api=0;
 const nav={placed:true,position:new Vector3(36,5.7496,-7.6),mode:'idle',moving:false,collision:{floor:()=>5.7496}};
 const agent={world:{nav,guideTo(){nav.mode='guide';},setMode(m){nav.mode=m;}},enter(){},stop(){stops++;},setConversationEnabled(){},
  say(text,o){lines.push({text,o});return new Promise(r=>pending.push(r));},startIntroConversation(){mic++;},promptIntro(){api++;}};
 const c=createEarthquakeIntro({session:s,agent,rig:{position:pos}});c.update(true);nav.mode='idle';c.update(true);
 assert.equal(lines[0].text,INTRO_LINE);assert.equal(lines[0].o.motion,'greet');
 tick(s,6);pending.shift()({reason:'completed'});await flush();c.update(true);assert.equal(lines[1].text,INTRO_QUESTION);
 for(let i=0;i<200&&!s.state.shaking;i++){s.update(.05,pos);c.update(true);}
 assert.ok(s.state.intro.elapsed>=INTRO_TIMING.minimum&&s.state.intro.elapsed<=INTRO_TIMING.maximum);
 assert.ok(s.state.intro.questionInterrupted);assert.ok(stops>0);assert.equal(mic,0);assert.equal(api,0);
 pending.shift()({reason:'stopped'});await flush();assert.equal(s.state.stage,2);c.destroy();
});
test('late speech completion from an old run cannot restart or advance the next INTRO',async()=>{
 const s=new EarthquakeSession([],{intro:true});let finish;
 const nav={placed:true,position:pos.clone(),mode:'idle',moving:false,collision:{floor:()=>5.7496}};
 const agent={world:{nav,guideTo(){nav.mode='idle';},setMode(){}},enter(){},stop(){},setConversationEnabled(){},say:()=>new Promise(r=>finish=r)};
 const c=createEarthquakeIntro({session:s,agent,rig:{position:pos}});c.update(true);c.update(true);s.restart();finish({reason:'completed'});await flush();assert.equal(s.state.intro.phase,'waiting');c.destroy();
});
