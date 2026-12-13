export const INTRO_TIMING=Object.freeze({minimum:10,maximum:22,approach:2,greeting:16,question:3.5});
export const INTRO_FREE_SECONDS=0; // State/API compatibility; no free-chat countdown.
export const INTRO_LINE='안녕! 나는 삐오야. 오늘 너의 지진 대피 훈련을 도와줄 안전 친구야! 궁금한 게 있거나 도움이 필요하면 언제든 나에게 말을 걸어줘!';
export const INTRO_QUESTION='지진은 갑자기 일어날 수 있어. 만약 지금 땅이 흔들리면, 어디로 몸을 피하는 게 안전할까?';
export const isIntroConversation=s=>s.stage===1&&s.intro.enabled&&s.intro.phase==='free'&&!s.shaking;
export function initialIntro(enabled){return {enabled,phase:'waiting',elapsed:0,phaseElapsed:0,questionInterrupted:false,freeSeconds:0,speechResult:null,questionResult:null,step02Ready:false,userTurns:0,aiTurns:0,silencePrompts:0,lastConversationSeconds:0,lastConversationAt:null,mic:'inactive'};}
export const introConversationMethods={
 greetingFinished(reason){const i=this.state.intro;if(i.phase!=='greeting'||!['completed','error','no-tts','timeout'].includes(reason))return false;this.introPhase('question',{speechResult:reason});return true;},
 questionFinished(reason){const i=this.state.intro;if(i.phase!=='question')return false;i.questionResult=reason;return true;},
 updateIntro(dt){const i=this.state.intro;if(!['approaching','greeting','question','free'].includes(i.phase))return;
  i.elapsed=Math.min(INTRO_TIMING.maximum,i.elapsed+dt);i.phaseElapsed+=dt;
  if(i.phase==='approaching'&&i.phaseElapsed>=INTRO_TIMING.approach)this.introPhase('greeting');
  if(i.phase==='greeting'&&i.phaseElapsed>=INTRO_TIMING.greeting)this.greetingFinished('timeout');
  if(i.elapsed>=INTRO_TIMING.maximum||i.phase==='question'&&i.elapsed>=INTRO_TIMING.minimum&&i.phaseElapsed>=INTRO_TIMING.question){i.questionInterrupted=i.phase==='question';this.finishIntro();}
 },
 introConversationActivity(kind,detail={}){if(!isIntroConversation(this.state))return;const i=this.state.intro;i.lastConversationAt=this.now();if(kind==='user')i.userTurns++;if(kind==='ai')i.aiTurns++;this.emit('intro_conversation',{kind,...detail});},
 introSilencePrompt(){return false;}
};
