import {Vector3} from 'three';
export function installExitDev({session,preparation,exit,reset,rig,camera,pc,collision,agent}){
 const host=document.querySelector('#earthquake-dev');if(!host)return;
 const button=(label,run)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{const scheduler=session.transitionScheduler;session.transitionScheduler=null;try{run();document.activeElement?.blur();}finally{session.transitionScheduler=scheduler;}};host.append(b);};
 const place=(x,z)=>{if(collision.blocked(x,2.6996,z))return false;rig.position.set(x,2.6996,z);pc.yaw=Math.PI/2;pc.pitch=0;pc.keys.clear();pc.applyView();return true;};
 function replay(bag=false){reset();session.start();session.debugQuake(4);preparation.skipBriefing();if(bag)session.equipPreparationBag('bag-0');session.finishPreparation({debug:true});session.routeBriefed();session.startAftershock();session.debugEndAftershock();session.chooseRoute('stairs');session.startDescent();place(35.9,23.5);agent?.world.reset({resume:true});agent?.enter();session.finishDescent();}
 button('STEP 06 재실행',()=>replay());button('STEP 06 재실행 · 가방 유지',()=>replay(true));button('건물 대피 30초 경과',()=>session.debugExitTimeout());
 button('검증 시점: 현관 안쪽 문',()=>place(28.65,23.517));button('검증 시점: 현관 바깥 문',()=>place(26.6,23.517));
 const output=document.createElement('pre');host.append(output);const timer=setInterval(()=>output.textContent=JSON.stringify(exit.diagnostics),1000);window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
}
