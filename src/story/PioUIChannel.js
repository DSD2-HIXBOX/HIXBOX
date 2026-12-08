// One caption owner and one audio producer: Pio speaks, Common UI presents.
export function connectPioCaptions({pio,ui,tts,setSpeaking=()=>{}}){
 let shown=null,expression;const pending=new Map(),off=[];
 off.push(pio.on('subtitle',line=>{
  shown=line.id;let resolve;const finished=new Promise(r=>resolve=r);pending.set(line.id,resolve);
  ui.speak({text:line.text,expression,timeoutMs:120000},{name:'삐오',play:({volume}={})=>{tts.configure?.({volume:volume??1});return {finished,
   pause:()=>tts.pause?.(),resume:()=>tts.resume?.(),stop:()=>{},setVolume:v=>tts.configure?.({volume:v})};}});
  setSpeaking(false);expression=undefined;
 }));
 off.push(pio.on('speechstart',({id})=>{if(id===shown)setSpeaking(true);}));
 off.push(pio.on('speechend',({id})=>{if(id===shown)setSpeaking(false);}));
 off.push(pio.on('subtitleend',({id})=>{pending.get(id)?.();pending.delete(id);if(id===shown){shown=null;setSpeaking(false);}}));
 function clear(){shown=null;for(const resolve of pending.values())resolve();pending.clear();ui.dismissSpeech();setSpeaking(false);}
 return {say(text,options={}){expression=options.expression;return pio.say(text,{motion:options.motion??(options.expression==='incorrect'?'warn':'none')});},clear,
  destroy(){for(const fn of off)fn();clear();}};
}
export function pioStage(state){return {id:`hixbox-${state.stage}`,label:state.stageName,detail:`HIXBOX가 관리하는 현재 단계: ${state.stageName}. 현재 위치 ${JSON.stringify(state.position)}. 마지막 행동 ${JSON.stringify(state.lastAction)}. 지진 상태 ${JSON.stringify(state.quake??null)}. 지진 중에는 안전 질문에만 짧게 답하고 다른 질문에는 몸 보호를 우선 안내한다. 지정 대사를 바꾸거나 정답/단계를 선언하지 않는다. 단계와 판정은 HIXBOX만 변경한다.`,stayStillOk:state.shaking};}
export function pioAction(event){return {id:event.action,label:event.action,result:event.result==='incorrect'?'wrong':event.result,detail:event.reason};}
