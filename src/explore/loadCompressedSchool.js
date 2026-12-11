export async function loadCompressedSchool(loader,base,progress){
 const response=await fetch(base+'render.glb.gz');if(!response.ok)throw Error('학교 모델 압축 파일을 읽지 못했습니다.');
 const length=Number(response.headers.get('Content-Length'))||0,reader=response.body.getReader(),chunks=[];let count=0;
 for(;;){const {done,value}=await reader.read();if(done)break;chunks.push(value);count+=value.length;progress('학교 GLB 불러오는 중 · '+(length?Math.min(100,Math.round(count/length*100))+'%':Math.round(count/1048576)+'MB'),5+(length?Math.min(1,count/length)*65:30));}
 const buffer=new Uint8Array(count);let at=0;for(const chunk of chunks){buffer.set(chunk,at);at+=chunk.length;}chunks.length=0;progress('학교 모델 압축 해제 중…',74);
 const decoded=await new Promise((resolve,reject)=>{const worker=new Worker(new URL('./school-gzip.worker.js',import.meta.url),{type:'module'});worker.onmessage=({data})=>{worker.terminate();data.error?reject(Error(data.error)):resolve(data);};worker.onerror=e=>{worker.terminate();reject(Error(e.message));};worker.postMessage(buffer.buffer,[buffer.buffer]);});
 return loader.parseAsync(decoded,base);
}
