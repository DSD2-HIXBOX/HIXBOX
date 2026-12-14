import {gunzipSync} from 'three/addons/libs/fflate.module.js';
self.onmessage=({data})=>{try{const bytes=gunzipSync(new Uint8Array(data));self.postMessage({buffer:bytes.buffer},[bytes.buffer]);}catch{self.postMessage({error:'학교 모형 압축 해제 실패'});}};
