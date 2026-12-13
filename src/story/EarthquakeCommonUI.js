import {PioAgentActions} from './PioAgentActions.js';
import {StoryTransitionGate} from './StoryTransitionGate.js';
import {EarthquakeBGM} from './EarthquakeBGM.js';
import {createEarthquakeFinale} from './EarthquakeFinale.js';
import {createEarthquakeExit} from './EarthquakeExit.js';
import {createEarthquakePreparation} from './EarthquakePreparation.js';
import {createEarthquakeIntro} from './EarthquakeIntro.js';
import {installPioBridge} from './PioBridge.js';
import {createCommonUI} from '../common-ui/index.js';
import {accents} from '../common-ui/config.js';
import {createOutlines} from '../common-ui/outline.js';
import {createSelectionTargets} from '../common-ui/selection-targets.js';

import {missionFor,selectionForStage} from './EarthquakeUIBindings.js';
export async function installEarthquakeCommonUI({session,world,renderer,scene,camera,pc,interaction,reset,notify,rig,collision,quake,posture,smoothEye,schoolBag,route,onHome}) {
 const bgm=new EarthquakeBGM();
 const offBgm=session.subscribeRuntime(({event})=>{if(['quake_started','aftershock_started','session_restarted'].includes(event.type))bgm.reset();});
 let locked=false,started=false,shown=false,agent=null,suppressResume=false,destroyed=false;
 const suspend=()=>{pc.keys.clear();pc.dragging=false;if(document.pointerLockElement)document.exitPointerLock();};
 const ui=createCommonUI({scenario:'earthquake',audioSettings:[{label:'BGM 음량',getValue:()=>bgm.volume,onChange:v=>bgm.setVolume(v)}],evaluate:()=>session.state.finale.evaluation,agent:{name:'삐오'},playWarning:()=>null,
  extraControls:[['C / Ctrl','몸 낮추기'],['R','시작 위치로'],['삐오와 대화하기','실시간 대화와 상황 판단을 하는 AI 안전 친구예요. 마이크 허용 후 키 없이 말해 보세요.'],['대화 예시','“삐오야, 어디로 가야 해?”, “삐오야, 문 좀 열어줘!”'],['V','수동 음성 인식 · 자동 인식 오류 시 보조'],['마이크 아이콘','클릭하여 음소거 / 다시 켜기 · 이어폰 사용 권장']],
  onPause:value=>{if(destroyed)return;agent?.pause(value);quake.effects.pause(value);pc.inputLocked=value||locked;suspend();if(!value&&started&&!suppressResume){if(import.meta.env.DEV&&new URLSearchParams(location.search).get('dev')==='1'){pc.dragMode=true;pc.onLock(true);}else pc.start();}},
  onVolume:value=>{agent?.pio.setVoice({volume:value});quake.effects.volume=value;},
  onInputLock:value=>{locked=value;pc.inputLocked=value||ui.paused;pc.keys.clear();},
  onRestart:()=>{suppressResume=true;agent?.stop();ui.reset();reset();suppressResume=false;started=true;shown=true;ui.show();pc.inputLocked=false;pc.dragMode=true;pc.onLock(true);},onHome:()=>{if(!destroyed)onHome?.();},
 });
 try{agent=await installPioBridge({ui,session,pc,notify,scene,rig,camera,collision,doors:world.doors,scriptedOnly:true,introAI:true});}catch(e){notify('삐오 리소스 연결 실패 · 학교 체험은 계속할 수 있습니다.');console.error(e);}
 const intro=createEarthquakeIntro({session,agent,rig,camera});
 let bgmDebug=null,bgmDebugAge=0;if(import.meta.env.DEV&&new URLSearchParams(location.search).get('dev')==='1'){bgmDebug=document.createElement('pre');bgmDebug.id='bgm-diagnostics';document.querySelector('#earthquake-dev')?.append(bgmDebug);}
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
 const finale=createEarthquakeFinale({session,scene,ui,agent,preparation,rig});
 const agentActions=agent?new PioAgentActions({session,world,rig,agent,ui,exit}):null;agent?.attachController(agentActions);
 const transitionGate=new StoryTransitionGate(session,()=>preparation.speaking||['speaking','thinking'].includes(agent?.status.phase));
 const offAgent=session.subscribeRuntime(({event})=>{if(['session_restarted','quake_debug_restart'].includes(event.type)){agentActions?.reset();transitionGate.reset();}});
 const applyChoices=()=>selection.setChoices(session.state.exit.phase!=='inactive'?exit.choices:session.state.route.phase!=='inactive'?routeRuntime.choices:session.state.quake.phase==='shaking'?quakeRuntime.choices:['active','complete'].includes(session.state.preparation.phase)?preparation.choices:selectionForStage(world,session.state.stage,startDoor));applyChoices();
 if(import.meta.env.DEV&&new URLSearchParams(location.search).get('dev')==='1'){const {installPreparationDev}=await import('./PreparationDev.js');installPreparationDev({session,preparation,reset,rig,camera,pc,collision});const {installRouteDev}=await import('./RouteDev.js');installRouteDev({session,preparation,route:routeRuntime,reset,rig,camera,pc,collision,agent});const {installExitDev}=await import('./ExitDev.js');installExitDev({session,preparation,exit,reset,rig,camera,pc,collision,agent});const {installFinaleDev}=await import('./FinaleDev.js');installFinaleDev({session,preparation,finale,reset,rig,pc,collision,agent});const {installCompanionDev}=await import('./CompanionDev.js');installCompanionDev({session,agent,rig,pc,reset,collision,quake:quakeRuntime});}
 const unsubscribe=session.subscribeRuntime(({event,state})=>{
  ui.record(event);
  if(['quake_started','quake_guidance','quake_ended','preparation_started','preparation_active','preparation_completed','bag_equipped','route_started','aftershock_started','aftershock_ended','route_stairs_selected','route_completed','exit_started','exit_completed'].includes(event.type))applyChoices();
  if(event.type==='session_started'&&!state.intro.enabled)ui.mission(missionFor(state));
  if(event.type==='stage_changed'){
   applyChoices();if(state.intro.enabled){ui.mission(null);ui.warning(null);return;}if(state.stage<=3)ui.mission(missionFor(state));else ui.completeMission(state.completed?undefined:missionFor(state));
   ui.warning(state.shaking?'지진 발생 · 책상 아래로 대피':null);
  }
  if(event.type==='action'&&event.action!=='quake_choice'&&event.result!=='neutral')say({text:({stay_away_from_windows:'창문에서 떨어지세요.',earthquake_elevator_forbidden:'지진 대피에는 계단을 이용하세요.',under_actual_desk:'책상 아래로 대피했습니다.',not_under_desk:'책상 아래에서 몸을 낮추세요.',ready_after_shaking:'대피 준비를 마쳤습니다.',stairs_route:'계단으로 대피합니다.',not_at_stairs:'계단 경로를 확인하세요.',wait_until_shaking_stops:'흔들림이 멈출 때까지 기다리세요.',evacuation_preparation:'대피를 준비합니다.',outside_after_stairs:'학교 외부로 대피했습니다.',do_not_run_out_during_shaking:'흔들리는 동안 밖으로 뛰어나가지 마세요.'})[event.reason]??event.action,expression:event.result,timeoutMs:2200});
  if(event.type==='session_completed'&&!state.finale.enabled)say({text:state.stageName,timeoutMs:4500});
  if(event.type==='session_restarted'){bgm.reset();ui.reset();applyChoices();if(!state.intro.enabled)ui.mission(missionFor(state));}
 });
 const previousFromCamera=interaction.fromCamera.bind(interaction);
 interaction.fromCamera=camera=>{const direct=previousFromCamera(camera);if(direct&&selection.canInteract(direct))return direct;const assisted=quakeRuntime.nearbyDesk(camera);if(assisted){interaction.current=assisted;return assisted;}return direct;};
 const previousActivate=interaction.activate.bind(interaction);
 interaction.activate=(target)=>{camera.updateWorldMatrix(true,false);if(target===undefined||session.state.quake.phase==='shaking')target=interaction.fromCamera(camera);if(!pc.inputLocked&&selection.canInteract(target))previousActivate(target);};
 // Same query and policy for the hint and E; no separate radius or raycast.
 return {ui,agent,bgm,agentActions,outlines,selection,startDoor,quake:quakeRuntime,preparation,route:routeRuntime,exit,finale,get paused(){return ui.paused;},
  start(){bgm.unlock();quake.effects.unlock();started=true;ui.show();if(!shown){shown=true;ui.introduction();}},
  update(dt,target,active){bgm.update(dt,session.state,{paused:!started||document.hidden||ui.page!=='result'&&(!active||ui.paused),speaking:agent?.status.voicePlaying||agent?.status.phase==='speaking'||agent?.status.phase==='listening'});if(bgmDebug&&(bgmDebugAge+=dt)>.25){bgmDebugAge=0;bgmDebug.textContent=JSON.stringify({bgm:bgm.diagnostics,agentDecision:agentActions?.last,transitions:[...transitionGate.pending.keys()]});}quakeRuntime.update(dt,started&&active&&!ui.paused);preparation.update(dt,started&&active&&!ui.paused);routeRuntime.update(dt,started&&active&&!ui.paused);exit.update(dt,started&&active&&!ui.paused);finale.update(dt,started&&active&&!ui.paused);intro.update(started&&active&&!ui.paused&&!pc.inputLocked);transitionGate.update(dt,started&&active&&!ui.paused);agentActions?.update(dt,started&&active&&!ui.paused);const usable=active&&!pc.inputLocked&&selection.canInteract(target)?target:null;
   ui.hint(routeRuntime.hint??preparation.hint??(usable?usable.userData.interactionLabel().replace(/^E\s*(키로|·)?\s*/,''):null));
   selection.update({aimed:usable,inRange:usable,ms:dt*1000,enabled:started});ui.tick(dt*1000);},
  render(){outlines.render(renderer,scene,camera);},destroy(){if(destroyed)return;destroyed=true;offAgent();transitionGate.destroy();agent?.attachController(null);bgmDebug?.remove();offBgm();bgm.destroy();suppressResume=true;interaction.fromCamera=previousFromCamera;interaction.activate=previousActivate;finale.destroy();exit.destroy();routeRuntime.destroy();preparation.destroy();quakeRuntime.destroy();intro.destroy();unsubscribe();agent?.destroy();ui.destroy();outlines.dispose();}
 };
}
