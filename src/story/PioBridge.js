import {HandsFreeVoice} from './HandsFreeVoice.js';
import './pio-mic.css';
import {StorySpeechLedger} from './StorySpeechLedger.js';
import {readVoice,saveVoice} from './PioVoiceSettings.js';
import {isIntroConversation} from './IntroConversation.js';
import {isFreeConversation,isEvacuating,canHearDialogue,canUseResultChat} from './DialoguePolicy.js';
import {REACTION_FALLBACK} from './EmergencyReaction.js';
import {createWorldPio} from './PioWorldSprite.js';
import {createPio,aiProxy,ttsBrowser,sttBrowser} from '../agents/pio/index.js';
import '../agents/pio/pio.css';
import {connectPioCaptions,pioStage,pioAction} from './PioUIChannel.js';

export async function installPioBridge({ui,session,pc,notify,scene,rig,camera,collision,doors=[],scriptedOnly=false,introAI=false}){
 const base=new URL(import.meta.env.VITE_PIO_API_BASE||'api/pio/',document.baseURI).href;
 const endpoint=name=>new URL(name,base.endsWith('/')?base:base+'/').href;
 const storySpeech=new StorySpeechLedger();let controller=null;const dialogueWaiters=new Set();
 const tts=ttsBrowser({lang:'ko-KR',...readVoice(window.localStorage)});
 const world=await createWorldPio({scene,rig,camera,collision,assetBase:new URL('agents/ppio/',document.baseURI).href});
 const pio=createPio({container:document.body,assetBase:new URL('agents/ppio/',document.baseURI).href,cssHref:false,
  characterFactory:world.characterFactory,interactive:false,mouseFollow:false,
  beforeSpeak:({text,source})=>source==='ai'&&storySpeech.has(session.state.stage,text)?{blocked:true}:null,
  beforeThink:()=>{if(!canTalk())return {blocked:true};syncStage(session.state);return controller?.capture();},
  onDecision:(reply,{context})=>controller?.decide(reply,context),
  beforeAsk:()=>{syncStage(session.state);return canTalk()?null:{blocked:true};},
  stages:[],idle:{enabled:false},tts,stt:sttBrowser({lang:'ko-KR'})});
 let handsFree=null,micButton=null;let conversationEnabled=true,emergency=false,safetyConversation=false,introMicWanted=false,mandatory=0,speechGeneration=0;
 const canTalk=()=>canHearDialogue(session.state,ui)&&!mandatory&&conversationEnabled&&(!emergency||safetyConversation)&&(!scriptedOnly||introAI&&(isFreeConversation(session.state)||isEvacuating(session.state)));
 const status={conversationMode:introAI?'contextual-ai':scriptedOnly?'scripted':'ai',assets:'loading',api:'checking',configured:false,verified:false,model:null,phase:'idle',voicePlaying:false,lastTranscript:'',lastError:null};
 const updateWave=value=>{status.voicePlaying=value;const wave=document.querySelector('.hix-agent .hix-wave');if(wave)wave.hidden=!value;};
 const captions=connectPioCaptions({pio,ui,tts,setSpeaking:updateWave});
 async function refreshConnection(){
  status.api='checking';status.verified=false;
  try{const response=await fetch(endpoint('health'),{signal:AbortSignal.timeout(3000)});if(!response.ok)throw Error('API 서버 응답 오류');const health=await response.json();
   if(typeof health.ai!=='boolean')throw Error('API 상태 형식 오류');
   status.configured=health.ai;status.model=health.model;status.api=scriptedOnly&&!introAI?'scripted-only':health.ai?'configured-unverified':'no-api-key';
   pio.setAI((!scriptedOnly||introAI)&&health.ai?aiProxy({endpoint:endpoint('chat')}):null);
  }catch{status.configured=false;status.api='server-unavailable';pio.setAI(null);}
  return {...status};
 }
 const off=[pio.on('statechange',({phase})=>{status.phase=phase;document.querySelector('.hix-agent')?.setAttribute('aria-label',`삐오 · ${phase}`);}),
  pio.on('reply',()=>{status.verified=true;status.api='verified-response';session.introConversationActivity('ai');}),
  pio.on('transcript',({text,final})=>{if(final){syncStage(session.state);session.introConversationActivity('user',{text});}status.lastTranscript=text;if(final)notify(`인식한 말: ${text}${status.configured?'':' · AI 대화는 연결되지 않았습니다.'}`);}),
  pio.on('error',error=>{handsFree?.error(error.code);status.lastError=error.code;if(['mic-denied','mic-unavailable'].includes(error.code)){introMicWanted=false;if(isIntroConversation(session.state))session.state.intro.mic=error.code;}if(['network','ai-failed','ai-bad-reply','no-ai'].includes(error.code)){status.verified=false;if(status.configured)status.api=(error.detail?.code==='quota-exceeded'||error.detail?.detail?.code==='quota-exceeded')?'quota-exceeded':'request-failed';}
   const label={ 'no-ai':'AI 대화 미연결 · 서버 API 키를 확인하세요.','mic-denied':'마이크 권한이 거부되었습니다.','mic-unavailable':'이 브라우저는 마이크 음성 인식을 지원하지 않습니다.','tts-failed':'음성 재생 불가 · 자막으로 확인하세요.'};notify(label[error.code]||error.message||'삐오 연결 오류');})];
 off.push(pio.on('speechend',()=>session.introConversationActivity('speech')),pio.on('listening',({active})=>{if(isIntroConversation(session.state))session.state.intro.mic=active?'listening':pio.mic.enabled?'waiting':'inactive';}));
 const syncStage=state=>{const stage=pioStage(state);if(controller)stage.detail+='\n[관측된 게임 상황과 허용 행동] '+JSON.stringify(controller.context());return pio.setStage(stage,{speak:false});};syncStage(session.state);
 off.push(session.subscribeRuntime(({event,state})=>{
  if(['intro_changed','quake_started','quake_guidance','quake_ended','preparation_started','route_started','aftershock_started','aftershock_ended','exit_started','finale_started','finale_evaluated'].includes(event.type))syncStage(state);
  if(event.type==='stage_changed'){syncStage(state);if(state.shaking){emergency=true;stop();}if(state.shaking&&pio.visible)pio.playAnimation('warn').catch(()=>{});}
  if(event.type==='action'&&!isIntroConversation(state)){pio.notifyActivity();pio.reportAction(pioAction(event),{speak:false});if(event.result!=='neutral')pio.notifyEvent(`${event.action}: ${event.result} (${event.reason})`,{speak:false});}
  if(['zone_enter','zone_exit'].includes(event.type))pio.notifyActivity();
  if(['session_restarted','quake_debug_restart'].includes(event.type))storySpeech.reset();
  if(event.type==='session_restarted'){handsFree?.reset();mandatory=0;emergency=false;safetyConversation=false;conversationEnabled=false;pio.mic.disable();pio.reset();world.reset({resume:pio.visible});captions.clear();syncStage(state);}
 }));
 try{await pio.ready;status.assets='ready';await refreshConnection();}catch(error){off.forEach(fn=>fn());captions.destroy();pio.destroy();throw error;}
 function stop(){for(const w of dialogueWaiters)w.resolve();dialogueWaiters.clear();speechGeneration++;mandatory=0;introMicWanted=false;session.state.intro.mic='inactive';pio.mic.disable();pio.stop();captions.clear();}
 function listenOnce(){if(!canTalk()){notify('현재는 삐오의 안내를 먼저 들어 주세요.');return false;}if(!status.configured){notify('AI 대화 미연결 · 서버 API 설정을 확인하세요.');return false;}return handsFree.manual();}

 const onKey=e=>{if(e.code==='KeyV'&&!e.repeat&&((pc.active&&!pc.inputLocked)||canUseResultChat(session.state,ui))&&!e.target?.closest?.('input,select,textarea')&&(!e.target?.closest?.('button')||canUseResultChat(session.state,ui))){e.preventDefault();listenOnce();}};
 document.addEventListener('keydown',onKey);
 function startIntroConversation(){handsFree?.update();return !!pio.mic.enabled;}

 function fixedSay(text,options={}){return storySpeech.run(session.state.stage,text,()=>playFixed(text,options));}
 async function playFixed(text,options={}){const prior=speechGeneration;if(!session.state.shaking&&!mandatory&&['speaking','thinking'].includes(status.phase)){await new Promise(resolve=>dialogueWaiters.add({resolve,remaining:12}));if(prior!==speechGeneration)return {reason:'stopped'};}stop();const token=speechGeneration;mandatory=1;try{return await captions.say(text,options);}finally{if(token===speechGeneration){mandatory=0;if(isEvacuating(session.state)){conversationEnabled=true;safetyConversation=true;}if(introMicWanted&&canTalk())pio.mic.enable({mode:'continuous'});}}}
 const bridge={pio,world,status,tts,attachController(value){controller=value;syncStage(session.state);},get busy(){return mandatory>0;},startIntroConversation,canIntroPrompt:()=>introAI&&isIntroConversation(session.state)&&status.configured&&status.api!=='quota-exceeded'&&conversationEnabled&&!ui.paused&&['idle','listening'].includes(status.phase),promptIntro(){if(!bridge.canIntroPrompt())return Promise.resolve({ok:false});syncStage(session.state);return pio.notifyEvent('아직 답변이 없거나 대화가 잠시 멈췄어. 지금까지 나눈 대화에 이어 부담 없이 짧게 말을 걸어 줘. 대답을 강요하거나 이미 한 질문을 그대로 반복하지 마.',{speak:true});},refreshConnection,say:fixedSay,notifyActivity:()=>pio.notifyActivity(),listenOnce,stop,
  beginEmergency(){emergency=true;safetyConversation=false;conversationEnabled=true;stop();world.setMode('idle');},
  endEmergency(){emergency=false;safetyConversation=false;conversationEnabled=true;world.setMode('lead');},
  setSafetyConversation(value){safetyConversation=!!value;},
  setConversationEnabled(value){conversationEnabled=!!value;if(!value)stop();},
  emergency(text){emergency=true;return fixedSay(text,{motion:'warn'});},
  ask(text){if(!canTalk())return Promise.resolve({ok:false,error:'conversation-blocked'});syncStage(session.state);return pio.ask(text);},async enter(){await pio.enter({bounce:false});},async exit(){stop();await pio.exit();},
  pause(value){if(canUseResultChat(session.state,ui))return;if(value){const wanted=introMicWanted;if(isIntroConversation(session.state))session.state.intro.mic='paused';pio.mic.disable();if(status.phase==='thinking')stop();else tts.pause();introMicWanted=wanted;}else{tts.resume();handsFree?.update();}},
  reactToQuake(){status.emergencyReaction='script';return fixedSay(REACTION_FALLBACK,{motion:'warn'});},
  openSafeConversation(){emergency=false;safetyConversation=false;conversationEnabled=true;syncStage(session.state);tts.resume();return startIntroConversation();},
  update(dt){handsFree?.update();if(!ui.paused)for(const w of dialogueWaiters){w.remaining-=dt;if(!['speaking','thinking'].includes(status.phase)||w.remaining<=0){dialogueWaiters.delete(w);w.resolve();}}world.update(dt,{paused:ui.paused,recoveryBlocked:session.state.shaking||session.state.route?.phase==='descending'||['briefing','await-rise','rising'].includes(session.state.preparation?.phase),nearDoor:doors.some(d=>Math.abs(d.openingCenter.y-rig.position.y)<2.5&&Math.hypot(d.openingCenter.x-rig.position.x,d.openingCenter.z-rig.position.z)<2),onRelocate:detail=>session.action('pio_relocated',detail),conversing:['speaking','thinking'].includes(status.phase),doorStamp:doors.map(d=>`${d.id}:${d.open}:${Math.round(d.progress*8)}`).join(',')});},
  configureVoice(value){tts.configure(saveVoice(window.localStorage,{...tts.settings,...value}));return tts.settings;},
  getState(){return {...status,microphone:{state:handsFree?.last,muted:handsFree?.muted,error:handsFree?.failed},voiceSettings:tts.settings,pio:pio.getState(),world:world.getState(),voices:tts.listVoices(),voice:tts.diagnostics};},
  destroy(){handsFree?.destroy();micButton?.remove();document.removeEventListener('visibilitychange',onVisibility);stop();off.forEach(fn=>fn());document.removeEventListener('keydown',onKey);captions.destroy();pio.destroy();}};
 micButton=document.createElement('button');micButton.type='button';micButton.className='pio-mic-status';micButton.dataset.pioIgnore='true';micButton.innerHTML='<span aria-hidden="true">🎙</span><span class="pio-mic-label"></span>';document.body.append(micButton);
 handsFree=new HandsFreeVoice({mic:pio.mic,allowed:()=>session.state.started&&canTalk()&&!document.hidden,configured:()=>status.configured,phase:()=>status.phase,render:({state,label,muted})=>{status.microphone=state;micButton.dataset.state=state;micButton.setAttribute('aria-label',label+' · 클릭하여 마이크 전환');micButton.setAttribute('aria-pressed',String(muted));micButton.querySelector('.pio-mic-label').textContent=label;}});
 micButton.onclick=()=>handsFree.toggle();
 const onVisibility=()=>handsFree.update();document.addEventListener('visibilitychange',onVisibility);handsFree.update();
 window.hixboxPio=bridge;
 return bridge;
}
