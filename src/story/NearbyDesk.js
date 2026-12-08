import {Box3,Vector3,Raycaster} from 'three';
export const DESK_REACH=2.2;
// Proximity assistance uses the original desk roots, not visible proxy meshes.
// A wall/another desk in front still occludes selection. Precise crosshair aim
// is unnecessary; authored door/window/bookcase interactions retain priority.
export function nearbyDesk({bodies,player,camera,occluders,ignoreHit=()=>false}){
 const eye=camera.getWorldPosition(new Vector3()),forward=camera.getWorldDirection(new Vector3()).setY(0).normalize();
 const choices=bodies.filter(b=>b.kind==='desk'&&b.root.userData.canInteract?.()).map(b=>{const box=b.box?b.box.clone().translate(b.root.position.clone().sub(b.base)):new Box3().setFromObject(b.root,false),point=box.clampPoint(player,new Vector3());return {b,box,distance:Math.hypot(point.x-player.x,point.z-player.z)};}).filter(v=>v.distance<=DESK_REACH&&Math.abs(v.box.min.y-player.y)<.4).sort((a,b)=>a.distance-b.distance);
 for(const{b,box}of choices){const center=box.getCenter(new Vector3()),direction=center.clone().sub(player).setY(0).normalize();if(forward.dot(direction)<-.25)continue;
  const points=[center.clone().setY(box.max.y-.01),new Vector3(Math.max(box.min.x+.06,Math.min(eye.x,box.max.x-.06)),box.max.y-.01,Math.max(box.min.z+.06,Math.min(eye.z,box.max.z-.06)))];
  for(const point of points){const delta=point.sub(eye),ray=new Raycaster(eye,delta.clone().normalize(),0,delta.length()+.05);const hits=ray.intersectObjects([...b.parts,...occluders],false).filter(h=>!ignoreHit(h)&&!(h.object.material?.transparent&&h.object.material.opacity<.3));let object=hits[0]?.object;while(object){if(object===b.root)return b.root;object=object.parent;}}
 }
 return null;
}
