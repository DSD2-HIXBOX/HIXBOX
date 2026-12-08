import {isSafetyQuestion,SAFETY_REDIRECT} from './QuakeSafetyPolicy.js';
import {createWorldPio} from './PioWorldSprite.js';
import {createPio,aiProxy,ttsBrowser,sttBrowser} from '../agents/pio/index.js';
import '../agents/pio/pio.css';
import {connectPioCaptions,pioStage,pioAction} from './PioUIChannel.js';

export async function installPioBridge({ui,session,pc,notify,scene,rig,camera,collision,doors=[],scriptedOnly=false}){
 const base=import.meta.env.VITE_PIO_API_BASE||new URL('api/pio/',document.baseURI).href;
 const endpoint=name=>new URL(name,base.endsWith('/')?base:base+'/').href;
 const tts=ttsBrowser({lang:'ko-KR'});
 const world=await createWorldPio({scene,rig,camera,collision,assetBase:new URL('agents/ppio/',document.baseURI).href});
 const pio=createPio({container:document.body,assetBase:new URL('agents/ppio/',document.baseURI).href,cssHref:false,
  characterFactory:world.characterFactory,interactive:false,mouseFollow:false,
  beforeAsk:text=>{syncStage(session.state);if(ui.paused||!conversationEnabled||emergency&&!safetyConversation)return {blocked:true};if(session.state.shaking&&!isSafetyQuestion(text))return {reply:SAFETY_REDIRECT};if(scriptedOnly){notify('지정 대사 모드 · 실제 AI 대화 연결은 보류 중입니다.');return {blocked:true};}return null;},
  stages:[],idle:{enabled:false},tts,stt:sttBrowser({lang:'ko-KR'})});
 let conversationEnabled=true,emergency=false,safetyConversation=false;
 const status={conversationMode:scriptedOnly?'scripted':'ai',assets:'loading',api:'checking',configured:false,verified:false,model:null,phase:'idle',voicePlaying:false,lastTranscript:'',lastError:null};
 const updateWave=value=>{status.voicePlaying=value;const wave=document.querySelector('.hix-agent .hix-wave');if(wave)wave.hidden=!value;};
 const captions=connectPioCaptions({pio,ui,tts,setSpeaking:updateWave});
 async function refreshConnection(){
  status.api='checking';status.verified=false;
  try{const response=await fetch(endpoint('health'),{signal:AbortSignal.timeout(3000)});if(!response.ok)throw Error('API 서버 응답 오류');const health=await response.json();
   if(typeof health.ai!=='boolean')throw Error('API 상태 형식 오류');
   status.configured=health.ai;status.model=health.model;status.api=scriptedOnly?'scripted-only':health.ai?'configured-unverified':'no-api-key';
   pio.setAI(!scriptedOnly&&health.ai?aiProxy({endpoint:endpoint('chat')}):null);
  }catch{status.configured=false;status.api='server-unavailable';pio.setAI(null);}
  return {...status};
 }
 const off=[pio.on('statechange',({phase})=>{status.phase=phase;document.querySelector('.hix-agent')?.setAttribute('aria-label',`삐오 · ${phase}`);}),
  pio.on('reply',()=>{status.verified=true;status.api='verified-response';}),
  pio.on('transcript',({text,final})=>{if(final)syncStage(session.state);status.lastTranscript=text;if(final)notify(`인식한 말: ${text}${status.configured?'':' · AI 대화는 연결되지 않았습니다.'}`);}),
  pio.on('error',error=>{status.lastError=error.code;if(['network','ai-failed','ai-bad-reply','no-ai'].includes(error.code)){status.verified=false;if(status.configured)status.api='request-failed';}
   const label={ 'no-ai':'AI 대화 미연결 · 서버 API 키를 확인하세요.','mic-denied':'마이크 권한이 거부되었습니다.','mic-unavailable':'이 브라우저는 마이크 음성 인식을 지원하지 않습니다.','tts-failed':'음성 재생 불가 · 자막으로 확인하세요.'};notify(label[error.code]||error.message||'삐오 연결 오류');})];
 const syncStage=state=>pio.setStage(pioStage(state),{speak:false});syncStage(session.state);
 off.push(session.subscribe(({event,state})=>{
  if(event.type==='stage_changed'){syncStage(state);if(state.shaking){emergency=true;stop();}if(state.shaking&&pio.visible)pio.playAnimation('warn').catch(()=>{});}
  if(event.type==='action'){pio.notifyActivity();pio.reportAction(pioAction(event),{speak:false});if(event.result!=='neutral')pio.notifyEvent(`${event.action}: ${event.result} (${event.reason})`,{speak:false});}
  if(['zone_enter','zone_exit'].includes(event.type))pio.notifyActivity();
  if(event.type==='session_restarted'){emergency=false;safetyConversation=false;conversationEnabled=false;pio.mic.disable();pio.reset();world.reset({resume:pio.visible});captions.clear();syncStage(state);}
 }));
 try{await pio.ready;status.assets='ready';await refreshConnection();}catch(error){off.forEach(fn=>fn());captions.destroy();pio.destroy();throw error;}
 function stop(){pio.mic.disable();pio.stop();captions.clear();}
 function listenOnce(){if(!conversationEnabled||emergency&&!safetyConversation){notify('현재는 삐오의 안내를 먼저 들어 주세요.');return false;}if(ui.paused){notify('체험을 재개한 후 마이크를 켜 주세요.');return false;}return pio.mic.listenOnce();}
 const onKey=e=>{if(e.code==='KeyV'&&!e.repeat&&pc.active&&!pc.inputLocked&&!e.target?.closest?.('button,input,select,textarea')){e.preventDefault();listenOnce();}};
 document.addEventListener('keydown',onKey);
 const bridge={pio,world,status,tts,refreshConnection,say:captions.say,notifyActivity:()=>pio.notifyActivity(),listenOnce,stop,
  beginEmergency(){emergency=true;safetyConversation=false;conversationEnabled=true;stop();world.setMode('idle');},
  endEmergency(){emergency=false;safetyConversation=false;conversationEnabled=true;world.setMode('lead');},
  setSafetyConversation(value){safetyConversation=!!value;},
  setConversationEnabled(value){conversationEnabled=!!value;if(!value)stop();},
  emergency(text){emergency=true;stop();return captions.say(text,{motion:'warn'});},
  ask(text){if(!conversationEnabled||emergency&&!safetyConversation||ui.paused)return Promise.resolve({ok:false,error:'conversation-blocked'});syncStage(session.state);return pio.ask(text);},async enter(){await pio.enter({bounce:false});},async exit(){stop();await pio.exit();},
  pause(value){if(value){pio.mic.disable();if(status.phase==='thinking')stop();else tts.pause();}else tts.resume();},
  update(dt){world.update(dt,{paused:ui.paused,conversing:['speaking','listening','thinking'].includes(status.phase),doorStamp:doors.map(d=>`${d.id}:${d.open}:${Math.round(d.progress*8)}`).join(',')});},
  getState(){return {...status,pio:pio.getState(),world:world.getState(),voices:tts.listVoices()};},
  destroy(){stop();off.forEach(fn=>fn());document.removeEventListener('keydown',onKey);captions.destroy();pio.destroy();}};
 window.hixboxPio=bridge;
 return bridge;
}
