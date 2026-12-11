import {Vector3} from 'three';
// This module is dynamically imported only in Vite DEV + ?dev=1.
export function installRouteDev({session,preparation,route,reset,rig,camera,pc,collision,agent}){
 const host=document.querySelector('#earthquake-dev');if(!host)return;
 const button=(label,run)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{const scheduler=session.transitionScheduler;session.transitionScheduler=null;try{run();document.activeElement?.blur();}finally{session.transitionScheduler=scheduler;}};host.append(b);};
 const place=(x,z,y=5.7496,yaw=0,pitch=0)=>{if(collision.blocked(x,y,z))return false;rig.position.set(x,y,z);pc.yaw=yaw;pc.pitch=pitch;pc.applyView();pc.keys.clear();return true;};
 button('STEP 05 재실행',()=>{reset();session.start();session.debugQuake(4);preparation.skipBriefing();place(40.4,-2.7);session.finishPreparation({debug:true});agent?.enter();});
 button('STEP 05 안내 건너뛰기',()=>{preparation.interrupt();session.routeBriefed();});
 button('여진 시작',()=>session.startAftershock());
 button('여진 종료로 건너뛰기',()=>session.debugEndAftershock());
 button('대피 제한 30초 경과',()=>session.debugRouteTimeout());
 button('검증 시점: 계단 앞',()=>{if(place(35.9,18.5,5.7496,Math.PI)){agent?.world.reset({resume:true});agent?.world.setSpawnDistance(1);agent?.enter();}});
 button('검증 시점: 엘리베이터 버튼',()=>{place(36.99,10.7,5.7496,Math.PI,-.12);});
 button('검증 시점: 복도 창문',()=>place(41.15,-7.7,5.7496,-Math.PI/2));
 button('STEP 06 준비 상태로 건너뛰기',()=>{if(!session.development)return;if(session.state.route.phase==='descending'&&place(35.9,23.5,2.6996))session.finishDescent();});
}
