export async function loadHeroModel(loader,onProgress){
 const base=new URL('model/',document.baseURI),r=await fetch(new URL('manifest.json',base));if(!r.ok)throw Error('학교 모형 목록을 불러오지 못했습니다.');
 const manifest=await r.json(),parts=[];let total=0;
 for(const p of manifest.parts){const r=await fetch(new URL(p.file,base));if(!r.ok)throw Error('학교 모형 파일 다운로드 실패');const b=new Uint8Array(await r.arrayBuffer());if(b.length!==p.bytes)throw Error('학교 모형 파일 크기 불일치');parts.push(b);total+=b.length;onProgress({loaded:total,total:manifest.compressedBytes});}
 const packed=new Uint8Array(total);let at=0;for(const p of parts){packed.set(p,at);at+=p.length;}parts.length=0;
 const buffer=await new Promise((resolve,reject)=>{const w=new Worker(new URL('./hero-decode.worker.js',import.meta.url),{type:'module'});w.onmessage=({data})=>{w.terminate();data.error?reject(Error(data.error)):resolve(data.buffer);};w.onerror=e=>{w.terminate();reject(Error(e.message));};w.postMessage(packed.buffer,[packed.buffer]);});
 if(buffer.byteLength!==manifest.bytes)throw Error('학교 모형 원본 크기 불일치');
 const digest=await crypto.subtle.digest('SHA-256',buffer),hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==manifest.sha256)throw Error('학교 모형 무결성 확인 실패');
 return loader.parseAsync(buffer,base.href);
}
