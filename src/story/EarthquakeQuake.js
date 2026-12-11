import {createPioShelter} from './PioShelter.js';
import {nearbyDesk} from './NearbyDesk.js';
import * as T from 'three';
import {splitQuakeObjects,QuakeEffects} from './QuakeEffects.js';
import {QuakeCover} from './QuakeCover.js';
import {HeadProtection} from './HeadProtection.js';
export const QUAKE_LINES=Object.freeze({
 warning:'지진이야! 튼튼한 책상 아래로 들어가 머리와 몸을 보호해!',
 desk:'잘했어! 책상 다리를 꼭 잡고 흔들림이 멈출 때까지 기다려!',
 outside:'아직 밖으로 나가면 위험해! 흔들림이 멈출 때까지 몸을 보호해야 해!',
 bookcase:'책장이 넘어지거나 물건이 떨어질 수 있어. 책상 아래로 몸을 피해!',
 window:'유리창이 깨질 수 있어서 위험해! 창문에서 떨어져 몸을 보호하자!',
 incomplete:'흔들림이 멈췄어. 이번에는 책상 아래로 대피하지 못했어. 지진이 나면 튼튼한 책상 아래에서 머리와 몸을 보호하고 책상 다리를 꼭 잡아야 해.',
 complete:'흔들림이 멈췄어. 몸을 보호하며 잘 기다렸어.'
});
export async function prepareEarthquakeQuake({world,scene,tracking,collision,base,session,triangleCollider}){
 const response=await fetch(base+'quake-objects.json');if(!response.ok)throw Error('지진 사물 정보를 불러오지 못했습니다.');
 const manifest=await response.json(),bodies=splitQuakeObjects(world.root,scene,manifest);world.occluders.push(...bodies.flatMap(b=>b.parts));
 const effects=new QuakeEffects({bodies,tracking});
 const barrier=collision.addBox(new T.Vector3(38.54,5.65,-10.5),new T.Vector3(38.82,8.8,-1.4));barrier.enabled=true;
 const cover=new QuakeCover(collision,triangleCollider);let api=null;
 return {bodies,effects,barrier,cover,
 bind({ui,agent,rig,camera,pc,posture,smoothEye,selection,notify}){
  const companion=createPioShelter({agent,session,bodies,rig,camera});let generation=0,priority=0,grip=null,recovering=false,pendingWarning=false,reactionDone=true;const hands=new HeadProtection(camera);
  const canChoose=()=>!pendingWarning&&priority===0&&session.state.quake.phase==='shaking'&&session.state.quake.guidance&&!session.state.quake.sheltered&&!session.state.quake.pendingDesk;
  const choices=[];
  function target(object,kind,id,zone){object.userData.interaction='지진 대응';object.userData.interactionLabel=()=>({desk:'E · 책상 아래로 대피',outside:'E · 교실 밖으로 이동',bookcase:'E · 책장 근처 선택',window:'E · 창문 근처 선택'})[kind];object.userData.canInteract=canChoose;object.userData.onInteract=()=>choose(kind,id,zone);choices.push({target:object,group:object,isSelectable:()=>session.state.quake.phase==='shaking'&&!session.state.quake.sheltered});if(!world.targets.includes(object))world.targets.push(object);}
  for(const b of bodies){if(b.kind==='desk'){const zone=session.zones.find(z=>z.id===b.id);if(zone)target(b.root,'desk',b.id,zone);}else if(['bookcase','window'].includes(b.kind))target(b.root,b.kind,b.id);}
  const exitDoors=world.doors.filter(d=>Math.abs(d.config.min[1]-5.75)<.2&&d.config.min[2]>-11&&d.config.max[2]<-1);
  const oldDoorActions=[];for(const d of exitDoors)for(const leaf of d.leaves){const object=leaf.pivot,original=object.userData.onInteract,originalLabel=object.userData.interactionLabel;object.userData.interactionLabel=()=>session.state.quake.phase==='shaking'?'E · 교실 밖으로 이동':originalLabel();oldDoorActions.push({object,original,originalLabel});object.userData.onInteract=(...args)=>{if(session.state.quake.phase==='shaking'){if(canChoose())choose('outside',d.id);return;}original?.(...args);};choices.push({target:object,group:d,isSelectable:()=>session.state.quake.phase==='shaking',canInteract:()=>session.state.quake.phase==='shaking'?canChoose():true});}
  function speak(text){const token=generation;priority++;agent?.setSafetyConversation(false);const spoken=agent?agent.emergency(text):Promise.resolve(ui.speak({text}));return Promise.resolve(spoken).finally(()=>{if(token===generation&&--priority===0){if(session.state.quake.phase==='shaking')agent?.setSafetyConversation(true);else agent?.endEmergency();}});}
  function choose(kind,id,zone){if(!canChoose())return;const result=session.quakeChoice(kind,id);if(!result)return;if(kind==='desk'){posture.crouched=true;pc.movementLocked=true;try{cover.begin(rig.position,zone);}catch(error){session.cancelCover();pc.movementLocked=false;notify('책상 아래 경로를 확인하지 못했습니다. 다시 선택해 주세요.');console.error(error);}}else speak(QUAKE_LINES[kind]);}
  const off=session.subscribeRuntime(({event,state})=>{
   if(event.type==='quake_started'){companion.end();generation++;priority=0;effects.reset();cover.reset();grip=null;for(const d of exitDoors){d.open=false;d.autoReserved=false;}agent?.beginEmergency();pendingWarning=false;reactionDone=true; /* The unchanged full safety instruction owns this announcement. */agent?.enter();agent?.world.setMode('idle');barrier.enabled=true;ui.mission(null);ui.warning(null);}
   if(event.type==='quake_reaction'){agent?.pio.playAnimation('warn').catch(()=>{});}
   if(event.type==='quake_guidance'){ui.warning('지진 발생 · 머리와 몸을 보호하세요');effects.alert();ui.mission({number:1,title:'지진으로부터 몸을 보호하기',goal:'흔들림으로부터 몸을 보호할 수 있는 장소를 찾아보세요.'});pendingWarning=true;if(reactionDone){pendingWarning=false;speak(QUAKE_LINES.warning);}}
   if(event.type==='shelter_secured'){companion.begin();ui.completeMission();speak(QUAKE_LINES.desk);}
   if(event.type==='quake_ended'){pendingWarning=false;reactionDone=true;companion.end();recovering=state.quake.sheltered;generation++;priority=0;agent?.stop();agent?.endEmergency();ui.warning(null);barrier.enabled=false;pc.movementLocked=false;if(!state.preparation.enabled||!state.quake.sheltered)cover.reset();hands.reset();grip=null;if(state.preparation.enabled)return;if(state.quake.outcome==='incomplete'){ui.mission(null);speak(QUAKE_LINES.incomplete);}else speak(QUAKE_LINES.complete);}
   if(['session_restarted','quake_debug_restart'].includes(event.type)){pendingWarning=false;reactionDone=true;companion.end();generation++;priority=0;effects.reset();cover.reset();hands.reset();grip=null;recovering=false;pc.movementLocked=false;posture.crouched=false;pc.headProtected=false;barrier.enabled=true;ui.reset();agent?.endEmergency();}
  });
  api={choices,effects,cover,bodies,companion,nearbyDesk:camera=>canChoose()?nearbyDesk({bodies,player:rig.position,camera,occluders:world.occluders,ignoreHit:world.ignoreOccluderHit}):null,diagnostics:()=>({priority,pendingWarning,cover:cover.status,lowProfile:api.lowProfile,barrier:barrier.enabled,handsVisible:hands.root.visible,companion:companion.state}),get protected(){return session.state.quake.sheltered&&session.state.shaking;},get crouching(){return !!session.state.quake.pendingDesk||api.protected;},get lowProfile(){return api.crouching||recovering;},get movementCollision(){return api.lowProfile?cover.collision:collision;},
   update(dt,active){barrier.enabled=session.state.quake.phase!=='ended'||session.state.preparation.enabled&&(['await-rise','rising'].includes(session.state.preparation.phase)||session.state.preparation.phase==='briefing'&&session.state.preparation.requiresRise);if(!active)return;if(recovering){const old=collision.height;collision.height=.38;const clear=!collision.blocked(rig.position.x,rig.position.y,rig.position.z);collision.height=old;if(clear)recovering=false;}cover.update(dt,rig.position);companion.update();const q=session.state.quake;if(pendingWarning&&q.phase==='shaking'&&(reactionDone||q.elapsed>=2.6)){pendingWarning=false;speak(QUAKE_LINES.warning);}
    if(q.pendingDesk&&cover.status==='secured'){const b=bodies.find(v=>v.id===q.pendingDesk);if(b){const origin=rig.position.clone().add(new T.Vector3(0,.35,0)),hits=[];scene.updateMatrixWorld(true);for(let i=0;i<24;i++){const ray=new T.Raycaster(origin,new T.Vector3(Math.cos(i*Math.PI/12),0,Math.sin(i*Math.PI/12)),.02,.65);hits.push(...ray.intersectObject(b.root,true));}hits.sort((a,b)=>a.distance-b.distance);grip=hits[0]?.point??new T.Vector3(b.box.min.x+.04,rig.position.y+.35,b.box.min.z+.05);}session.protectedUnderDesk(q.pendingDesk);}
    if(q.pendingDesk&&cover.status==='unreachable'){session.cancelCover();pc.movementLocked=false;notify('현재 위치에서는 책상 아래 진입 경로가 막혀 있어요. 책상 옆으로 이동해 다시 선택하세요.');}
    pc.movementLocked=!!q.pendingDesk||api.protected;hands.update(dt,api.protected,false,grip);
   },destroy(){off();hands.dispose();for(const{object,original,originalLabel}of oldDoorActions){object.userData.onInteract=original;object.userData.interactionLabel=originalLabel;}}}
  return api;
 }
 };
}
