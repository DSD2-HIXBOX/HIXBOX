// Lossless GLB payload deduplication. Nodes, meshes, triangle order, accessors,
// materials and image bytes remain unchanged. Original lives in the desktop backup.
import fs from 'node:fs';import crypto from 'node:crypto';import zlib from 'node:zlib';
const path='public/models/explore/render.glb',input=fs.readFileSync(process.argv[2]||path),jsonLength=input.readUInt32LE(12),g=JSON.parse(input.subarray(20,20+jsonLength)),bin=input.subarray(28+jsonLength),chunks=[],known=new Map();let size=0,saved=0;
function add(bytes){const key=crypto.createHash('sha256').update(bytes).digest('hex'),prior=known.get(key);if(prior&&prior.bytes.equals(bytes)){saved+=bytes.length;return prior.offset;}
 const padding=(-size)&3;if(padding){chunks.push(Buffer.alloc(padding));size+=padding;}const offset=size;chunks.push(bytes);size+=bytes.length;known.set(key,{offset,bytes});return offset;
}
for(const v of g.bufferViews){const e=v.extensions?.EXT_meshopt_compression;if(e){const bytes=bin.subarray(e.byteOffset,e.byteOffset+e.byteLength);e.byteOffset=add(bytes);}else{const bytes=bin.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength);v.byteOffset=add(bytes);}}
// Alias identical decoded views/accessors so GLTFLoader also shares CPU/GPU buffers.
const viewMap=new Map(),canonicalViews=g.bufferViews.map((v,i)=>{const e=v.extensions?.EXT_meshopt_compression,key=JSON.stringify(e?{length:v.byteLength,e}:v);if(viewMap.has(key))return viewMap.get(key);viewMap.set(key,i);return i;});
for(const a of g.accessors)if(a.bufferView!==undefined)a.bufferView=canonicalViews[a.bufferView];
for(const im of g.images)if(im.bufferView!==undefined)im.bufferView=canonicalViews[im.bufferView];
const accessorMap=new Map(),canonicalAccessors=g.accessors.map((a,i)=>{const key=JSON.stringify(a);if(accessorMap.has(key))return accessorMap.get(key);accessorMap.set(key,i);return i;});
for(const mesh of g.meshes)for(const pr of mesh.primitives){for(const k of Object.keys(pr.attributes))pr.attributes[k]=canonicalAccessors[pr.attributes[k]];if(pr.indices!==undefined)pr.indices=canonicalAccessors[pr.indices];}
const imageMap=new Map(),canonicalImages=g.images.map((im,i)=>{const key=JSON.stringify(im);if(imageMap.has(key))return imageMap.get(key);imageMap.set(key,i);return i;});
for(const texture of g.textures??[])if(texture.source!==undefined)texture.source=canonicalImages[texture.source];
g.buffers[0].byteLength=size;
let j=Buffer.from(JSON.stringify(g));j=Buffer.concat([j,Buffer.alloc((-j.length)&3,32)]);const b=Buffer.concat([...chunks,Buffer.alloc((-size)&3)]),h=Buffer.alloc(20),bh=Buffer.alloc(8);h.writeUInt32LE(0x46546c67);h.writeUInt32LE(2,4);h.writeUInt32LE(28+j.length+b.length,8);h.writeUInt32LE(j.length,12);h.writeUInt32LE(0x4e4f534a,16);bh.writeUInt32LE(b.length);bh.writeUInt32LE(0x004e4942,4);
const output=Buffer.concat([h,j,bh,b]);fs.writeFileSync(path,output);
const packed=zlib.gzipSync(output,{level:9});if(!zlib.gunzipSync(packed).equals(output))throw Error('gzip round trip failed');fs.writeFileSync(path+'.gz',packed);
const report={originalBytes:input.length,glbBytes:output.length,transportBytes:packed.length,deduplicatedBytes:saved,sharedAccessors:g.accessors.length-accessorMap.size,sharedBufferViews:g.bufferViews.length-viewMap.size,geometryQuantized:false,imageBytesChanged:false,sha256:crypto.createHash('sha256').update(output).digest('hex')};
fs.mkdirSync('docs/earthquake/performance',{recursive:true});fs.writeFileSync('docs/earthquake/performance/asset-compression.json',JSON.stringify(report,null,2));console.log(report);
