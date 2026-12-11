import {StorySpeechLedger} from './StorySpeechLedger.js';
import {DeskExit} from './DeskExit.js';
import {classroomFrontDoor,createFrontDoorGuide} from './FrontDoorGuide.js';
import * as T from 'three';
import {HeadProtection} from './HeadProtection.js';
import {createEvacuationBags} from './EvacuationBags.js';
export const PREPARATION_LINES=Object.freeze({
 start:'흔들림이 멈췄어! 가까이에 가방이 있다면 머리를 보호하고 밖으로 대피하자!',
 bag:'잘했어! 머리를 보호하면서 교실 밖으로 나가자!',
 arms:'가방이 없다면 팔로 머리를 보호하고 이동하자!',
 timeout:'더 이상 지체하면 안 돼! 머리를 보호하고 안전하게 대피하자!',
 corridor:'잘했어! 이제 건물 밖으로 안전하게 대피하자!'
});
export function preparationGuideMode(position,player,goal,mode){const distance=position.distanceTo(player);if(distance>2.2){const behind=position.clone().sub(player).dot(goal.clone().sub(player))<0;return behind?'lead':'idle';}if(distance<1.8&&position.distanceTo(goal)>.25&&mode!=='guide')return 'guide';return null;}
export function createEarthquakePreparation({session,ui,agent,rig,camera,pc,posture,smoothEye,collision,world,scene,schoolBag,quake,notify}){
 const bags=createEvacuationBags({schoolBag,scene,camera,collision,world}),hands=new HeadProtection(camera);
 const announcementSpeech=new StorySpeechLedger();
 let pendingAnnouncements=0;
 let deskExit=null;
 let generation=0,chain=Promise.resolve(),trail=[],riseAge=0,guideDoor=null,previousPlayer=rig.position.clone();
 const phase=()=>session.state.preparation.phase;
 const doorLocked=()=>session.state.route?.aftershock.phase==='shaking'||['await-rise','rising'].includes(phase())||phase()==='briefing'&&session.state.preparation.requiresRise;
 function announce(text,after){return announcementSpeech.run(session.state.stage,text,()=>queueAnnouncement(text,after));}
 function queueAnnouncement(text,after){const token=generation;pendingAnnouncements++;chain=chain.catch(()=>{}).then(async()=>{if(token!==generation)return;const result=agent?await agent.say(text):await new Promise(resolve=>{ui.speak({text,timeoutMs:Math.max(1800,text.length*90)});const started=performance.now();let age=0,last=started;const poll=()=>{const now=performance.now();if(!ui.paused)age+=now-last;last=now;if(token!==generation)return resolve({reason:'stopped'});if(age>=Math.max(1800,text.length*90))resolve({reason:'no-tts'});else setTimeout(poll,50);};poll();});if(token===generation)after?.(result);}).finally(()=>{if(token===generation)pendingAnnouncements=Math.max(0,pendingAnnouncements-1);});return chain;}
 function flush(){pendingAnnouncements=0;generation++;chain=Promise.resolve();agent?.stop();}
 const doors=world.doors.filter(d=>Math.abs(d.config.min[1]-5.75)<.2&&d.config.min[2]>-11&&d.config.max[2]<-1);
 const frontGuide=createFrontDoorGuide({agent,door:classroomFrontDoor(doors),onAutoOpen:d=>session.action('door_open',{target:d.id,source:'pio-auto'})});
 const choices=bags.items.map(item=>{const target=item.root;target.userData.interaction='대피 가방';target.userData.interactionLabel=()=> 'E · 가방으로 머리 보호하기';target.userData.canInteract=()=>phase()==='active'&&!session.state.preparation.bagId;target.userData.onInteract=()=>session.equipPreparationBag(item.id);return {target,group:item,isSelectable:()=>phase()==='active'&&!session.state.preparation.bagId};});
 for(const d of doors)for(const leaf of d.leaves)choices.push({target:leaf.pivot,group:d,isSelectable:()=>['active','complete'].includes(phase())});
 const doorActions=[];for(const d of doors)for(const leaf of d.leaves){const object=leaf.pivot,original=object.userData.onInteract,canInteract=object.userData.canInteract;doorActions.push({object,original,canInteract});object.userData.canInteract=()=>!doorLocked()&&(canInteract?.()??true);object.userData.onInteract=(...args)=>{if(doorLocked())return;if(phase()==='active'&&!session.state.preparation.bagId)session.unbaggedEvacuation();original(...args);};}
 const previousPrimary=pc.onPrimary;pc.onPrimary=()=>{if(['await-rise','rising'].includes(phase())){if(phase()==='await-rise')session.requestRise();return true;}return previousPrimary?.()??false;};
 function reset(){announcementSpeech.reset();frontGuide.reset();flush();bags.reset();hands.reset();trail=[];riseAge=0;deskExit=null;guideDoor=null;pc.movementLocked=false;previousPlayer.copy(rig.position);}
 const off=session.subscribeRuntime(({event,state})=>{
  if(['session_restarted','quake_debug_restart'].includes(event.type))reset();
  if(event.type==='preparation_started'){flush();ui.warning(null);ui.mission(null);agent?.setConversationEnabled(false);if(state.preparation.requiresRise)posture.crouched=true;frontGuide.begin();announce(PREPARATION_LINES.start,result=>session.preparationBriefed(result?.reason));}
  if(event.type==='rise_requested'){riseAge=0;deskExit=new DeskExit(collision,quake.cover.collision);deskExit.begin(rig.position,quake.cover);}
  if(event.type==='preparation_active'){ui.mission({number:2,title:'안전하게 교실 밖으로 대피하기',goal:'가까운 가방이나 팔로 머리를 보호하며 교실 밖으로 이동하세요.'});guideDoor=null;}
  if(event.type==='bag_equipped'){if(bags.equip(event.bagId))announce(PREPARATION_LINES.bag);}
  if(event.type==='unbagged_evacuation')announce(PREPARATION_LINES.arms);
  if(event.type==='preparation_timeout')announce(PREPARATION_LINES.timeout);
  if(event.type==='preparation_completed'){ui.completeMission();announce(PREPARATION_LINES.corridor);}
 });
 function standClear(){return collision.setHeight(rig.position,1.7);}
 function rise(dt){riseAge+=dt;
  if(!deskExit){deskExit=new DeskExit(collision,quake.cover.collision);deskExit.begin(rig.position,quake.cover);}
  deskExit.update(dt,rig.position);
  if(deskExit.status==='clear'&&standClear()){posture.crouched=false;if(Math.abs(smoothEye.height-1.6)<.025){smoothEye.height=1.6;pc.movementLocked=false;session.finishRise();deskExit=null;}return;}
  if(deskExit.status==='blocked'||riseAge>20){deskExit=null;session.riseBlocked();notify('일어날 수 있는 공간을 찾지 못했어요. E키로 다시 확인하세요.');}
 }

 const api={bags,choices,get speaking(){return pendingAnnouncements>0;},frontGuide,get awaitingCorridorJoin(){return frontGuide.awaitingJoin;},announce,interrupt:flush,occluders:()=>world.occluders,get hint(){return phase()==='await-rise'?'책상 아래에서 일어나기':null;},get lockedCrouch(){return ['briefing','await-rise','rising'].includes(phase())&&session.state.preparation.requiresRise;},get smoothCamera(){return phase()==='rising';},
  update(dt,active){if(!active)return;const p=session.state.preparation;if(p.phase==='inactive')return;pc.movementLocked=['await-rise','rising'].includes(p.phase)||p.phase==='briefing'&&p.requiresRise;if(p.phase==='rising')rise(dt);
   const protect=['active','complete'].includes(p.phase)&&!session.state.finale?.arrived;hands.update(dt,protect,false,null,!!p.bagId,true);bags.update(dt);
   frontGuide.update(p.phase,rig.position,{blocked:session.state.shaking||session.state.route?.aftershock.phase==='shaking',mayOpen:session.state.quake.phase==='ended',mayPass:!p.requiresRise||p.stood});
   previousPlayer.copy(rig.position);
  },skipBriefing(){if(!session.development)throw Error('Developer mode required');flush();session.preparationBriefed('completed');},
  destroy(){off();reset();hands.dispose();bags.destroy();pc.onPrimary=previousPrimary;for(const{object,original,canInteract}of doorActions){object.userData.onInteract=original;object.userData.canInteract=canInteract;}}
 };
 return api;
}
