import * as T from 'three';
import {SAFE_GROUND,FIELD_PATH,PIO_ASSEMBLY} from './SafeGround.js';
export const FIELD_GUIDANCE_LINE='건물 근처는 아직 위험해! 나를 따라 운동장 가운데로 이동하자!';
export const FINALE_LINE='잘했어! 안전한 장소까지 무사히 도착했어. 오늘 배운 지진 행동요령을 꼭 기억해!';
export function createEarthquakeFinale({session,scene,ui,agent,preparation,rig}){
 const marker=new T.Mesh(new T.CircleGeometry(SAFE_GROUND.radius,80),new T.MeshBasicMaterial({color:0x8dcaac,transparent:true,opacity:.24,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
 marker.name='earthquake-playground-safe-area';marker.rotation.x=-Math.PI/2;marker.position.set(SAFE_GROUND.x,SAFE_GROUND.y+.02,SAFE_GROUND.z);marker.visible=false;scene.add(marker);
 const rim=new T.Mesh(new T.RingGeometry(SAFE_GROUND.radius-.05,SAFE_GROUND.radius,80),new T.MeshBasicMaterial({color:0xb9ecd1,transparent:true,opacity:.6,depthWrite:false,side:T.DoubleSide}));rim.position.z=.002;marker.add(rim);
 // World-space destination sign: visible above the field from the exit, depth-tested against the school.
 const beacon=new T.Group();beacon.name='earthquake-safe-destination';beacon.position.set(SAFE_GROUND.x,SAFE_GROUND.y,SAFE_GROUND.z);beacon.visible=false;scene.add(beacon);
 const signMaterial=new T.MeshBasicMaterial({color:0xb9ecd1,toneMapped:false,fog:false,transparent:true,opacity:.85,depthWrite:false});
 const beam=new T.Mesh(new T.CylinderGeometry(.055,.055,4.2,12),signMaterial);beam.position.y=2.1;beacon.add(beam);
 const pointer=new T.Mesh(new T.ConeGeometry(.55,.8,4),signMaterial);pointer.rotation.z=Math.PI;pointer.position.y=4.7;beacon.add(pointer);
 const halo=new T.Mesh(new T.TorusGeometry(.75,.065,8,40),signMaterial);halo.rotation.x=-Math.PI/2;halo.position.y=5.3;beacon.add(halo);
 let markerAge=0;
 let waiting=false,generation=0;
 const attempt=fn=>{try{const result=fn();result?.catch?.(()=>{});}catch{ /* Optional voice/animation cannot block authoritative completion. */ }};
 function reset(){generation++;agent?.world.nav.collision.setAssemblySteps?.(false);marker.visible=false;beacon.visible=false;markerAge=0;waiting=false;agent?.world.setWalkWhileSpeaking?.(false);}
 const off=session.subscribeRuntime(({event})=>{
  if(['session_restarted','quake_debug_restart'].includes(event.type))reset();
  if(event.type==='finale_started'){agent?.world.nav.collision.setAssemblySteps?.(true);preparation.interrupt();ui.warning(null);ui.mission({number:5,title:'안전한 장소로 대피하기',goal:'건물에서 떨어진 운동장 안전 구역으로 이동하세요.'});marker.visible=true;beacon.visible=true;waiting=false;agent?.setConversationEnabled(false);agent?.world.setMovementHold(false);agent?.world.setWalkWhileSpeaking?.(true);agent?.world.guideTo(new T.Vector3(...PIO_ASSEMBLY),{waypoints:FIELD_PATH});attempt(()=>preparation.announce(FIELD_GUIDANCE_LINE));}
  if(event.type==='safe_ground_arrived'){const token=generation,run=session.state.runId;waiting=true;beacon.visible=false;attempt(()=>preparation.interrupt());ui.completeMission();preparation.bags.release();attempt(()=>agent?.world.setMovementHold(false));attempt(()=>agent?.world.setWalkWhileSpeaking?.(false));attempt(()=>agent?.world.setMode('talk'));attempt(()=>agent?.pio.playAnimation('bounce'));const done=result=>{if(token===generation&&run===session.state.runId)session.finishFinaleSpeech(result?.reason??'error');};try{Promise.resolve(preparation.announce(FINALE_LINE,done)).catch(()=>done({reason:'error'}));}catch{done({reason:'error'});}}
  if(event.type==='finale_evaluated'){generation++;attempt(()=>preparation.interrupt());ui.hint(null);ui.finish();attempt(()=>agent?.openSafeConversation?.());}
 });
 return {marker,beacon,get diagnostics(){return {waiting,phase:session.state.finale.phase,markerVisible:marker.visible,destinationVisible:beacon.visible,agent:agent?.world.getState()};},update(dt,active){if(active&&beacon.visible){markerAge+=dt;pointer.position.y=4.7+Math.sin(markerAge*2)*.12;}if(!active||session.state.finale.phase!=='walking'||!agent||waiting)return;const nav=agent.world.nav;if(nav.position.distanceTo(new T.Vector3(...PIO_ASSEMBLY))<.2){waiting=true;agent.world.setWalkWhileSpeaking?.(false);agent.world.setMode('idle');}},destroy(){off();reset();marker.removeFromParent();beacon.removeFromParent();for(const o of[marker,rim,beam,pointer,halo])o.geometry.dispose();marker.material.dispose();rim.material.dispose();signMaterial.dispose();}};
}
