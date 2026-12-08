import {createEarthquakeExit} from './EarthquakeExit.js';
import {createEarthquakePreparation} from './EarthquakePreparation.js';
import {createEarthquakeIntro} from './EarthquakeIntro.js';
import {installPioBridge} from './PioBridge.js';
import {createCommonUI} from '../common-ui/index.js';
import {accents} from '../common-ui/config.js';
import {createOutlines} from '../common-ui/outline.js';
import {createSelectionTargets} from '../common-ui/selection-targets.js';

import {missionFor,selectionForStage} from './EarthquakeUIBindings.js';
export async function installEarthquakeCommonUI({session,world,renderer,scene,camera,pc,interaction,reset,notify,rig,collision,quake,posture,smoothEye,schoolBag,route}) {
 let locked=false,started=false,shown=false,agent=null;
 const suspend=()=>{pc.keys.clear();pc.dragging=false;if(document.pointerLockElement)document.exitPointerLock();};
 const ui=createCommonUI({scenario:'earthquake',agent:{name:'삐오'},playWarning:()=>null,
  extraControls:[['C / Ctrl','몸 낮추기'],['R','시작 위치로'],['V','삐오에게 한 마디 말하기']],
  onPause:value=>{agent?.pause(value);quake.effects.pause(value);pc.inputLocked=value||locked;suspend();if(!value&&started){if(import.meta.env.DEV&&new URLSearchParams(location.search).get('dev')==='1'){pc.dragMode=true;pc.onLock(true);}else pc.start();}},
  onVolume:value=>{agent?.pio.setVoice({volume:value});quake.effects.volume=value;},
  onInputLock:value=>{locked=value;pc.inputLocked=value||ui.paused;pc.keys.clear();},
  onRestart:()=>{ui.reset();reset();},onHome:()=>{started=false;agent?.exit();ui.reset();reset();pc.dragMode=false;suspend();document.querySelector('#menu').hidden=false;document.body.classList.remove('playing');document.querySelector('.hix-ui').hidden=true;shown=false;},
 });
 try{agent=await installPioBridge({ui,session,pc,notify,scene,rig,camera,collision,doors:world.doors,scriptedOnly:true});}catch(e){notify('삐오 리소스 연결 실패 · 학교 체험은 계속할 수 있습니다.');console.error(e);}
 const intro=createEarthquakeIntro({session,agent,rig,camera});
 const say=({text,...options})=>agent?agent.say(text,options):ui.speak({text,...options});
 if(import.meta.env.DEV&&new URLSearchParams(location.search).get('dev')==='1'&&agent){const {installPioDev}=await import('./PioDev.js');installPioDev({bridge:agent,ui});}
 const outlines=createOutlines(accents.earthquake),selection=createSelectionTargets(outlines);
 // Authored front doorway on the spawn floor; retain outdoor developer previews.
 const classroomDoors=world.doors.filter(d=>d.config.motion!=='hinge'),frontDoors=classroomDoors.filter(d=>d.config.side==='front'),sameFloor=frontDoors.filter(d=>Math.abs(d.config.min[1]-world.spawn.y)<.2);
 const startDoor=(sameFloor.length?sameFloor:frontDoors.length?frontDoors:classroomDoors).slice().sort((a,b)=>a.openingCenter.distanceTo(world.spawn)-b.openingCenter.distanceTo(world.spawn))[0];
 selection.setDefaults(startDoor.leaves.map(l=>({target:l.pivot,group:startDoor})));
 const quakeRuntime=quake.bind({ui,agent,rig,camera,pc,posture,smoothEye,selection,notify});
 const preparation=createEarthquakePreparation({session,ui,agent,rig,camera,pc,posture,smoothEye,collision,world,scene,schoolBag,quake:quakeRuntime,notify});
 const routeRuntime=route.bind({session,ui,agent,rig,camera,pc,posture,preparation,notify,interaction});
 const exit=createEarthquakeExit({session,world,scene,collision,quake:quakeRuntime,ui,agent,preparation,rig});
 const applyChoices=()=>selection.setChoices(session.state.exit.phase!=='inactive'?exit.choices:session.state.route.phase!=='inactive'?routeRuntime.choices:session.state.quake.phase==='shaking'?quakeRuntime.choices:['active','complete'].includes(session.state.preparation.phase)?preparation.choices:selectionForStage(world,session.state.stage,startDoor));applyChoices();
 if(import.meta.env.DEV&&new URLSearchParams(location.search).get('dev')==='1'){const {installPreparationDev}=await import('./PreparationDev.js');installPreparationDev({session,preparation,reset,rig,camera,pc,collision});const {installRouteDev}=await import('./RouteDev.js');installRouteDev({session,preparation,route:routeRuntime,reset,rig,camera,pc,collision,agent});const {installExitDev}=await import('./ExitDev.js');installExitDev({session,preparation,exit,reset,rig,camera,pc,collision,agent});}
 const unsubscribe=session.subscribe(({event,state})=>{
  ui.record(event);
  if(['quake_started','quake_guidance','quake_ended','preparation_started','preparation_active','preparation_completed','bag_equipped','route_started','aftershock_started','aftershock_ended','route_stairs_selected','route_completed','exit_started','exit_completed'].includes(event.type))applyChoices();
  if(event.type==='session_started'&&!state.intro.enabled)ui.mission(missionFor(state));
  if(event.type==='stage_changed'){
   applyChoices();if(state.intro.enabled){ui.mission(null);ui.warning(null);return;}if(state.stage<=3)ui.mission(missionFor(state));else ui.completeMission(state.completed?undefined:missionFor(state));
   ui.warning(state.shaking?'지진 발생 · 책상 아래로 대피':null);
  }
  if(event.type==='action'&&event.action!=='quake_choice'&&event.result!=='neutral')say({text:({stay_away_from_windows:'창문에서 떨어지세요.',earthquake_elevator_forbidden:'지진 대피에는 계단을 이용하세요.',under_actual_desk:'책상 아래로 대피했습니다.',not_under_desk:'책상 아래에서 몸을 낮추세요.',ready_after_shaking:'대피 준비를 마쳤습니다.',stairs_route:'계단으로 대피합니다.',not_at_stairs:'계단 경로를 확인하세요.',wait_until_shaking_stops:'흔들림이 멈출 때까지 기다리세요.',evacuation_preparation:'대피를 준비합니다.',outside_after_stairs:'학교 외부로 대피했습니다.',do_not_run_out_during_shaking:'흔들리는 동안 밖으로 뛰어나가지 마세요.'})[event.reason]??event.action,expression:event.result,timeoutMs:2200});
  if(event.type==='session_completed')say({text:state.stageName,timeoutMs:4500});
  if(event.type==='session_restarted'){ui.reset();applyChoices();if(!state.intro.enabled)ui.mission(missionFor(state));}
 });
 const previousFromCamera=interaction.fromCamera.bind(interaction);
 interaction.fromCamera=camera=>{const direct=previousFromCamera(camera);if(direct&&selection.canInteract(direct))return direct;const assisted=quakeRuntime.nearbyDesk(camera);if(assisted){interaction.current=assisted;return assisted;}return direct;};
 const previousActivate=interaction.activate.bind(interaction);
 interaction.activate=(target=interaction.current)=>{if(session.state.quake.phase==='shaking')target=interaction.fromCamera(camera);if(!pc.inputLocked&&selection.canInteract(target))previousActivate(target);};
 // Same query and policy for the hint and E; no separate radius or raycast.
 return {ui,agent,outlines,selection,startDoor,quake:quakeRuntime,preparation,route:routeRuntime,exit,get paused(){return ui.paused;},
  start(){quake.effects.unlock();started=true;ui.show();if(!shown){shown=true;ui.introduction();}},
  update(dt,target,active){quakeRuntime.update(dt,started&&active&&!ui.paused);preparation.update(dt,started&&active&&!ui.paused);routeRuntime.update(dt,started&&active&&!ui.paused);exit.update(dt,started&&active&&!ui.paused);intro.update(started&&active&&!ui.paused&&!pc.inputLocked);const usable=active&&!pc.inputLocked&&selection.canInteract(target)?target:null;
   ui.hint(routeRuntime.hint??preparation.hint??(usable?usable.userData.interactionLabel().replace(/^E\s*(키로|·)?\s*/,''):null));
   selection.update({aimed:usable,inRange:usable,ms:dt*1000,enabled:started});ui.tick(dt*1000);},
  render(){outlines.render(renderer,scene,camera);},destroy(){interaction.fromCamera=previousFromCamera;interaction.activate=previousActivate;exit.destroy();routeRuntime.destroy();preparation.destroy();quakeRuntime.destroy();intro.destroy();unsubscribe();agent?.destroy();ui.destroy();outlines.dispose();}
 };
}
