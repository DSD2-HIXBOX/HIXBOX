import test from 'node:test';import assert from 'node:assert/strict';import {AdaptiveResolution} from '../src/explore/AdaptiveResolution.js';import {createListener} from '../src/agents/pio/PioListener.js';import {aiProxy} from '../src/agents/pio/providers/ai-proxy.js';
test('adaptive framebuffer has a lower bound, ignores paused/background samples and avoids frame-by-frame resize',()=>{
 let ratio=1.5,changes=0;const r={getPixelRatio:()=>ratio,setPixelRatio:v=>{ratio=v;changes++;}},a=new AdaptiveResolution(r);
 for(let i=0;i<400;i++)a.update(.04,{active:false});assert.equal(changes,0);for(let i=0;i<300;i++)a.update(.04);assert.equal(ratio,1);assert.equal(changes,2);
});
test('continuous recognition onEnd cannot synchronously restart through phase refresh',()=>{
 let l,cb,starts=0;l=createListener({stt:{start(c){cb=c;starts++;},abort(){}},emit:t=>{if(t==='listening')l.release();},onUtterance:()=>{}});l.enable();cb.onEnd();assert.equal(starts,1);l.disable();
});
test('AI proxy removes abort handlers after each request',async()=>{
 const old=global.fetch;let added=0,removed=0;const c=new AbortController(),add=c.signal.addEventListener.bind(c.signal),remove=c.signal.removeEventListener.bind(c.signal);c.signal.addEventListener=(...a)=>{added++;add(...a);};c.signal.removeEventListener=(...a)=>{removed++;remove(...a);};
 try{global.fetch=async()=>({ok:true,json:async()=>({text:'ok'})});for(let i=0;i<10;i++)assert.equal(await aiProxy().complete({messages:[],signal:c.signal}),'ok');assert.equal(added,10);assert.equal(removed,10);}finally{global.fetch=old;}
});
