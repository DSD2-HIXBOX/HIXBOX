import test from 'node:test';
import assert from 'node:assert/strict';
import {EarthquakeSession} from '../src/story/EarthquakeSession.js';
import {missionFor,selectionForStage} from '../src/story/EarthquakeUIBindings.js';
import {createSelectionTargets} from '../src/common-ui/selection-targets.js';

test('actual story transitions supply missions and replace choices without dropping the starting door',()=>{
 const door=motion=>({config:{motion},leaves:[{pivot:{userData:{}}},{pivot:{userData:{}}}]});
 const start=door('slide'),exit=door('hinge'),world={doors:[start,exit]};
 const session=new EarthquakeSession([],{development:true}),frames=[];
 const registry=createSelectionTargets({update:(active,...rest)=>frames.push([...active])});
 registry.setDefaults(start.leaves.map(l=>({target:l.pivot,group:start})));
 session.subscribe(({event,state})=>{if(event.type==='stage_changed')registry.setChoices(selectionForStage(world,state.stage,start));});
 session.setStage(4,{debug:true});assert.equal(missionFor(session.state).number,4);
 session.action('confirm_ready');assert.equal(session.state.stage,5);
 registry.update({ms:16});assert.deepEqual(frames.at(-1),start.leaves.map(l=>l.pivot));
 session.setStage(6,{debug:true});registry.update({ms:16});assert.equal(frames.at(-1).length,4);
 session.setStage(7,{debug:true});registry.update({ms:16});assert.equal(frames.at(-1).length,2);
 assert.equal(session.state.correct.length,1);assert.equal(session.state.incorrect.length,0);
});
