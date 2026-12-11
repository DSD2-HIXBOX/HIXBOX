import fs from 'node:fs';import zlib from 'node:zlib';import crypto from 'node:crypto';
function glb(file){const b=fs.readFileSync(file),n=b.readUInt32LE(12);return {g:JSON.parse(b.subarray(20,20+n)),bin:b.subarray(28+n)};}
const before=glb(process.argv[2]),after=glb('public/models/explore/render.glb'),assert=(ok,label)=>{if(!ok)throw Error(label);},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
assert(eq(before.g.nodes,after.g.nodes),'nodes/transforms');assert(eq(before.g.scenes,after.g.scenes),'scenes');assert(eq(before.g.materials,after.g.materials),'materials');
function view(s,i){const v=s.g.bufferViews[i],e=v.extensions?.EXT_meshopt_compression;return {bytes:s.bin.subarray(e?.byteOffset??v.byteOffset??0,(e?.byteOffset??v.byteOffset??0)+(e?.byteLength??v.byteLength)),format:e?{...e,byteOffset:0}:null};}
function sameAccessor(a,b){const x=before.g.accessors[a],y=after.g.accessors[b],v=view(before,x.bufferView),w=view(after,y.bufferView);return eq({...x,bufferView:0},{...y,bufferView:0})&&eq(v.format,w.format)&&v.bytes.equals(w.bytes);}
let attributes=0,primitives=0;
for(let i=0;i<before.g.meshes.length;i++){const m=before.g.meshes[i],n=after.g.meshes[i];assert(m.primitives.length===n.primitives.length,'primitive count');for(let k=0;k<m.primitives.length;k++){const a=m.primitives[k],b=n.primitives[k];assert(eq({...a,attributes:null,indices:null},{...b,attributes:null,indices:null}),'primitive material/mode');for(const key of Object.keys(a.attributes)){assert(sameAccessor(a.attributes[key],b.attributes[key]),'attribute '+i+key);attributes++;}assert(sameAccessor(a.indices,b.indices),'indices '+i);primitives++;}}
for(let i=0;i<before.g.images.length;i++)assert(view(before,before.g.images[i].bufferView).bytes.equals(view(after,after.g.images[i].bufferView).bytes),'image '+i);
const decoded=zlib.gunzipSync(fs.readFileSync('public/models/explore/render.glb.gz'));assert(decoded.equals(fs.readFileSync('public/models/explore/render.glb')),'transport integrity');
const result={primitives,attributes,nodesUnchanged:true,materialsUnchanged:true,imageCount:before.g.images.length,imageBytesIdentical:true,geometryBytesIdentical:true,triangleOrderIdentical:true,transportRoundTrip:true};
fs.writeFileSync('docs/earthquake/performance/asset-verification.json',JSON.stringify(result,null,2));console.log(result);
