import {defineConfig} from 'vite';import fs from 'node:fs';import {gzipSync} from 'node:zlib';import {createHash} from 'node:crypto';
export default defineConfig({base:'./',worker:{format:'es'},plugins:[{name:'main-only-school-preview',closeBundle(){
 const raw=fs.readFileSync('hero-school.glb');if(raw.subarray(0,4).toString()!=='glTF')throw Error('학교 소개 모형의 LFS 원본이 필요합니다.');
 const packed=gzipSync(raw,{level:6}),parts=[];fs.mkdirSync('dist/model',{recursive:true});
 for(let at=0;at<packed.length;at+=20_000_000){const data=packed.subarray(at,at+20_000_000),file='part-'+(parts.length+1)+'.bin';fs.writeFileSync('dist/model/'+file,data);parts.push({file,bytes:data.length});}
 fs.writeFileSync('dist/model/manifest.json',JSON.stringify({bytes:raw.length,compressedBytes:packed.length,sha256:createHash('sha256').update(raw).digest('hex'),encoding:'gzip',parts},null,2));fs.writeFileSync('dist/.nojekyll','');
}}]});
