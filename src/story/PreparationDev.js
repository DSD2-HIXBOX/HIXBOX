import * as T from 'three';
export function installPreparationDev({session,preparation,reset,rig,camera,pc,collision}){
 const host=document.querySelector('#earthquake-dev');if(!host)return;
 const button=(label,run)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{run();document.activeElement?.blur();};host.append(b);};
 button('STEP 04 재실행',()=>{reset();session.start();session.debugQuake(4);});
 button('STEP 04 안내 건너뛰기',()=>preparation.skipBriefing());
 button('대피 준비 20초 경과',()=>session.debugPreparationTimeout());
 button('STEP 05 준비 상태로 건너뛰기',()=>session.finishPreparation({debug:true}));
 button('검증 시점: 대피 가방',()=>{const bag=preparation.bags.items.filter(i=>i.root.visible).sort((a,b)=>new T.Box3().setFromObject(a.root).getCenter(new T.Vector3()).distanceTo(rig.position)-new T.Box3().setFromObject(b.root).getCenter(new T.Vector3()).distanceTo(rig.position))[0];if(!bag)return;bag.root.updateWorldMatrix(true,true);const goal=new T.Box3().setFromObject(bag.root,true).getCenter(new T.Vector3());const candidates=[rig.position.clone()];for(const radius of[.65,1,1.4])for(let i=0;i<16;i++)candidates.push(new T.Vector3(goal.x+Math.cos(i*Math.PI/8)*radius,5.7496,goal.z+Math.sin(i*Math.PI/8)*radius));const visible=p=>{const origin=p.clone().add(new T.Vector3(0,postureEye(),0)),d=goal.clone().sub(origin),ray=new T.Raycaster(origin,d.clone().normalize(),0,d.length()+.05);const hits=ray.intersectObjects(preparation.occluders(),false);let node=hits[0]?.object;while(node){if(node===bag.root)return true;node=node.parent;}return false;};const p=candidates.find(p=>p.x>31.2&&p.x<38.2&&p.z>-10.3&&p.z<-1.65&&!collision.blocked(p.x,p.y,p.z)&&Math.hypot(p.x-goal.x,p.z-goal.z)<1.6&&visible(p));if(!p)return;rig.position.copy(p);const d=goal.sub(p).sub(new T.Vector3(0,postureEye(),0));pc.yaw=Math.atan2(-d.x,-d.z);pc.pitch=Math.atan2(d.y,Math.hypot(d.x,d.z));pc.keys.clear();pc.applyView();document.activeElement?.blur();});
 const detail=document.createElement('pre');host.append(detail);const timer=setInterval(()=>{const g=preparation.frontGuide;detail.textContent=JSON.stringify({frontDoorGuide:g.phase,door:g.door?.id,open:g.door?.open,progress:g.door?.progress,wait:g.wait?.toArray(),outside:g.outside?.toArray(),...g.diagnostics()});},1000);window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
 const postureEye=()=>camera.position.y;
}
