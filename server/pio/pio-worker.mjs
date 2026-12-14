import {chat,health,synthesizeSpeech} from './pio-api.mjs';
const jsonResponse=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
export function createPioWorker(){const hits=new Map();return async function(request,env={}){
 const url=new URL(request.url);if(!url.pathname.startsWith('/api/pio/'))return null;
 const origin=request.headers.get('Origin'),allowed=new Set((env.PIO_ALLOWED_ORIGINS||'').split(',').map(v=>v.trim()).filter(Boolean));
 if(origin&&origin!==url.origin&&!allowed.has(origin))return jsonResponse(403,{code:'origin-denied'});
 const send=(status,body)=>{const r=jsonResponse(status,body);if(origin){r.headers.set('Access-Control-Allow-Origin',origin);r.headers.set('Vary','Origin');}return r;};
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin||url.origin,'Vary':'Origin','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'}});
 if(request.method==='GET'&&url.pathname==='/api/pio/health')return send(200,{...health(env),connection:'unverified'});
 if(request.method!=='POST')return send(405,{code:'method-not-allowed'});
 if(!['/api/pio/chat','/api/pio/tts'].includes(url.pathname))return send(404,{code:'not-found'});
 const now=Date.now(),ip=request.headers.get('CF-Connecting-IP')||'anonymous';let record=hits.get(ip);
 if(!record||record.until<=now){if(hits.size>=2048)for(const [key,r] of hits)if(r.until<=now)hits.delete(key);if(hits.size>=2048)return send(429,{code:'rate-limited'});record={until:now+60000,count:0};hits.set(ip,record);}
 if(++record.count>(Number(env.PIO_RATE_LIMIT_PER_MIN)||30))return send(429,{code:'rate-limited'});
 if(Number(request.headers.get('Content-Length'))>100000)return send(413,{code:'body-too-large'});
 let body;try{const reader=request.body?.getReader();if(!reader)return send(400,{code:'bad-request'});let bytes=0,text='';const decoder=new TextDecoder();
 for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>100000){await reader.cancel();return send(413,{code:'body-too-large'});}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();body=JSON.parse(text);
 }catch{return send(400,{code:'bad-request'});}
 try{const out=url.pathname.endsWith('/chat')?await chat(body.messages,env,{signal:request.signal}):await synthesizeSpeech(body.text,body.options,env);return send(out.status,out.body);}catch{return send(500,{code:'server-error'});}
};}
