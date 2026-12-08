import * as T from 'three';
// Development-only navigation shortcut. Never bundled into production.
export function installDoorPreview({common,pc,rig,collision,camera}){
 const button=document.createElement('button');button.textContent='시작 교실 문 확인';
 button.onclick=()=>{const d=common.startDoor;rig.position.set(d.openingCenter.x-1.12,rig.position.y,d.openingCenter.z);pc.yaw=-Math.PI/2;pc.pitch=0;pc.keys.clear();pc.applyView();document.activeElement?.blur();};
 const host=document.querySelector('#earthquake-dev');host?.append(button);
 for(const[kind,label]of[['desk','책상'],['window','창문'],['bookcase','책장']]){const b=document.createElement('button');b.textContent='검증 시점: '+label;b.onclick=()=>{const bodies=common.quake.bodies.filter(v=>v.kind===kind).sort((a,b)=>a.base.distanceTo(rig.position)-b.base.distanceTo(rig.position));const body=bodies[0];if(!body)return;const goal=body.box.getCenter(new T.Vector3());if(kind==='desk')goal.y=body.box.max.y-.02;if(kind==='window')goal.set(30.84,8.12,-3.7);const candidates=[rig.position.clone()];for(let i=0;i<24;i++)candidates.push(new T.Vector3(goal.x+Math.cos(i*Math.PI/12)*1.45,5.7496,goal.z+Math.sin(i*Math.PI/12)*1.45));const p=candidates.find(p=>p.x>31.2&&p.x<38.2&&p.z>-10.3&&p.z<-1.65&&!collision.blocked(p.x,p.y,p.z)&&Math.hypot(p.x-goal.x,p.z-goal.z)<2.1);if(!p)return;rig.position.copy(p);const d=goal.sub(p).sub(new T.Vector3(0,1.6,0));pc.yaw=Math.atan2(-d.x,-d.z);pc.pitch=Math.atan2(d.y,Math.hypot(d.x,d.z));pc.keys.clear();pc.applyView();document.activeElement?.blur();};host?.append(b);}
 const output=document.createElement('pre');host?.append(output);const timer=setInterval(()=>{output.textContent=JSON.stringify(common.quake.diagnostics());},300);window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
}
