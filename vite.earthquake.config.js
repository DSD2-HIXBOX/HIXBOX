import {defineConfig} from 'vite';
import fs from 'node:fs';import crypto from 'node:crypto';import {brotliCompressSync,constants} from 'node:zlib';
const directory=process.env.EARTHQUAKE_BUILD_DIR||'outputs/earthquake-site/public/earthquake';
export default defineConfig({base:'./',define:{'import.meta.env.VITE_PACKAGED_SCHOOL':JSON.stringify('1'),'import.meta.env.VITE_PIO_API_BASE':JSON.stringify(process.env.PIO_PUBLIC_API_BASE||'/api/pio/'),'import.meta.env.VITE_HOME_URL':JSON.stringify(process.env.SITE_HOME_URL||'/')},build:{outDir:directory,copyPublicDir:false,rollupOptions:{input:'index.html'},chunkSizeWarningLimit:650},worker:{format:'es'},plugins:[{name:'earthquake-only-assets',closeBundle(){
 fs.cpSync('public/agents/ppio',directory+'/agents/ppio',{recursive:true});fs.cpSync('public/audio',directory+'/audio',{recursive:true});
 const target=directory+'/models/explore';fs.mkdirSync(target,{recursive:true});const raw=fs.readFileSync('public/models/explore/render.glb'),packed=brotliCompressSync(raw,{params:{[constants.BROTLI_PARAM_QUALITY]:6}}),parts=[];
 for(let start=0;start<packed.length;start+=20_000_000){const chunk=packed.subarray(start,start+20_000_000),file='model-'+String(parts.length+1).padStart(2,'0')+'.bin';fs.writeFileSync(target+'/'+file,chunk);parts.push({file,bytes:chunk.length});}
 fs.writeFileSync(target+'/model-parts.json',JSON.stringify({encoding:'brotli',modelBytes:raw.length,compressedBytes:packed.length,sha256:crypto.createHash('sha256').update(raw).digest('hex'),parts},null,2));
 for(const file of ['collision.bin.gz','doors.json','navigation.json','elevator.json','earthquake-zones.json','quake-objects.json','route-objects.json','bag.glb','outdoor-support.bin.gz','outdoor-boundary.bin.gz'])fs.copyFileSync('public/models/explore/'+file,target+'/'+file);
 const html=directory+'/index.html';fs.writeFileSync(html,fs.readFileSync(html,'utf8').replace(/<title>.*?<\/title>/,'<title>HIXBOX · 지진 대피 체험</title>'));
}}]});
