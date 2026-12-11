import * as T from 'three';
import {createExitObstacles} from './ExitObstacles.js';
import {EXIT_PATH,EXIT_LANES,crossedOuterExit} from './ExitLayout.js';
export const EXIT_LINES=Object.freeze({start:'이제 1층에 도착했어! 주변에 떨어진 물건을 조심하면서 건물 밖으로 나가자!',timeout:'시간이 지나고 있어! 뛰지 말고 떨어진 물건을 피해 천천히 건물 밖으로 대피하자!'});
export function createEarthquakeExit({session,world,scene,collision,quake,ui,agent,preparation,rig}){
 const obstacles=createExitObstacles({scene,world,collision,bodies:quake.bodies}),doors=world.doors.filter(d=>d.config.motion==='hinge'&&Math.abs(d.floor-2.6956)<.1),pairs=EXIT_LANES.map(l=>({...l,innerDoor:doors.find(d=>d.id===l.inner),outerDoor:doors.find(d=>d.id===l.outer)})).filter(l=>l.innerDoor&&l.outerDoor);
 if(!pairs.length)throw Error('원본 1층 이중 출입문을 확인하지 못했습니다.');
 let lane=pairs[0],guidePhase='inactive',previous=rig.position.clone(),seenObstacle=new Set();
 const active=()=>session.state.exit.phase==='active',choices=doors.flatMap(d=>d.leaves.map(l=>({target:l.pivot,group:d,isSelectable:active})));
 function guideTo(point,waypoints=[]){if(!agent)return;agent.world.setMovementHold(false);agent.world.setWalkWhileSpeaking?.(true);agent.world.guideTo(new T.Vector3(...point),{waypoints});}
 function wait(){agent?.world.setMode('idle');agent?.world.setWalkWhileSpeaking?.(false);}
 function reset(){obstacles.setVisible(false);guidePhase='inactive';previous.copy(rig.position);seenObstacle.clear();agent?.world.setMovementHold(false);agent?.world.setWalkWhileSpeaking?.(false);}
 const actions=[];for(const d of doors)for(const leaf of d.leaves){const target=leaf.pivot,old=target.userData.onInteract;target.userData.onInteract=(...args)=>{const before=d.open;old?.(...args);if(active()&&before!==d.open)session.exitDoorAction(d.id,d.open);};actions.push({target,old});}
 const off=session.subscribeRuntime(({event})=>{
  if(['session_restarted','quake_debug_restart'].includes(event.type))reset();
  if(event.type==='exit_started'){preparation.interrupt();previous.copy(rig.position);seenObstacle.clear();obstacles.setVisible(true);ui.warning(null);ui.mission({number:4,title:'학교 건물 밖으로 대피하기',goal:'주변의 위험 요소를 조심하며 출구로 이동하세요.'});agent?.setConversationEnabled(false);preparation.announce(EXIT_LINES.start);lane=pairs[0];guidePhase='to-inner';guideTo([28.55,2.6996,lane.z+.7],EXIT_PATH);}
  if(event.type==='exit_timeout')preparation.announce(EXIT_LINES.timeout);
  if(event.type==='exit_completed'){guidePhase='complete';ui.completeMission();}
 });
 function updateGuide(){if(!agent)return;const nav=agent.world.nav;
  // Honour the alternate original west doorway if the player opens that lane.
  if(['to-inner','inner-wait'].includes(guidePhase)){const alternative=pairs.find(p=>p!==lane&&p.innerDoor.open&&rig.position.x<29&&Math.abs(rig.position.z-p.z)<1);if(alternative){lane=alternative;guidePhase='to-inner';guideTo([28.55,2.6996,lane.z+.7]);}}
  if(guidePhase==='to-inner'&&nav.position.distanceTo(new T.Vector3(28.55,2.6996,lane.z+.7))<.16){guidePhase='inner-wait';wait();}
  if(['to-inner','inner-wait'].includes(guidePhase)&&lane.innerDoor.open&&lane.innerDoor.progress>.97){guidePhase='to-vestibule';guideTo([26.6,2.6996,lane.z+.7]);}
  if(guidePhase==='to-vestibule'&&nav.position.distanceTo(new T.Vector3(26.6,2.6996,lane.z+.7))<.16){guidePhase='outer-wait';wait();}
  if(['to-vestibule','outer-wait'].includes(guidePhase)&&lane.outerDoor.open&&lane.outerDoor.progress>.97){guidePhase='outside';guideTo([24.5,2.6996,lane.z]);}
  if(guidePhase==='outside'&&nav.position.x<25.45){guidePhase='joined';agent.world.setWalkWhileSpeaking?.(false);agent.world.setMode('lead');}
 }
 return {choices,obstacles,agentAction(name){if(!active()||session.state.shaking)return false;if(name==='wait_near_exit'){if(agent.world.nav.position.distanceTo(new T.Vector3(28.55,2.6996,lane.z+.7))>3.5)return false;wait();return true;}if(name==='guide_to_exit'){if(['inactive','complete'].includes(guidePhase))return false;guideTo(guidePhase==='outer-wait'||guidePhase==='to-vestibule'?[26.6,2.6996,lane.z+.7]:guidePhase==='outside'?[24.5,2.6996,lane.z]:[28.55,2.6996,lane.z+.7]);return true;}return false;},get diagnostics(){return {guide:guidePhase,lane:lane.inner,innerOpen:lane.innerDoor.open,innerProgress:lane.innerDoor.progress,outerOpen:lane.outerDoor.open,outerProgress:lane.outerDoor.progress,agent:agent?.world.getState()};},
  update(dt,running){if(!running||!active())return;updateGuide();if(active()){const crossed=crossedOuterExit(previous,rig.position,doors);if(crossed)session.finishExit(crossed);for(const item of obstacles.items){if(item.box.distanceToPoint(rig.position)<1.8)seenObstacle.add(item.id);if(seenObstacle.has(item.id)&&rig.position.x<item.box.min.x-.3)session.avoidExitObstacle(item.id);}}previous.copy(rig.position);},
  destroy(){off();reset();obstacles.destroy();for(const{target,old}of actions)target.userData.onInteract=old;}
 };
}
