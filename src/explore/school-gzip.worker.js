import {gunzipSync} from 'three/addons/libs/fflate.module.js';
self.onmessage=({data})=>{try{const bytes=new Uint8Array(data),decoded=bytes[0]===31&&bytes[1]===139?gunzipSync(bytes):bytes;if(new DataView(decoded.buffer,decoded.byteOffset).getUint32(0,true)!==0x46546c67)throw Error('학교 모델 형식 오류');self.postMessage(decoded.buffer,[decoded.buffer]);}catch(e){self.postMessage({error:e.message});}};
