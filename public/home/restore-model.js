let restored;
export function restoreHomeModel(){return restored??=(async()=>{
 const base=new URL('./model/',import.meta.url),r=await fetch(new URL('manifest.json',base));if(!r.ok)throw Error('소개 페이지 원본 모델 목록을 읽지 못했습니다.');const manifest=await r.json(),parts=[];
 for(const part of manifest.parts){const response=await fetch(new URL(part.file,base));if(!response.ok)throw Error('소개 페이지 원본 모델 조각을 읽지 못했습니다.');const data=await response.arrayBuffer();if(data.byteLength!==part.bytes)throw Error('소개 페이지 원본 모델 조각 크기가 다릅니다.');parts.push(data);}
 const buffer=await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();if(buffer.byteLength!==manifest.bytes)throw Error('소개 페이지 원본 모델 크기가 다릅니다.');const digest=await crypto.subtle.digest('SHA-256',buffer),hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==manifest.sha256)throw Error('소개 페이지 원본 모델 검증에 실패했습니다.');
 const url=URL.createObjectURL(new Blob([buffer],{type:'model/gltf-binary'}));window.addEventListener('pagehide',()=>URL.revokeObjectURL(url),{once:true});return url;
})();}
