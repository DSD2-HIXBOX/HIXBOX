import test from 'node:test';import assert from 'node:assert/strict';import {EarthquakeBGM,earthquakeMusic} from '../src/story/EarthquakeBGM.js';
const make=()=>{const audio={paused:true,volume:0,currentTime:0,playCalls:0,play(){this.paused=false;this.playCalls++;return Promise.resolve();},pause(){this.paused=true;},removeAttribute(){},load(){}};return audio;};
test('scenario tracks, quake silence, ducking, fade, pause/resume and teardown never duplicate music',()=>{
 const b=new EarthquakeBGM({base:'/',makeAudio:make}),s={started:true,stage:1};b.unlock();b.update(.1,s,{paused:true});b.update(.1,s);for(let i=0;i<10;i++)b.update(.1,s);
 assert.equal(b.current,'intro');assert.equal(b.players.get('intro').audio.playCalls,1);assert.ok(b.players.get('intro').audio.volume>.3);
 for(let i=0;i<10;i++)b.update(.1,s,{speaking:true});assert.ok(b.players.get('intro').audio.volume<.1);
 for(let i=0;i<20;i++)b.update(.1,s);assert.ok(b.players.get('intro').audio.volume>.3);
 b.update(.1,s,{paused:true});assert.ok([...b.players.values()].every(p=>p.audio.paused));b.update(.1,s);assert.equal(b.players.get('intro').audio.playCalls,2);
 s.shaking=true;b.update(.01,s);assert.equal(b.current,null);assert.ok([...b.players.values()].every(p=>p.audio.paused&&p.audio.volume===0));
 s.shaking=false;s.stage=4;for(let i=0;i<10;i++)b.update(.1,s);assert.equal(b.current,'evacuation');
 s.finale={arrived:true};b.update(.1,s);assert.equal(b.diagnostics.playing.length,2);for(let i=0;i<10;i++)b.update(.1,s);assert.deepEqual(b.diagnostics.playing,['success']);
 b.setVolume(0);b.update(.1,s);assert.equal(b.players.get('success').audio.volume,0);
 b.reset();assert.equal(b.current,null);b.destroy();b.destroy();assert.equal(b.players.size,0);
});
test('only safe arrival starts achievement music; aftershock silences evacuation and stale not-started state is silent',()=>{
 assert.equal(earthquakeMusic({started:false,stage:1}),null);assert.equal(earthquakeMusic({started:true,stage:7,finale:{arrived:false}}),'evacuation');assert.equal(earthquakeMusic({started:true,stage:5,route:{aftershock:{phase:'shaking'}}}),null);
});
