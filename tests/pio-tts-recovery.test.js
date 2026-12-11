import test from 'node:test';import assert from 'node:assert/strict';import {ttsBrowser} from '../src/agents/pio/providers/tts-browser.js';import {createSpeech} from '../src/agents/pio/PioSpeech.js';
test('browser voice recovers paused engine, retains Korean voice settings and old events cannot end a newer line',async()=>{
 const old=globalThis.window,spoken=[];const synth={paused:true,getVoices:()=>[{name:'Korean',lang:'ko-KR',localService:true}],cancel(){},resume(){this.paused=false;},pause(){this.paused=true;},speak(u){spoken.push(u);u.onstart();}};
 globalThis.window={speechSynthesis:synth,SpeechSynthesisUtterance:class{constructor(text){this.text=text;}}};
 try{const t=ttsBrowser();t.pause();assert.equal(synth.paused,true);t.resume();const first=t.speak('자기소개');assert.equal(synth.paused,false);assert.equal(spoken[0].voice.name,'Korean');assert.equal(spoken[0].pitch,1.15);const second=t.speak('긴급 안내');spoken[0].onend();assert.equal(t.diagnostics.started,2);spoken[1].onend();await Promise.all([first,second]);assert.equal(t.diagnostics.completed,1);assert.equal(t.diagnostics.failed,0);assert.equal(t.diagnostics.koreanVoices,1);}finally{globalThis.window=old;}
});
test('aborted queued speech never calls provider or cancels the next mandatory line',async()=>{
 let calls=[];const speech=createSpeech({tts:{speak:async text=>calls.push(text),stop(){}},emit(){}});
 const stale=speech.speak('중단된 질문');speech.stop();const fresh=speech.speak('지진이야!');await Promise.all([stale,fresh]);assert.deepEqual(calls,['지진이야!']);
});
test('missing browser events fail honestly and release speech; Korean voices can load after provider construction',async()=>{
 const old=globalThis.window;let list=[];const synth={paused:false,getVoices:()=>list,cancel(){},resume(){this.paused=false;},pause(){this.paused=true;},speak(){}};
 globalThis.window={speechSynthesis:synth,SpeechSynthesisUtterance:class{}};
 try{const t=ttsBrowser();list=[{name:'late Korean',lang:'ko-KR'}];await assert.rejects(t.speak('콜백 없음'),/tts-start-timeout/);assert.equal(t.diagnostics.failed,1);assert.equal(t.diagnostics.started,0);assert.equal(t.diagnostics.koreanVoices,1);}finally{globalThis.window=old;}
});
