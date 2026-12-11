// One caption owner and one audio producer: Pio speaks, Common UI presents.
export function connectPioCaptions({pio,ui,tts,setSpeaking=()=>{}}){
 let shown=null,expression;const pending=new Map(),off=[];
 off.push(pio.on('subtitle',line=>{
  if(pending.has(line.id)||shown===line.id)return;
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
export function pioStage(state){if(state.stage===1&&state.intro?.enabled)return {id:'hixbox-1',label:state.stageName,stayStillOk:true,detail:`[첫 만남] 아직 재난은 발생하지 않은 교실에서 안전 친구 삐오와 대화한다. ${state.intro.phase==='free'?'주제 제한 없는 자유 대화: 취미, 일상 등 무엇이든 실제 대화 맥락에 맞게 공감하고 답한다. 첫 질문은 지진을 경험한 적이 있는지였다. 어린이의 경험과 감정에 공감하고 앞선 답변에 이어 짧게 답하거나 자연스러운 추가 질문을 한다.':'게임이 정한 자기소개와 첫 질문을 듣는 중이다.'} 현재 위치 ${JSON.stringify(state.position)}. 이후 사건, 시간 제한, 지진 발생 시점, 단계 전환을 예고하지 않는다. 대화로 스토리나 미션을 변경하지 않는다.`};if(state.stage===7&&state.finale?.arrived&&state.finale.phase==='complete')return {id:'hixbox-safe-chat',label:'안전 구역 자유 대화',detail:'[안전 구역 자유 대화] 운동장 안전 구역에 도착했고 결과 평가가 끝났다. 주제 제한 없이 어린이의 말과 감정에 공감하며 짧게 대화한다. 스토리와 결과는 변경하지 않는다.'};return {id:`hixbox-${state.stage}`,label:state.stageName,detail:`[대피 중] HIXBOX가 관리하는 현재 단계: ${state.stageName}. 현재 위치 ${JSON.stringify(state.position)}. 마지막 행동 ${JSON.stringify(state.lastAction)}. 지진 상태 ${JSON.stringify(state.quake??null)}. 지진 중에는 안전 질문에만 짧게 답하고 다른 질문에는 몸 보호를 우선 안내한다. 지정 대사를 바꾸거나 정답/단계를 선언하지 않는다. 단계와 판정은 HIXBOX만 변경한다.`,stayStillOk:state.shaking};}
export function pioAction(event){return {id:event.action,label:event.action,result:event.result==='incorrect'?'wrong':event.result,detail:event.reason};}
