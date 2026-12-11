import * as T from 'three';
import {positionSchoolBag} from './SchoolBagPlacement.js';
export const EXTRA_BAGS=Object.freeze([{x:33,z:-5.8},{x:37.1,z:-9}]);
// Copies share the original geometry/materials. No new asset or texture.
export function createEvacuationBags({schoolBag,scene,camera,collision,world}){
 const items=[{id:'bag-0',root:schoolBag.root}];
 for(const [i,p]of EXTRA_BAGS.entries()){const floor=collision.floorAt(p.x,p.z,5.7496);if(floor===null)throw Error('대피용 가방 바닥을 찾지 못했습니다.');const root=positionSchoolBag(schoolBag.model.clone(true),{...p,floor,height:.42});scene.add(root);items.push({id:'bag-'+(i+1),root});}
 for(const item of items){item.root.updateMatrixWorld(true);item.base={position:item.root.position.clone(),quaternion:item.root.quaternion.clone(),scale:item.root.scale.clone()};item.meshes=[];item.root.traverse(o=>{if(o.isMesh)item.meshes.push(o);});world.occluders.push(...item.meshes);world.targets.push(item.root);}
 const held=new T.Group();held.name='대피용 가방 머리 보호';camera.add(held);held.visible=false;
 const artwork=positionSchoolBag(schoolBag.model.clone(true),{floor:0,x:0,z:0,height:.30});const box=new T.Box3().setFromObject(artwork,true);artwork.position.sub(box.getCenter(new T.Vector3()));held.add(artwork);held.rotation.x=Math.PI/2;held.position.set(0,.34,-.42);
 let equipped=null,progress=0;
 function reset(){equipped=null;progress=0;held.visible=false;for(const item of items){item.root.visible=true;item.root.position.copy(item.base.position);item.root.quaternion.copy(item.base.quaternion);item.root.scale.copy(item.base.scale);if(!world.targets.includes(item.root))world.targets.push(item.root);for(const mesh of item.meshes)if(!world.occluders.includes(mesh))world.occluders.push(mesh);}}
 return {items,held,get equipped(){return equipped;},equip(id){if(equipped)return false;const item=items.find(v=>v.id===id);if(!item)return false;equipped=id;item.root.visible=false;world.targets.splice(world.targets.indexOf(item.root),1);world.occluders=world.occluders.filter(o=>!item.meshes.includes(o));return true;},
  release(){equipped=null;progress=0;held.visible=false;},
  update(dt){progress=T.MathUtils.damp(progress,equipped?1:0,8,dt);held.visible=progress>.001;held.position.y=.34+(1-progress)*.25;},reset,
  destroy(){held.removeFromParent();for(const item of items.slice(1))item.root.removeFromParent();}
 };
}
