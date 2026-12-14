// Server-only text generation. Voice providers remain independent.
import {PIO_SYSTEM_PROMPT,parseReply} from '../../src/agents/pio/prompt.js';
export const GEMINI_MODEL='gemini-3.1-flash-lite';
const ENDPOINT='https://generativelanguage.googleapis.com/v1beta/models/';
const LIMITS={maxMessages:40,maxChars:2000};
const modelFor=env=>env.PIO_GEMINI_MODEL||GEMINI_MODEL;
export function validateMessages(messages){
 if(!Array.isArray(messages)||!messages.length)return 'messages must be a non-empty array';
 if(messages.length>LIMITS.maxMessages)return 'Too many messages';
 for(const m of messages){if(!m||!['user','assistant'].includes(m.role))return 'Invalid role';if(typeof m.content!=='string'||!m.content.trim()||m.content.length>LIMITS.maxChars)return 'Invalid message content';}
 if(messages[0].role!=='user'||messages.at(-1).role!=='user')return 'Conversation must start and end with user';
 return null;
}
export function health(env=process.env){return {ok:true,provider:'gemini',ai:!!env.GEMINI_API_KEY,keyConfigured:!!env.GEMINI_API_KEY,model:modelFor(env),modelSupported:modelFor(env)===GEMINI_MODEL,tts:false,automaticPaidFallback:false,accountTier:'unverified'};}
export async function chat(messages,env=process.env,{signal}={}){
 const problem=validateMessages(messages);if(problem)return {status:400,body:{error:problem,code:'bad-request'}};
 if(!env.GEMINI_API_KEY)return {status:503,body:{error:'서버에 GEMINI_API_KEY가 설정되지 않았습니다.',code:'no-api-key'}};
 const model=modelFor(env);if(model!==GEMINI_MODEL)return {status:400,body:{error:'확인된 무료 Flash 모델 설정을 사용해 주세요.',code:'unsupported-model'}};
 let response;const cancellation=new AbortController(),abort=()=>cancellation.abort();
 const timeout=setTimeout(abort,Math.min(60000,Math.max(1000,Number(env.PIO_AI_TIMEOUT_MS)||20000)));
 if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 try{response=await fetch(ENDPOINT+model+':generateContent',{
  method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':env.GEMINI_API_KEY},
  body:JSON.stringify({systemInstruction:{parts:[{text:PIO_SYSTEM_PROMPT}]},contents:messages.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]})),generationConfig:{maxOutputTokens:Math.min(2048,Math.max(256,Number(env.PIO_MAX_TOKENS)||1024)),thinkingConfig:{thinkingLevel:'low'},responseMimeType:'application/json',responseJsonSchema:{type:'object',properties:{actions:{type:'array',maxItems:2,items:{type:'object',properties:{name:{type:'string',enum:['open_exit_door','guide_to_exit','wait_near_exit']},target:{type:'string'}},required:['name','target']}},say:{type:'string'},motion:{type:'string',enum:['none','greet','warn']},nudges:{type:'array',items:{type:'string'},maxItems:2}},required:['say','motion','nudges','actions']}}}),
  signal:cancellation.signal,redirect:'manual'
 });}catch(error){console.warn('pio-upstream-unreachable',{name:error?.name||'Error'});return {status:504,body:{error:'Gemini API에 연결하지 못했습니다.',code:'upstream-unreachable'}};}finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort);}
 // Never log upstream error text, request objects or credentials.
 if(!response.ok){if(response.status===429)return {status:429,body:{error:'Gemini 무료 사용량 또는 요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요. 유료 API로 전환하지 않습니다.',code:'quota-exceeded',upstreamStatus:429}};
  return {status:502,body:{error:response.status===401||response.status===403?'Gemini 키 권한 또는 API 사용 설정을 확인해 주세요.':`Gemini API 요청 실패(${response.status})`,code:'upstream-error',upstreamStatus:response.status}};}
 let data;try{data=await response.json();}catch{return {status:502,body:{error:'Gemini 응답을 읽지 못했습니다.',code:'invalid-reply'}};}
 const candidate=data.candidates?.[0];if(data.promptFeedback?.blockReason||candidate?.finishReason==='SAFETY')return {status:422,body:{error:'안전 정책에 따라 응답이 제한되었습니다.',code:'safety-blocked'}};
 if(candidate?.finishReason&&candidate.finishReason!=='STOP')return {status:502,body:{error:'Gemini 응답이 완성되지 않았습니다.',code:'incomplete-reply'}};
 const text=(candidate?.content?.parts??[]).filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('');const reply=parseReply(text);
 if(!reply)return {status:502,body:{error:'Gemini가 유효한 대화 응답을 반환하지 않았습니다.',code:'invalid-reply'}};
 return {status:200,body:{text:JSON.stringify(reply)}};
}
// Future AI TTS can be plugged in here without changing chat or browser STT.
export async function synthesizeSpeech(text,options={},env=process.env){return {status:501,body:{error:'전용 음성 합성 서비스는 아직 연결되지 않았습니다.',code:'tts-not-configured'}};}
