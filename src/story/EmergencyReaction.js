export const REACTION_FALLBACK='어? 잠깐! 지진이야!';
// Prepared silently against a versioned dialogue snapshot; story never waits for AI.
export class EmergencyReaction {
 constructor(prepare){this.prepare=prepare;this.reset();}
 reset(){this.controller?.abort();this.controller=null;this.epoch=(this.epoch??0)+1;this.attempts=0;this.cached=null;this.revision=null;}
 prefetch(state,revision){
  if(state.stage!==1||state.intro.phase!=='free'||state.intro.freeSeconds<24||state.intro.freeSeconds>28.5||this.revision===revision||this.attempts>=2)return false;
  this.controller?.abort();this.cached=null;this.revision=revision;this.attempts++;
  const token=++this.epoch,controller=this.controller=new AbortController();
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(3500)]);
  Promise.resolve().then(()=>this.prepare(signal)).then(reply=>{
   if(token!==this.epoch||signal.aborted)return;
   const text=reply?.say?.trim();
   if(text&&text.length<=30&&text.includes('지진'))this.cached={text,revision};
  }).catch(()=>{});return true;
 }
 take(revision){const cached=this.cached?.revision===revision?this.cached:null;this.controller?.abort();this.epoch++;this.cached=null;return {text:cached?.text??REACTION_FALLBACK,source:cached?'ai':'fallback'};}
}
