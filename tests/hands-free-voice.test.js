import test from 'node:test';import assert from 'node:assert/strict';
import {HandsFreeVoice} from '../src/story/HandsFreeVoice.js';
import {createListener} from '../src/agents/pio/PioListener.js';
test('hands-free starts without V, pauses/resumes, mutes, retries manually and cleans up without starting every frame',()=>{
 let starts=0,stops=0,allowed=true,phase='idle';const mic={enabled:false,listening:false,available:true,enable(o){starts++;this.enabled=true;this.mode=o.mode;},disable(){stops++;this.enabled=false;this.listening=false;},listenOnce(){return this.enable({mode:'once'});}},renders=[];
 const h=new HandsFreeVoice({mic,allowed:()=>allowed,configured:()=>true,phase:()=>phase,render:v=>renders.push(v)});
 for(let i=0;i<500;i++)h.update();assert.equal(starts,1);assert.equal(mic.mode,'continuous');
 mic.listening=true;h.update();assert.equal(h.last,'listening');phase='thinking';h.update();assert.equal(h.last,'thinking');phase='speaking';h.update();assert.equal(h.last,'speaking');
 allowed=false;h.update();assert.equal(mic.enabled,false);allowed=true;h.update();assert.equal(starts,2);
 h.toggle();assert.equal(mic.enabled,false);assert.equal(h.last,'muted');h.toggle();assert.equal(starts,3);
 h.error('mic-denied');h.update();assert.equal(mic.enabled,false);h.manual();assert.equal(mic.mode,'once');assert.equal(h.failed,null);
 h.reset();h.update();assert.equal(mic.mode,'continuous');h.destroy();h.update();assert.equal(mic.enabled,false);assert.ok(stops>0);
});
test('unconfigured or unsupported AI microphone does not repeatedly request access',()=>{
 let count=0;const mic={available:true,enabled:false,enable(){count++;},disable(){this.enabled=false;}};
 const h=new HandsFreeVoice({mic,allowed:()=>true,configured:()=>false,phase:()=> 'idle',render:()=>{}});
 for(let i=0;i<100;i++)h.update();assert.equal(count,0);assert.equal(h.last,'offline');assert.equal(h.manual(),false);h.destroy();
});
test('only final utterance reaches AI once per recognition cycle; speaking aborts and stale callbacks are rejected',async()=>{
 let c,starts=0;const heard=[];const provider={isAvailable:()=>true,start(cb){c=cb;starts++;},abort(){}};
 const l=createListener({stt:provider,emit:()=>{},releaseDelay:30,onUtterance:t=>heard.push(t)});
 l.enable();const old=c;c.onPartial('문');assert.equal(heard.length,0);c.onFinal('문 열어줘');c.onFinal('문 열어줘');assert.deepEqual(heard,['문 열어줘']);
 l.hold();old.onFinal('삐오 소리');old.onEnd();assert.equal(l.active,false);l.release();assert.equal(starts,1);await new Promise(r=>setTimeout(r,45));assert.equal(starts,2);
 l.hold();l.release();l.disable();await new Promise(r=>setTimeout(r,45));assert.equal(starts,2);assert.equal(l.active,false);
});
test('a rejected old provider start cannot disable a later successful recognition session',async()=>{
 let reject;let c;const errors=[];let first=true;const provider={isAvailable:()=>true,start(cb){c=cb;if(first){first=false;return new Promise((_,r)=>reject=r);}},abort(){}};
 const l=createListener({stt:provider,emit:(e,d)=>{if(e==='error')errors.push(d);},onUtterance:()=>{}});
 l.enable();l.hold();l.release();reject({code:'mic-denied'});await Promise.resolve();assert.equal(l.active,true);assert.equal(l.enabled,true);assert.equal(errors.length,0);l.disable();
});

test('synchronous recognition failure backs off instead of recursing through phase refresh',async()=>{
 let starts=0,l;const provider={isAvailable:()=>true,start(){starts++;throw Error('temporary');},abort(){}};
 l=createListener({stt:provider,emit:type=>{if(type==='listening')l.release();},onUtterance:()=>{}});
 l.enable();assert.equal(starts,1);assert.equal(l.active,false);l.disable();
});
