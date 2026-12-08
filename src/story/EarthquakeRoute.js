import * as T from 'three';
import {splitQuakeObjects} from './QuakeEffects.js';
import {QuakeCover} from './QuakeCover.js';
import {StairAutoWalk,CENTRAL_STAIRS,stairProgress,PIO_STAIR_EXIT,CENTRAL_APPROACH,atCentralStairs} from './StairAutoWalk.js';
export const ROUTE_LINES=Object.freeze({start:'이제 건물 밖으로 나가야 해! 어떤 길로 내려가는 게 안전할까?',shock:'또 흔들리고 있어! 창문에서 떨어져 몸을 낮추고 머리를 보호해!',elevator:'엘리베이터는 정전이나 고장으로 안에 갇힐 수 있어! 계단을 이용해 안전하게 내려가자!',stairs:'잘했어! 중앙계단으로 내려가자!',descent:'계단을 내려갈 땐 뛰지 말고 난간을 잡으면서 천천히 내려가야 해!',timeout:'서두르더라도 뛰면 위험해! 머리를 보호하며 계단으로 안전하게 대피하자!',window:'유리창이 깨질 수 있어! 창문에서 떨어진 안전한 곳에서 몸을 낮추자!',falling:'물건이 떨어질 수 있어! 낙하물에서 떨어진 안전한 곳으로 이동하자!',bookcase:'책장과 물건이 넘어질 수 있어! 떨어진 안전한 곳에서 몸을 보호하자!',missed:'흔들림이 멈췄어. 여진이 나면 창문과 낙하물에서 떨어져 몸을 낮추고 머리를 보호해야 해!',clear:'흔들림이 멈췄어! 머리를 보호하며 계단으로 이동하자!'});
export async function prepareEarthquakeRoute({world,scene,collision,base,triangleCollider,quake}){
 const response=await fetch(base+'route-objects.json');if(!response.ok)throw Error('계단 상호작용 정보를 읽지 못했습니다.');const assemblies=splitQuakeObjects(world.root,scene,await response.json());world.occluders.push(...assemblies.flatMap(b=>b.parts));const stairs=assemblies.filter(b=>b.kind==='stairs'),windows=assemblies.filter(b=>b.kind==='window');
 const props=quake.bodies.filter(b=>b.kind==='book').slice(0,3).map((b,i)=>{const root=b.root.clone(true);root.name='route-reused-book-'+i;root.visible=false;scene.add(root);return {root,source:b,z:[1.5,8.6,-15][i],delay:i*.35};});
 const gates=[collision.addBox(new T.Vector3(38.4,5.6,-38.25),new T.Vector3(41.6,7.6,-38.05)),collision.addBox(new T.Vector3(36.65,5.6,18.2),new T.Vector3(41.8,7.6,25.5))];gates.forEach(g=>g.enabled=false);
 const safe=new T.Mesh(new T.PlaneGeometry(.8,1.15),new T.MeshBasicMaterial({color:0xeac762,transparent:true,opacity:.38,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));safe.rotation.x=-Math.PI/2;safe.visible=false;safe.name='aftershock-safe-area';scene.add(safe);
 const hit=new T.Mesh(new T.BoxGeometry(.8,.65,1.15),new T.MeshBasicMaterial({colorWrite:false,depthWrite:false}));hit.name='aftershock-safe-interaction';hit.visible=false;scene.add(hit);world.targets.push(hit);world.occluders.push(hit);
 const lowMove=new QuakeCover(collision,triangleCollider),walk=new StairAutoWalk(collision);
 return {bind({session,ui,agent,rig,camera,pc,posture,preparation,notify,interaction}){
  let rising=false,guideGoal=null,descentGuide=false,blockedNotified=false,feedback=false;
  const r=()=>session.state.route,q=()=>r().aftershock;
  const say=(text,after)=>preparation.announce(text,after);
  const elevatorTargets=world.targets.filter(t=>t.userData.interaction?.includes('엘리베이터 호출')&&Math.abs(t.position.y-7.1456)<.6);
  // ElevatorSystem exposes the original landing interaction target by its floor.
  const choices=[...stairs.map(b=>({target:b.root,group:b,isSelectable:()=>r().phase==='selecting'&&q().phase!=='shaking'})),...elevatorTargets.map(target=>({target,group:target,isSelectable:()=>r().phase==='selecting'&&q().phase!=='shaking'})),{target:hit,group:hit,isSelectable:()=>q().phase==='shaking'&&!q().sheltered}];
  for(const object of [...windows.map(b=>b.root),...props.map(b=>b.root)]){object.userData.routeRisk=windows.some(b=>b.root===object)?'window':'falling';object.userData.interaction='여진 위험 위치';object.userData.interactionLabel=()=>object.userData.routeRisk==='window'?'E · 창문 근처 선택':'E · 낙하물 근처 선택';object.userData.canInteract=()=>q().phase==='shaking'&&!q().sheltered&&!q().moving&&!feedback;object.userData.onInteract=()=>session.routeSafetyChoice(object.userData.routeRisk);world.targets.push(object);choices.push({target:object,group:object,isSelectable:()=>q().phase==='shaking'&&!q().sheltered});}for(const p of props)p.root.traverse(o=>{if(o.isMesh)world.occluders.push(o);});
  hit.userData.interaction='여진 안전 영역';hit.userData.interactionLabel=()=> 'E · 몸을 낮추고 머리 보호하기';hit.userData.canInteract=()=>q().phase==='shaking'&&!q().sheltered&&!q().moving;hit.userData.onInteract=()=>session.routeSafetyChoice('safe');
  function inside(){return Math.abs(rig.position.x-safe.position.x)<.4&&Math.abs(rig.position.z-safe.position.z)<.575;}
  function clearSight(){const origin=camera.getWorldPosition(new T.Vector3()),goal=hit.position.clone(),direction=goal.sub(origin),distance=direction.length();if(distance>2.5)return false;const ray=new T.Raycaster(origin,direction.normalize(),0,Math.max(0,distance-.05));return !ray.intersectObjects(world.occluders,false).some(h=>h.object!==hit&&!world.ignoreOccluderHit?.(h)&&!(h.object.material?.transparent&&h.object.material.opacity<.3));}
  function placeSafe(){const z=T.MathUtils.clamp(rig.position.z,-35,15);let chosen=null;for(const dz of[0,-1.5,1.5,-3,3]){const p=new T.Vector3(40.15,5.7496,z+dz);if(props.some(b=>Math.hypot(p.x-39.05,p.z-b.z)<1.3))continue;if(!collision.blocked(p.x,p.y,p.z)&&collision.floorAt(p.x,p.z,p.y)!==null){chosen=p;break;}}if(!chosen){notify('안전 영역의 바닥을 확인하지 못했습니다. 흔들림 종료까지 머리를 보호하세요.');return;}safe.position.copy(chosen);safe.position.y+=.025;hit.position.copy(chosen).add(new T.Vector3(0,.325,0));safe.visible=hit.visible=true;}
  const previousPrimary=pc.onPrimary;pc.onPrimary=()=>{if(['stairs-briefing','descending'].includes(r().phase))return true;if(q().phase==='shaking'){if(q().sheltered||q().moving)return true;const target=interaction.fromCamera(camera);if(target?.userData.routeRisk){if(target.userData.canInteract())target.userData.onInteract();return true;}if(inside()||safe.visible&&clearSight()){session.routeSafetyChoice('safe');return true;}return true;}return previousPrimary?.()??false;};
  function reset(){pc.movementLocked=false;lowMove.reset();walk.reset();safe.visible=hit.visible=false;props.forEach(p=>p.root.visible=false);gates.forEach(g=>g.enabled=false);rising=false;guideGoal=null;descentGuide=false;blockedNotified=false;feedback=false;pc.viewLocked=false;agent?.world.setMovementHold(false);agent?.world.setWalkWhileSpeaking?.(false);}
  const off=session.subscribe(({event,state})=>{
   if(['session_restarted','quake_debug_restart'].includes(event.type))reset();
   if(event.type==='route_started'){agent?.setConversationEnabled(false);ui.mission({number:3,title:'안전한 대피 경로 찾기',goal:'건물 밖으로 나갈 수 있는 안전한 대피 경로를 선택하세요.'});say(ROUTE_LINES.start,()=>session.routeBriefed());}
   if(event.type==='aftershock_started'){preparation.interrupt();feedback=false;agent?.beginEmergency();agent?.world.setMode('idle');agent?.pio.playAnimation('warn').catch(()=>{});placeSafe();ui.warning('여진 발생 · 창문에서 떨어져 머리를 보호하세요');quake.effects.alert();say(ROUTE_LINES.shock);}
   if(event.type==='aftershock_cover_requested'){posture.crouched=true;if(inside())session.secureAftershock();else lowMove.begin(rig.position,{id:'corridor-safe',min:[safe.position.x-.25,5.7,safe.position.z-.4],max:[safe.position.x+.25,6.5,safe.position.z+.4]});}
   if(event.type==='aftershock_wrong'){if(!feedback){preparation.interrupt();feedback=true;say(ROUTE_LINES[event.kind]??ROUTE_LINES.falling,()=>feedback=false);}}
   if(event.type==='aftershock_ended'){lowMove.reset();safe.visible=hit.visible=false;rising=posture.crouched;preparation.interrupt();agent?.endEmergency();agent?.setConversationEnabled(false);ui.warning(null);say(q().outcome==='completed'?ROUTE_LINES.clear:ROUTE_LINES.missed);guideGoal=null;}
   if(event.type==='route_elevator_wrong'&&!feedback){feedback=true;say(ROUTE_LINES.elevator,()=>feedback=false);}
   if(event.type==='route_timeout')say(ROUTE_LINES.timeout);
   if(event.type==='route_stairs_selected'){preparation.interrupt();agent?.world.setMovementHold(false);say(ROUTE_LINES.stairs,()=>session.startDescent());}
   if(event.type==='route_descent_started'){agent?.world.setWalkWhileSpeaking?.(true);walk.begin();descentGuide=false;blockedNotified=false;}
   if(event.type==='route_descent_guidance')say(ROUTE_LINES.descent);
   if(event.type==='route_completed'){agent?.world.setWalkWhileSpeaking?.(false);ui.completeMission();pc.viewLocked=false;agent?.world.setMovementHold(false);agent?.world.setMode('lead');}
  });
  function guide(){if(!agent||!r().introDone||preparation.awaitingCorridorJoin)return;const nav=agent.world.nav,goal=new T.Vector3(35.9,5.7496,19.5),distance=nav.position.distanceTo(rig.position);const approaching=rig.position.z<8?nav.position.z>rig.position.z+.6:nav.position.z>rig.position.z+.6||nav.position.x<rig.position.x-.6;if(distance>2.2&&approaching){agent.world.setMovementHold(true);return;}agent.world.setMovementHold(false);if(!guideGoal){guideGoal=goal;agent.world.guideTo(goal,{waypoints:CENTRAL_APPROACH});}}
  const api={choices,walk,lowMove,get lowProfile(){return q().phase==='shaking'&&(q().moving||q().sheltered);},get lockedCrouch(){return api.lowProfile;},get smoothCamera(){return api.lowProfile||rising||r().phase==='descending';},get hint(){return api.lowProfile?'머리를 보호하며 기다리는 중…':q().phase==='shaking'&&safe.visible&&!interaction.current?.userData.routeRisk&&clearSight()?'몸을 낮추고 머리 보호하기':null;},get movementCollision(){return api.lowProfile?lowMove.collision:null;},
   update(dt,active){const state=r(),shock=q();gates.forEach((g,i)=>g.enabled=state.phase!=='inactive'&&state.phase!=='complete'&&(i===0||state.phase!=='descending'));if(!active||state.phase==='inactive')return;
    props.forEach(p=>{p.root.visible=true;const age=Math.max(0,state.visualElapsed-p.delay),t=Math.min(1,age/1.3);p.root.rotation.set(-Math.PI/2*t,0,.2*t);const size=p.source.box.getSize(new T.Vector3()),m=new T.Matrix4().makeRotationFromEuler(p.root.rotation).elements,half=(Math.abs(m[1])*size.x+Math.abs(m[5])*size.y+Math.abs(m[9])*size.z)/2;p.root.position.set(39.05,5.7496+half+.006+1.5*(1-t)*(1-t),p.z);});
    pc.movementLocked=shock.moving||shock.sheltered&&shock.phase==='shaking'||['stairs-briefing','descending'].includes(state.phase);pc.viewLocked=state.phase==='descending';
    if(shock.moving){lowMove.update(dt,rig.position);if(lowMove.status==='secured')session.secureAftershock();else if(lowMove.status==='unreachable'){session.cancelAftershockCover();posture.crouched=false;notify('안전 영역으로 가는 길이 막혀 있어요. 가까이 이동해 다시 선택하세요.');}}
    if(rising&&collision.setHeight(rig.position,1.7)){posture.crouched=false;if(Math.abs(camera.position.y-1.6)<.03)rising=false;}
    if(state.phase==='selecting'&&shock.phase!=='shaking'){guide();if(state.introDone&&shock.phase==='ended'&&atCentralStairs(rig.position))session.chooseRoute('stairs');}
    if(state.phase==='descending'){
     const nav=agent?.world.nav;if(nav&&!descentGuide){agent.world.guideTo(new T.Vector3(...PIO_STAIR_EXIT),{waypoints:CENTRAL_STAIRS});descentGuide=true;}
     // Pace through both flights by route progress, not Euclidean distance
     // (the two adjacent flights are close but a storey apart).
     const gap=nav?stairProgress(nav.position)-stairProgress(rig.position):2;agent?.world.setMovementHold(gap>2.1);walk.update(dt,rig.position,{hold:!!nav&&gap<.8,companion:nav?.position});
     if(rig.position.x>36.75&&rig.position.y<5.72)session.announceDescent();
     const point=new T.Vector3(...CENTRAL_STAIRS[Math.min(walk.index,CENTRAL_STAIRS.length-1)]),d=point.sub(rig.position),yaw=Math.atan2(-d.x,-d.z);pc.yaw+=Math.atan2(Math.sin(yaw-pc.yaw),Math.cos(yaw-pc.yaw))*Math.min(1,dt*3);pc.pitch=T.MathUtils.damp(pc.pitch,-.16,3,dt);pc.applyView();
     if(walk.status==='arrived')session.finishDescent();if(walk.status==='blocked'&&!blockedNotified){blockedNotified=true;notify('계단 경로에 장애물이 있어 자동 이동을 멈췄습니다. 장애물을 확인해 주세요.');}
    }
   },destroy(){off();reset();pc.onPrimary=previousPrimary;safe.removeFromParent();hit.removeFromParent();safe.geometry.dispose();safe.material.dispose();hit.geometry.dispose();hit.material.dispose();props.forEach(p=>p.root.removeFromParent());}
  };return api;
 }};
}
