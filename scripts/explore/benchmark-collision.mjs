import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import * as T from 'three';
const bytes=fs.readFileSync('public/models/explore/collision.bin'),manifest=JSON.parse(fs.readFileSync('public/models/explore/doors.json')),navigation=JSON.parse(fs.readFileSync('public/models/explore/navigation.json'));const results={};
for(const [label,root] of [['before',process.argv[2]],['after',process.cwd()]]){
 global.gc?.();const {CompactCollider}=await import(pathToFileURL(path.join(root,'src/explore/CompactCollider.js'))),{ExploreCollision}=await import(pathToFileURL(path.join(root,'src/explore/ExploreCollision.js'))),{PioCollision,PioLocomotion}=await import(pathToFileURL(path.join(root,'src/story/PioNavigation.js'))),{DoorSlab}=await import(pathToFileURL(path.join(root,'src/explore/HingedDoors.js')));
 const begin=performance.now(),c=new ExploreCollision(navigation);c.staticCollider=new CompactCollider(new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4));c.meshes.push(c.staticCollider);
 for(const cfg of manifest.doors)for(const l of cfg.leaves){const pivot=new T.Group();pivot.position.fromArray(l.pivot);pivot.updateMatrixWorld(true);c.meshes.push(new DoorSlab(pivot,new T.Box3(new T.Vector3(...l.min),new T.Vector3(...l.max)).translate(pivot.position.clone().negate())));}
 const initMs=performance.now()-begin,p=new T.Vector3(36,5.7496,-4.8),n=new PioLocomotion(new PioCollision(c));n.spawn(p,new T.Vector3(0,0,-1));const start=performance.now();for(let i=0;i<40;i++){n.collision.clear(n.position);n.collision.trace(p,n.position);}
 results[label]={iterations:40,initializationMs:initMs,collisionMs:performance.now()-start,rssMiB:process.memoryUsage().rss/1048576,heapMiB:process.memoryUsage().heapUsed/1048576};console.log(label,results[label]);
}
fs.writeFileSync('docs/earthquake/performance/collision-comparison.json',JSON.stringify(results,null,2));
