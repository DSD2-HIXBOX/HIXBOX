import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createEmitter} from '../src/agents/pio/events.js';
import {createBrain} from '../src/agents/pio/PioBrain.js';
import {connectPioCaptions,pioStage,pioAction} from '../src/story/PioUIChannel.js';
import {EarthquakeSession} from '../src/story/EarthquakeSession.js';
import {chat,health} from '../server/pio/pio-api.mjs';
import {createPioServer} from '../server/pio-server.mjs';

test('the nine character PNGs retain every original byte',()=>{
 const paths=fs.readdirSync('public/agents/ppio');assert.equal(paths.length,9);
 for(const name of paths)assert.deepEqual(fs.readFileSync('public/agents/ppio/'+name),fs.readFileSync('agents/ppio/pio-agent/assets/pio/'+name));
});
test('old speech completion cannot erase a newer common UI caption or restart TTS',async()=>{
 const emitter=createEmitter(),media=[],lines=[],playing=[];let shown=null;
 const ui={speak(line,identity){lines.push(line);shown=line.text;const handle=identity.play();media.push(handle);handle.finished.then(()=>{if(shown===line.text)shown=null;});},dismissSpeech(){shown=null;}};
 let sayCount=0;const pio={on:(...args)=>emitter.on(...args),say(){sayCount++;}};
 const bridge=connectPioCaptions({pio,ui,tts:{},setSpeaking:value=>playing.push(value)});
 emitter.emit('subtitle',{id:1,text:'첫 안내'});emitter.emit('subtitle',{id:1,text:'첫 안내'});assert.equal(lines.length,1);emitter.emit('speechstart',{id:1});
 emitter.emit('subtitle',{id:2,text:'새 안내'});emitter.emit('subtitleend',{id:1});await Promise.resolve();
 assert.equal(shown,'새 안내');assert.equal(sayCount,0);assert.equal(playing.at(-1),false);
 emitter.emit('speechstart',{id:2});assert.equal(playing.at(-1),true);
 emitter.emit('speechend',{id:1});assert.equal(playing.at(-1),true);
 emitter.emit('speechend',{id:2});assert.equal(playing.at(-1),false);
 emitter.emit('subtitleend',{id:2});await Promise.resolve();assert.equal(shown,null);
 bridge.destroy();assert.equal(sayCount,0);
});
test('the agent receives actual HIXBOX stages/outcomes and cannot execute returned story commands',async()=>{
 const session=new EarthquakeSession([]);const before=session.snapshot();
 const brain=createBrain({ai:{complete:async()=>({say:'안내만 합니다.',motion:'none',nudges:[],stage:7,mission:'새 미션'})}});
 brain.setStage(pioStage(session.state));const reply=await brain.respond({kind:'child',text:'안녕'});
 assert.equal(reply.stage,undefined);assert.equal(reply.mission,undefined);assert.deepEqual(session.snapshot(),before);
 assert.equal(pioStage(session.state).id,'hixbox-1');assert.equal(pioAction({action:'choose_elevator',result:'incorrect',reason:'forbidden'}).result,'wrong');
});
test('server keeps missing keys unconfigured and actual upstream calls use the configured model',async()=>{
 const messages=[{role:'user',content:'안녕'}];assert.equal((await chat(messages,{})).status,503);
 assert.equal(health({}).ai,false);assert.equal(health({}).model,'gemini-3.1-flash-lite');
 const original=global.fetch;let request;
 try{global.fetch=async(url,options)=>{request={url,options};return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"say":"안녕","motion":"greet","nudges":[]}' }]}}]})};};
  assert.equal((await chat(messages,{GEMINI_API_KEY:'test-only-secret',PIO_GEMINI_MODEL:'gemini-3.1-flash-lite'})).status,200);
  assert.equal(request.url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent');assert.equal(request.options.headers['x-goog-api-key'],'test-only-secret');
  assert.ok(JSON.parse(request.options.body).systemInstruction.parts[0].text.includes('게임 연결 규칙'));
  assert.ok(!JSON.stringify(health({GEMINI_API_KEY:'test-only-secret'})).includes('test-only-secret'));
 }finally{global.fetch=original;}
});
test('HTTP health is not verified AI, no-key chat fails honestly, and foreign origins are refused',async()=>{
 const server=createPioServer({env:{}});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${server.address().port}`;
 try{const health=await (await fetch(base+'/api/pio/health')).json();assert.equal(health.ai,false);assert.equal(health.connection,'unverified');
  const denied=await fetch(base+'/api/pio/chat',{method:'POST',headers:{Origin:'https://unrelated.example','Content-Type':'application/json'},body:'{}'});assert.equal(denied.status,403);
  const response=await fetch(base+'/api/pio/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:[{role:'user',content:'안녕'}]})});
  assert.equal(response.status,503);assert.equal((await response.json()).code,'no-api-key');
 }finally{await new Promise(resolve=>server.close(resolve));}
});

test('microphone transcripts reach the utterance handler and speech hold rejects self-echo',async()=>{
 const {createListener}=await import('../src/agents/pio/PioListener.js');
 let callbacks,starts=0;const events=[],heard=[];
 const stt={isAvailable:()=>true,start(c){callbacks=c;starts++;},abort(){callbacks.onEnd();}};
 const listener=createListener({stt,emit:(type,event)=>events.push({type,...event}),onUtterance:text=>heard.push(text)});
 assert.equal(listener.enable({mode:'once'}),true);callbacks.onPartial('안');callbacks.onFinal('안녕');callbacks.onEnd();
 assert.deepEqual(heard,['안녕']);assert.equal(listener.enabled,false);assert.equal(listener.active,false);
 assert.ok(events.some(e=>e.type==='transcript'&&e.final===true));
 listener.enable({mode:'continuous'});listener.hold();assert.equal(listener.active,false);
 callbacks.onFinal('삐오 자신의 목소리');assert.deepEqual(heard,['안녕']);
 listener.release();assert.equal(starts,3);listener.disable();assert.equal(listener.enabled,false);
});
