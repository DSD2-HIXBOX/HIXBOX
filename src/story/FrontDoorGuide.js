import {Vector3} from 'three';
export function classroomFrontDoor(doors){return doors.find(d=>d.config.side==='front')??doors.slice().sort((a,b)=>a.openingCenter.z-b.openingCenter.z)[0]??null;}
// Stable authored front door. No nearest-door switching or distance leash while
// Pio goes ahead inside the classroom; the original door slabs remain solid.
export function createFrontDoorGuide({agent,door}){
 let phase='inactive';
 const floor=5.7496,opening=door?.openingCenter;
 const wait=opening?new Vector3(opening.x-.85,floor,opening.z+.65):null;
 const outside=opening?new Vector3(40.05,floor,opening.z):null;
 function command(goal,waypoints=[]){agent?.world.setMovementHold?.(false);agent?.world.setWalkWhileSpeaking?.(true);agent?.world.guideTo(goal,{waypoints});}
 return {get phase(){return phase;},get awaitingJoin(){return !!door&&phase!=='joined';},door,wait,outside,diagnostics(){const n=agent?.world.nav;if(!n)return {};return {destination:n.destination?.toArray(),resolved:n.resolvedGoal?.toArray(),outsideClear:outside&&n.collision.clear(outside),hits:outside&&n.collision.run(b=>b.meshes.flatMap((m,i)=>m.intersects(outside.x,outside.y,outside.z,b.height,b.radius)?[{i,type:m.constructor.name}]:[]))};},
  begin(){if(!agent||!door){phase='joined';return;}phase='to-front';const nav=agent.world.nav;command(wait,[new Vector3(nav.position.x,floor,opening.z),new Vector3(wait.x,floor,opening.z)]);},
  update(preparation,player,{blocked=false}={}){if(!agent||!door||phase==='inactive'||phase==='joined'||blocked)return;const nav=agent.world.nav;
   if(preparation==='complete'&&nav.position.x>39.45&&Math.abs(nav.position.y-floor)<.2){phase='joined';agent.world.setWalkWhileSpeaking?.(false);agent.world.setMovementHold?.(false);return;}
   if(phase==='to-front'&&nav.position.distanceTo(wait)<.2){phase='waiting';agent.world.setMode('idle');agent.world.setWalkWhileSpeaking?.(false);}
   if(preparation==='complete'&&door.open&&door.progress>.93&&['to-front','waiting'].includes(phase)){phase='joining';command(outside,[new Vector3(opening.x-.55,floor,opening.z)]);}
   if(phase==='joining'&&nav.mode!=='guide')command(outside,nav.position.x<opening.x-.45?[new Vector3(opening.x-.55,floor,opening.z)]:[]);
   if(phase==='joining'&&nav.position.x>39.45&&Math.abs(nav.position.y-floor)<.2){phase='joined';agent.world.setWalkWhileSpeaking?.(false);agent.world.setMovementHold?.(false);}
  },
  reset(){phase='inactive';agent?.world.setMovementHold?.(false);agent?.world.setWalkWhileSpeaking?.(false);}
 };
}
