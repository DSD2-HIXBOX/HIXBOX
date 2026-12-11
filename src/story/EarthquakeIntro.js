import {INTRO_DISTANCE} from './SchoolStart.js';
export {INTRO_LINE,INTRO_QUESTION} from './IntroConversation.js';
import {INTRO_LINE,INTRO_QUESTION} from './IntroConversation.js';
// Presentation follows the session clock; speech, API and answers cannot stall it.
export function createEarthquakeIntro({session,agent,rig}){
 let generation=0,spoken=false,asked=false,goal=null;
 const off=session.subscribeRuntime(({event})=>{
  if(event.type==='session_restarted'){generation++;spoken=asked=false;goal=null;}
  if(event.type==='step02_ready'){generation++;agent?.stop();agent?.setConversationEnabled(false);if(!session.quakeEnabled)agent?.world.setMode('lead');}
 });
 const valid=(token,phase)=>token===generation&&session.state.intro.phase===phase;
 function update(active){
  const intro=session.state.intro;if(!intro.enabled||!active||session.state.quake?.phase!=='inactive'&&session.state.quake?.enabled)return;
  if(intro.phase==='waiting'){session.beginIntro();agent?.world.setSpawnDistance?.(INTRO_DISTANCE.spawn);agent?.setConversationEnabled(false);agent?.enter();}
  if(intro.phase==='approaching'&&agent){
   const nav=agent.world.nav;if(!nav.placed)return;
   if(!goal){const direction=nav.position.clone().sub(rig.position).setY(0).normalize();goal=rig.position.clone().addScaledVector(direction,INTRO_DISTANCE.stop);const floor=nav.collision.floor(goal);if(floor!==null)goal.y=floor;agent.world.guideTo(goal);}
   if(nav.mode==='idle'&&!nav.moving)session.introPhase('greeting');
  }else if(intro.phase==='approaching'&&!agent)session.introPhase('greeting');
  if(intro.phase==='greeting'&&!spoken){spoken=true;agent?.world.setMode('talk');const token=generation;Promise.resolve(agent?agent.say(INTRO_LINE,{motion:'greet'}):{reason:'no-tts'}).then(result=>{if(valid(token,'greeting'))session.greetingFinished(result.reason);});}
  if(intro.phase==='question'&&!asked){asked=true;const token=generation;Promise.resolve(agent?agent.say(INTRO_QUESTION):{reason:'no-tts'}).then(result=>{if(valid(token,'question'))session.questionFinished(result.reason);});}
 }
 return {update,destroy(){generation++;off();}};
}
