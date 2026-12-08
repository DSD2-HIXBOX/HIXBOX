import {INTRO_DISTANCE} from './SchoolStart.js';
// Presentation adapter; authoritative progress and timer live in EarthquakeSession.
export const INTRO_LINE='안녕! 나는 삐오야. 앞으로 네 곁에서 안전을 도와줄 친구야. 궁금한 게 있다면 언제든 나에게 말을 걸어줘!';
export function createEarthquakeIntro({session,agent,rig}){
 let generation=0,spoken=false,goal=null;
 const off=session.subscribe(({event})=>{if(event.type==='session_restarted'){generation++;spoken=false;goal=null;}if(event.type==='step02_ready'&&!session.quakeEnabled){agent?.stop();agent?.setConversationEnabled(true);agent?.world.setMode('lead');}});
 function update(active){
  const intro=session.state.intro;if(!intro.enabled||!active||session.state.quake?.phase!=='inactive'&&session.state.quake?.enabled)return;
  if(intro.phase==='waiting'){session.beginIntro();agent?.world.setSpawnDistance?.(INTRO_DISTANCE.spawn);agent?.setConversationEnabled(false);agent?.enter();}
  if(intro.phase==='approaching'&&agent){
   const nav=agent.world.nav;if(!nav.placed)return;
   if(!goal){const direction=nav.position.clone().sub(rig.position).setY(0).normalize();goal=rig.position.clone().addScaledVector(direction,INTRO_DISTANCE.stop);const floor=nav.collision.floor(goal);if(floor!==null)goal.y=floor;agent.world.guideTo(goal);}
   if(nav.mode==='idle'&&!nav.moving){session.introPhase('greeting');agent.world.setMode('talk');}
  }else if(intro.phase==='approaching'&&!agent){session.introPhase('greeting');}
  if(intro.phase==='greeting'&&!spoken){spoken=true;const token=generation;
   if(!agent){session.greetingFinished('no-tts');return;}
   agent.say(INTRO_LINE,{motion:'greet'}).then(result=>{if(token!==generation)return;session.greetingFinished(result.reason);if(session.state.intro.phase==='free'){agent.world.setMode('lead');agent.setConversationEnabled(true);}});
  }
 }
 return {update,destroy:off};
}
