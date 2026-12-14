import test from 'node:test';import assert from 'node:assert/strict';import {createPioWorker} from '../server/pio/pio-worker.mjs';
test('public worker keeps health honest, rejects cross-origin/oversize input and enforces its request limit',async()=>{
 const handle=createPioWorker(),url='https://example.test/api/pio/';let r=await handle(new Request(url+'health'),{});assert.equal((await r.json()).ai,false);
 assert.equal(await handle(new Request('https://example.test/earthquake/index.html'),{}),null);
 r=await handle(new Request(url+'chat',{method:'POST',headers:{Origin:'https://other.test'},body:'{}'}),{});assert.equal(r.status,403);
 r=await handle(new Request(url+'chat',{method:'POST',body:'x'.repeat(100001)}),{});assert.equal(r.status,413);
 const request=()=>new Request(url+'chat',{method:'POST',body:JSON.stringify({messages:[{role:'user',content:'도와줘'}]})});
 const limited=createPioWorker();r=await limited(request(),{PIO_RATE_LIMIT_PER_MIN:1});assert.equal(r.status,503);r=await limited(request(),{PIO_RATE_LIMIT_PER_MIN:1});assert.equal(r.status,429);
});
test('worker delegates real chat format to the existing Gemini implementation without exposing its key',async()=>{
 const old=global.fetch;let key;try{global.fetch=async(_,o)=>{key=o.headers['x-goog-api-key'];assert.equal(o.redirect,'manual');return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({say:'내가 문을 열어줄게!',motion:'none',nudges:[],actions:[{name:'open_exit_door',target:'exit-8'}]})}]}}]})};};
 const r=await createPioWorker()(new Request('https://example.test/api/pio/chat',{method:'POST',body:JSON.stringify({messages:[{role:'user',content:'문 열어줘'}]})}),{GEMINI_API_KEY:'unit-test-key'});const body=await r.json();assert.equal(r.status,200);assert.equal(JSON.parse(body.text).actions[0].target,'exit-8');assert.equal(key,'unit-test-key');assert.ok(!JSON.stringify(body).includes(key));}finally{global.fetch=old;}
});

test('GitHub Pages CORS is enabled only for the configured HTTPS origin including preflight and error responses',async()=>{
 const h=createPioWorker(),origin='https://dsd2-hixbox.github.io',env={PIO_ALLOWED_ORIGINS:origin};
 let r=await h(new Request('https://example.test/api/pio/chat',{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST'}}),env);assert.equal(r.status,204);assert.equal(r.headers.get('Access-Control-Allow-Origin'),origin);
 r=await h(new Request('https://example.test/api/pio/chat',{method:'POST',headers:{Origin:origin},body:JSON.stringify({messages:[{role:'user',content:'안녕'}]})}),env);assert.equal(r.status,503);assert.equal(r.headers.get('Access-Control-Allow-Origin'),origin);
 r=await h(new Request('https://example.test/api/pio/health',{headers:{Origin:'https://evil.test'}}),env);assert.equal(r.status,403);assert.equal(r.headers.get('Access-Control-Allow-Origin'),null);
});
