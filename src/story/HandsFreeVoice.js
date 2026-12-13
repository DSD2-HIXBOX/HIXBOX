// Event/state-driven microphone lifecycle. No API calls and no permanent audio stream.
export class HandsFreeVoice{
 constructor({mic,allowed,configured,phase,render}){Object.assign(this,{mic,allowed,configured,phase,render});this.muted=false;this.failed=null;this.destroyed=false;this.last='';}
 error(code){if(['mic-denied','mic-unavailable'].includes(code)){this.failed=code;this.mic.disable();}}
 update(){
  if(this.destroyed)return;
  const available=this.mic.available,allowed=this.allowed()&&this.configured()&&available&&!this.muted&&!this.failed;
  if(!allowed&&this.mic.enabled)this.mic.disable();
  if(allowed&&!this.mic.enabled)this.mic.enable({mode:'continuous'});
  const phase=this.phase();
  const state=this.muted||this.failed||!available?'muted':!this.configured()?'offline':!this.allowed()?'waiting':phase==='thinking'?'thinking':phase==='speaking'?'speaking':this.mic.listening?'listening':'waiting';
  const labels={muted:this.failed==='mic-denied'?'마이크 권한 거부 · V키로 재시도':'마이크 꺼짐',offline:'AI 미연결',waiting:'마이크 대기',thinking:'AI 응답 중',speaking:'삐오 안내 중',listening:'음성 인식 중'};
  if(state!==this.last){this.last=state;this.render({state,label:labels[state],muted:this.muted||!!this.failed});}
 }
 toggle(){if(this.failed){this.muted=false;this.failed=null;}else this.muted=!this.muted;this.update();}
 manual(){if(!this.allowed()||!this.configured()||!this.mic.available)return false;this.muted=false;this.failed=null;this.mic.disable();return this.mic.listenOnce();}
 reset(){this.mic.disable();this.last='';}
 destroy(){this.destroyed=true;this.mic.disable();}
}
