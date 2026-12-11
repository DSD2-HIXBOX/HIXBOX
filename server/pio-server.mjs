import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chat,health,synthesizeSpeech} from './pio/pio-api.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function createPioServer({env=process.env,site=null}={}){
 const hits=new Map(),allowed=new Set((env.PIO_ALLOWED_ORIGINS||'http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:8080,http://localhost:8080').split(',').map(x=>x.trim()));
 const send=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
 return http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/api/pio/')){
   const origin=req.headers.origin;
   if(origin&&!allowed.has(origin)){send(res,403,{code:'origin-denied',error:'허용되지 않은 요청 출처'});return;}
   if(origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');}
   if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type'});res.end();return;}
   if(req.method==='GET'&&url.pathname==='/api/pio/health'){send(res,200,{...health(env),connection:'unverified'});return;}
   if(req.method!=='POST'){send(res,405,{code:'method-not-allowed'});return;}
   const ip=req.socket.remoteAddress,now=Date.now(),recent=(hits.get(ip)||[]).filter(t=>now-t<60000);hits.set(ip,recent);
   if(recent.length>=(Number(env.PIO_RATE_LIMIT_PER_MIN)||30)){send(res,429,{code:'rate-limited',error:'잠시 뒤 다시 시도하세요.'});return;}recent.push(now);
   const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>100000){send(res,413,{code:'body-too-large'});return;}chunks.push(chunk);}
   let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{send(res,400,{code:'bad-request'});return;}
   const cancellation=new AbortController();res.once('close',()=>{if(!res.writableEnded)cancellation.abort();});
   let out;
   if(url.pathname==='/api/pio/chat')out=await chat(body.messages,env,{signal:cancellation.signal});
   else if(url.pathname==='/api/pio/tts')out=await synthesizeSpeech(body.text,body.options,env);
   else {send(res,404,{code:'not-found'});return;}
   if(!res.destroyed)send(res,out.status,out.body);return;
  }
  if(!site||!['GET','HEAD'].includes(req.method)){send(res,404,{code:'not-found'});return;}
  const base=path.resolve(site),relative=decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname);
  const file=path.resolve(base,'.'+relative);
  if(!file.startsWith(base+path.sep)||relative.split('/').some(s=>s.startsWith('.'))||!fs.existsSync(file)||!fs.statSync(file).isFile()){send(res,404,{code:'not-found'});return;}
  const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.wav':'audio/wav','.glb':'model/gltf-binary'};
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':fs.statSync(file).size,'Cache-Control':'no-cache'});
  if(req.method==='HEAD')res.end();else fs.createReadStream(file).pipe(res);
 }catch{if(!res.headersSent)send(res,500,{code:'server-error',error:'서버 요청 처리 실패'});else res.end();}});
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(fs.existsSync(path.join(ROOT,'.env')))process.loadEnvFile(path.join(ROOT,'.env'));
 const args=process.argv.slice(2),arg=name=>args.includes(name)?args[args.indexOf(name)+1]:null;
 const site=arg('--site')?path.resolve(ROOT,arg('--site')):null,port=Number(arg('--port')||process.env.PIO_PORT)||8787;
 createPioServer({site}).listen(port,'127.0.0.1',()=>console.log(`HIXBOX 삐오 http://127.0.0.1:${port} · AI ${process.env.GEMINI_API_KEY?'키 설정됨 · 실제 응답 미확인':'키 없음 · AI 대화 불가'}`));
}
