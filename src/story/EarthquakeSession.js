import {initialIntro,introConversationMethods} from './IntroConversation.js';
import {createFinaleState,finaleMethods} from './FinaleState.js';
import {createExitState,exitMethods} from './ExitState.js';
import {isWestForecourt} from './ExitLayout.js';
import {createRouteState,routeMethods} from './RouteState.js';
export const STAGES=['교실에서 시작','지진 발생','책상 아래로 대피','흔들림 종료 및 대피 준비','계단과 엘리베이터 경로 선택','학교 외부로 대피','안전 구역 도착 및 종료'];
export class EarthquakeSession{
 constructor(zones,{now=()=>Date.now(),development=false,intro=false,quake=false,preparation=false,route=false,exit=false,finale=false}={}){this.zones=zones;this.now=now;this.development=development;this.introEnabled=intro;this.quakeEnabled=quake;this.preparationEnabled=preparation;this.routeEnabled=route;this.exitEnabled=exit;this.finaleEnabled=finale;this.listeners=new Set();this.runtimeListeners=new WeakSet();this.seq=0;this.state={version:1,runId:1,stage:1,stageName:STAGES[0],position:{x:0,y:0,z:0},currentZones:[],lastAction:null,lastActionAt:null,correct:[],incorrect:[],events:[],started:false,completed:false,shaking:false,elapsed:0,stageElapsed:0,intro:initialIntro(intro),quake:{enabled:quake,phase:"inactive",elapsed:0,reacted:false,guidance:false,sheltered:false,pendingDesk:null,outcome:null,lastChoice:null,choices:[]},preparation:{enabled:preparation,phase:"inactive",elapsed:0,requiresRise:false,stood:false,bagId:null,headProtection:"none",timedOut:false,noBagPrompted:false,corridorReached:false,step05Ready:false,missionStarted:false},route:createRouteState(route),exit:createExitState(exit),finale:createFinaleState(finale),shelterSeconds:0,outside:false};}
 scheduleTransition(key,run){if(this.transitionScheduler)this.transitionScheduler(key,run);else run();}
 restart(){const runId=this.state.runId+1,events=this.state.events;Object.assign(this.state,new EarthquakeSession(this.zones,{intro:this.introEnabled,quake:this.quakeEnabled,preparation:this.preparationEnabled,route:this.routeEnabled,exit:this.exitEnabled,finale:this.finaleEnabled}).state,{runId,events});this.emit('session_restarted');}
 introPhase(phase,detail={}){if(this.state.intro.phase!==phase)this.state.intro.phaseElapsed=0;Object.assign(this.state.intro,{phase},detail);this.emit('intro_changed',{phase,...detail});}
 beginIntro(){if(this.state.intro.phase!=='waiting')return;this.start();this.introPhase('approaching');}

 finishIntro({debug=false}={}){if(debug&&!this.development)throw Error('Developer mode required');if(this.state.intro.step02Ready)return;this.state.stage=2;this.state.stageName=STAGES[1];this.state.stageElapsed=0;this.state.shaking=false;this.introPhase('ready',{step02Ready:true});this.emit('step02_ready',{debug});if(this.quakeEnabled)this.beginQuake();}
 beginQuake(){const s=this.state;if(s.quake.phase==='shaking')return;Object.assign(s.quake,{phase:'shaking',elapsed:0,reacted:false,guidance:false,sheltered:false,pendingDesk:null,outcome:null,lastChoice:null,choices:[]});s.stage=2;s.stageName=STAGES[1];s.stageElapsed=0;s.shaking=true;this.emit('quake_started');}
 quakeChoice(kind,target){const s=this.state,q=s.quake;if(q.phase!=='shaking'||!q.guidance||q.sheltered||q.pendingDesk)return null;if(!['desk','outside','bookcase','window'].includes(kind))return null;
  const result=kind==='desk'?'pending':'incorrect';q.lastChoice={kind,target,result,timestamp:this.now()};q.choices.push(q.lastChoice);if(kind==='desk')q.pendingDesk=target;else this.recordQuakeChoice(q.lastChoice);this.emit('quake_choice',{...q.lastChoice});return result;
 }
 recordQuakeChoice(choice){const record={action:'quake_choice',stage:this.state.stage,reason:choice.kind,result:choice.result,timestamp:this.now(),detail:{target:choice.target}};this.state.lastAction=record.action;this.state.lastActionAt=record.timestamp;this.state[record.result==='correct'?'correct':'incorrect'].push(record);this.emit('action',record);}
 protectedUnderDesk(target){const q=this.state.quake;if(q.phase!=='shaking'||q.pendingDesk!==target||q.sheltered)return false;q.sheltered=true;q.pendingDesk=null;q.lastChoice.result='correct';this.recordQuakeChoice(q.lastChoice);this.emit('shelter_secured',{target});return true;}
 cancelCover(){if(!this.state.quake.pendingDesk)return;this.state.quake.pendingDesk=null;this.emit('shelter_unreachable');}
 endQuake(){const s=this.state,q=s.quake;if(q.phase!=='shaking')return;q.phase='ended';q.outcome=q.sheltered?'completed':'incomplete';q.pendingDesk=null;s.shaking=false;s.stage=4;s.stageName=STAGES[3];s.stageElapsed=0;this.emit('quake_ended',{outcome:q.outcome});this.emit('step04_ready');if(this.preparationEnabled)this.beginPreparation();}
 beginPreparation(){const p=this.state.preparation;if(!p.enabled||p.phase!=='inactive')return;Object.assign(p,{phase:'briefing',requiresRise:this.state.quake.sheltered,stood:!this.state.quake.sheltered});this.emit('preparation_started');}
 preparationBriefed(reason){const p=this.state.preparation;if(p.phase!=='briefing'||!['completed','no-tts','error'].includes(reason))return false;p.phase=p.requiresRise?'await-rise':'active';this.emit('preparation_briefed',{reason});if(!p.requiresRise)this.activatePreparation();return true;}
 requestRise(){const p=this.state.preparation;if(p.phase!=='await-rise')return false;p.phase='rising';this.emit('rise_requested');return true;}
 riseBlocked(){if(this.state.preparation.phase!=='rising')return;this.state.preparation.phase='await-rise';this.emit('rise_blocked');}
 finishRise(){const p=this.state.preparation;if(p.phase!=='rising')return false;p.stood=true;this.emit('rise_completed');this.activatePreparation();return true;}
 activatePreparation(){const p=this.state.preparation;if(!p.enabled||p.step05Ready||p.missionStarted)return;p.missionStarted=true;p.phase='active';p.headProtection=p.bagId?'bag':'arms';this.emit('preparation_active');this.recordPreparation('head_protection',{mode:p.headProtection});}
 recordPreparation(action,detail={}){this.state.lastAction=action;this.state.lastActionAt=this.now();this.emit('preparation_action',{action,...detail});}
 equipPreparationBag(id){const p=this.state.preparation;if(p.phase!=='active'||p.bagId||typeof id!=='string')return false;p.bagId=id;p.headProtection='bag';this.recordPreparation('bag_equipped',{bagId:id});this.emit('bag_equipped',{bagId:id});return true;}
 unbaggedEvacuation(){const p=this.state.preparation;if(p.phase!=='active'||p.bagId||p.noBagPrompted)return;p.noBagPrompted=true;p.headProtection='arms';this.recordPreparation('unbagged_evacuation');this.emit('unbagged_evacuation');}
 preparationTimeout(){const p=this.state.preparation;if(p.phase!=='active'||p.timedOut)return;p.timedOut=true;this.recordPreparation('preparation_timeout');this.emit('preparation_timeout');}
 finishPreparation({debug=false}={}){if(debug&&!this.development)throw Error('Developer mode required');const p=this.state.preparation;if(p.phase!=='active'||p.corridorReached)return false;p.corridorReached=true;p.step05Ready=true;p.phase='complete';this.state.stage=5;this.state.stageName=STAGES[4];this.state.stageElapsed=0;this.recordPreparation('corridor_arrived',{bagId:p.bagId,headProtection:p.headProtection,timedOut:p.timedOut,debug});this.emit('preparation_completed',{debug});this.emit('step05_ready',{debug});if(this.routeEnabled)this.scheduleTransition('route',()=>this.beginRoute());return true;}
 debugPreparationTimeout(){if(!this.development)throw Error('Developer mode required');if(this.state.preparation.phase==='active'){this.state.preparation.elapsed=Math.max(20,this.state.preparation.elapsed);this.preparationTimeout();}}
 debugQuake(stage){if(!this.development)throw Error('Developer mode required');if(![2,3,4].includes(stage))throw Error('Invalid quake stage');if(stage===4&&this.state.quake.phase==='shaking'){this.state.quake.elapsed=20;this.endQuake();return;}this.emit('quake_debug_restart',{stage});this.state.quake.phase='inactive';this.beginQuake();if(stage===3){this.state.quake.reacted=true;this.state.quake.guidance=true;this.state.stage=3;this.state.stageName=STAGES[2];this.emit('quake_guidance');}if(stage===4){this.state.quake.elapsed=20;this.endQuake();}}
 restartIntro(){if(!this.development)throw Error('Developer mode required');this.restart();}
 snapshot(){return structuredClone(this.state);}
 subscribeRuntime(fn){this.runtimeListeners.add(fn);return this.subscribe(fn);}
 subscribe(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 emit(type,detail={}){const event={sequence:++this.seq,type,timestamp:this.now(),stage:this.state.stage,...detail};this.state.events.push(event);if(this.state.events.length>2000)this.state.events.shift();for(const fn of this.listeners){try{fn({event:structuredClone(event),state:this.runtimeListeners.has(fn)?this.state:this.snapshot()});}catch{ /* one agent cannot stop simulation */ }}return event;}
 setStage(stage,{debug=false}={}){if(!Number.isInteger(stage)||stage<1||stage>7)throw Error('Invalid stage');if(debug&&!this.development)throw Error('Developer mode required');const previous=this.state.stage;Object.assign(this.state,{stage,stageName:STAGES[stage-1],stageElapsed:0,shaking:stage===2||stage===3,completed:stage===7,shelterSeconds:0});this.emit('stage_changed',{previous,stage,debug});}
 start(){if(this.state.started)return;this.state.started=true;this.emit('session_started');}
 action(action,detail={}){const s=this.state;s.lastAction=action;s.lastActionAt=this.now();let result='neutral',reason='record_only';const inZone=type=>s.currentZones.some(id=>this.zones.find(z=>z.id===id)?.type===type);
 if(s.quake.enabled){result='neutral';reason='quake_story_record_only';}
 else if(s.intro.enabled&&!s.shaking){result='neutral';reason='intro_record_only';}
 else if(action==='near_window'&&(s.stage===2||s.stage===3)){result='incorrect';reason='stay_away_from_windows';}
 else if(action==='choose_elevator'&&s.stage>=2&&s.stage<7){result='incorrect';reason='earthquake_elevator_forbidden';}
 else if(action==='take_cover'&&s.stage===3){result=inZone('underDesk')&&detail.crouched===true?'correct':'incorrect';reason=result==='correct'?'under_actual_desk':'not_under_desk';}
 else if(action==='confirm_ready'&&s.stage===4){result='correct';reason='ready_after_shaking';}
 else if(action==='choose_stairs'&&s.stage===5){result=inZone('stairs')?'correct':'incorrect';reason=result==='correct'?'stairs_route':'not_at_stairs';}
 else if(action==='door_open'&&s.stage>=2&&s.stage<=3){result='incorrect';reason='wait_until_shaking_stops';}
 else if(action==='door_open'&&s.stage===4){result='correct';reason='evacuation_preparation';}
 else if(action==='exit_building'&&s.stage===6){result='correct';reason='outside_after_stairs';}
 else if(action==='exit_building'&&s.shaking){result='incorrect';reason='do_not_run_out_during_shaking';}
 const record={action,result,reason,timestamp:s.lastActionAt,stage:s.stage,detail:structuredClone(detail)};if(result==='correct')s.correct.push(record);if(result==='incorrect')s.incorrect.push(record);this.emit('action',record);if(result==='correct'&&s.stage===4&&['confirm_ready','door_open'].includes(action))this.setStage(5);else if(result==='correct'&&s.stage===5&&action==='choose_stairs')this.setStage(6);return record;
 }
 update(dt,position,{active=true,crouched=false}={}){const s=this.state;s.position={x:position.x,y:position.y,z:position.z};const eye=position.y+(crouched?.33:1.6),ids=this.zones.filter(z=>position.x>=z.min[0]&&position.x<=z.max[0]&&position.z>=z.min[2]&&position.z<=z.max[2]&&(z.type==='underDesk'?position.y>=z.min[1]&&eye<z.max[1]:position.y>=z.min[1]&&position.y<=z.max[1])).map(z=>z.id),previous=s.currentZones;s.currentZones=ids;s.outside=ids.some(id=>this.zones.find(z=>z.id===id)?.type==='outside')||s.exit.enabled&&isWestForecourt(position);
 for(const id of previous)if(!ids.includes(id))this.emit('zone_exit',{zoneId:id});for(const id of ids)if(!previous.includes(id)){const zone=this.zones.find(z=>z.id===id);this.emit('zone_enter',{zoneId:id,zoneType:zone.type});if(active&&s.started&&!s.quake.enabled){if(zone.type==='window'&&s.shaking)this.action('near_window');if(zone.type==='stairs'&&s.stage===5)this.action('choose_stairs');if(zone.type==='outside'){s.outside=true;this.action('exit_building');}}}
 if(!active||!s.started||s.completed)return;dt=Number.isFinite(dt)?Math.max(dt,0):0;if(!s.intro.enabled&&!s.quake.enabled)dt=Math.min(dt,.1);s.elapsed+=dt;s.stageElapsed+=dt;
 if(this.updateFinale(dt,position))return;
 if(this.updateExit(dt))return;
 if(this.updateRoute(dt,position))return;
 if(s.preparation.enabled&&s.preparation.phase!=='inactive'){const p=s.preparation;if(p.phase==='active'){p.elapsed+=dt;if(p.elapsed>=20)this.preparationTimeout();if(ids.includes('corridor-1')&&p.stood)this.finishPreparation();}return;}
 if(s.quake.enabled&&s.quake.phase!=='inactive'){const q=s.quake;if(q.phase==='shaking'){q.elapsed=Math.min(20,q.elapsed+dt);if(!q.reacted&&q.elapsed>=.35){q.reacted=true;this.emit('quake_reaction');}if(!q.guidance&&q.elapsed>=1.1){q.guidance=true;s.stage=3;s.stageName=STAGES[2];this.emit('quake_guidance');}if(q.elapsed>=20-1e-8)this.endQuake();}return;}
 if(s.intro.enabled){this.updateIntro(dt);return;}
 if(s.stage===1&&s.stageElapsed>=3)this.setStage(2);else if(s.stage===2&&s.stageElapsed>=1)this.setStage(3);else if(s.stage===5&&ids.some(id=>this.zones.find(z=>z.id===id)?.type==='stairs'))this.action('choose_stairs');else if(s.stage===3){const under=crouched&&ids.some(id=>this.zones.find(z=>z.id===id).type==='underDesk');s.shelterSeconds=under?s.shelterSeconds+dt:0;if(s.shelterSeconds>=3&&s.stageElapsed>=8){this.action('take_cover',{crouched});this.setStage(4);}}else if(s.stage===6&&s.outside&&ids.some(id=>this.zones.find(z=>z.id===id).type==='safe')){this.setStage(7);this.emit('session_completed');}}
 bridge(){return Object.freeze({getState:()=>this.snapshot(),getEvents:(after=0)=>structuredClone(this.state.events.filter(e=>e.sequence>after)),subscribe:fn=>this.subscribe(fn),reportAction:(name,detail)=>this.action(name,detail)});}
}

Object.assign(EarthquakeSession.prototype,routeMethods);

Object.assign(EarthquakeSession.prototype,exitMethods);

Object.assign(EarthquakeSession.prototype,finaleMethods);
Object.assign(EarthquakeSession.prototype,introConversationMethods);
