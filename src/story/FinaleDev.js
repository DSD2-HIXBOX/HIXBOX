import {Vector3} from 'three';
import {SAFE_GROUND} from './SafeGround.js';
export function installFinaleDev({session,preparation,finale,reset,rig,pc,collision,agent}){
 const host=document.querySelector('#earthquake-dev');if(!host)return;
 const button=(label,run)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{const scheduler=session.transitionScheduler;session.transitionScheduler=null;try{run();document.activeElement?.blur();}finally{session.transitionScheduler=scheduler;}};host.append(b);};
 const place=(x,y,z,yaw=Math.PI/2)=>{if(collision.blocked(x,y,z)||collision.floorAt(x,z,y)===null)return false;rig.position.set(x,y,z);pc.yaw=yaw;pc.pitch=-.1;pc.keys.clear();pc.applyView();return true;};
 button('STEP 07 재실행 · 가방 유지',()=>{reset();session.start();session.debugQuake(4);preparation.skipBriefing();session.equipPreparationBag('bag-0');session.finishPreparation({debug:true});session.routeBriefed();session.startAftershock();session.debugEndAftershock();session.chooseRoute('stairs');session.startDescent();place(24.5,2.6996,23.517);agent?.world.reset({resume:true});agent?.enter();session.finishDescent();session.finishExit('exit-8');});
 button('검증 시점: 안전 구역 앞',()=>{if(session.state.finale.phase==='walking')place(SAFE_GROUND.x+SAFE_GROUND.radius+.6,SAFE_GROUND.y,SAFE_GROUND.z);});
 button('STEP 07 마지막 안내 건너뛰기',()=>{if(session.state.finale.phase==='celebrating'){preparation.interrupt();session.finishFinaleSpeech('completed');}});
 const output=document.createElement('pre');output.id='finale-diagnostics';host.append(output);const timer=setInterval(()=>output.textContent=JSON.stringify(finale.diagnostics),1000);window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
}
