import {Box3,Matrix4} from 'three';
import {MeshBVH,acceleratedRaycast,CENTER} from 'three-mesh-bvh';
// The complete original geometry stays present. Accelerate the educational route;
// distant meshes first use a cached conservative world box instead of triangle scans.
export async function accelerateSchoolRays(root,{yieldWork=()=>new Promise(requestAnimationFrame),all=false}={}){
 const geometries=new Set(),cache=new WeakMap(),restorations=[];let meshes=0;
 function nearRay(raycaster,hits){
  let c=cache.get(this);if(!c||c.geometry!==this.geometry){c={geometry:this.geometry,box:new Box3(),matrix:new Matrix4(),valid:false};cache.set(this,c);}
  if(!c.valid||!c.matrix.equals(this.matrixWorld)){if(!this.geometry.boundingBox)this.geometry.computeBoundingBox();c.box.copy(this.geometry.boundingBox).applyMatrix4(this.matrixWorld);c.matrix.copy(this.matrixWorld);c.valid=true;}
  if(c.box.distanceToPoint(raycaster.ray.origin)>raycaster.far)return;
  acceleratedRaycast.call(this,raycaster,hits);
 }
 root.updateMatrixWorld(true);
 root.traverse(o=>{if(!o.isMesh||o.isSkinnedMesh||!o.geometry?.attributes.position)return;restorations.push([o,o.raycast]);o.raycast=nearRay;meshes++;
  const g=o.geometry;if(!g.index||g.index.count<1500)return;if(!g.boundingBox)g.computeBoundingBox();const b=g.boundingBox.clone().applyMatrix4(o.matrixWorld);
  if(all||b.max.y>=2.3&&b.min.y<=8.9&&b.max.x>=23&&b.min.x<=43&&b.max.z>=-12&&b.min.z<=26)geometries.add(g);
 });
 let count=0;for(const g of geometries){g.boundsTree=new MeshBVH(g,{indirect:true,strategy:CENTER,maxLeafSize:12});if(++count%12===0)await yieldWork();}
 return {meshes,geometries:geometries.size,dispose(){for(const g of geometries)g.boundsTree=null;for(const [o,raycast]of restorations)o.raycast=raycast;}};
}
