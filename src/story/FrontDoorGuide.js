import {Vector3} from 'three';
export function classroomFrontDoor(doors){return doors.find(d=>d.config.side==='front')??doors.slice().sort((a,b)=>a.openingCenter.z-b.openingCenter.z)[0]??null;}
// Open before entering the sweep. Cross on the moving leaf's aperture centre,
// then turn only after the unchanged actor clears the original frame.
export function createFrontDoorGuide({agent,door,onAutoOpen=()=>{}}){
 let phase='inactive',requested=false;
 const floor=5.7496,opening=door?.openingCenter;
 const wait=opening?new Vector3(opening.x-1.05,floor,opening.z+.65):null;
 const outside=opening?new Vector3(40.05,floor,opening.z+1.3):null;
 function command(goal,waypoints=[]){agent?.world.setMovementHold?.(false);agent?.world.setWalkWhileSpeaking?.(true);agent?.world.guideTo(goal,{waypoints});}
 return {get phase(){return phase;},get awaitingJoin(){return !!door&&phase!=='joined';},door,wait,outside,
  diagnostics(){return {automatic:requested,reserved:!!door?.autoReserved,destination:agent?.world.nav.destination?.toArray(),blocked:!!door?.blocked};},
  begin(){if(!agent||!door){phase='joined';return;}phase='to-front';requested=false;const nav=agent.world.nav;command(wait,[new Vector3(nav.position.x,floor,opening.z),new Vector3(wait.x,floor,opening.z)]);},
  update(preparation,player,{blocked=false,mayOpen=true,mayPass=true}={}){
   if(!agent||!door||phase==='inactive')return;const nav=agent.world.nav;
   if(phase==='joined'){if(player.x>opening.x+.5&&Math.abs(player.y-floor)<.3)door.autoReserved=false;return;}
   if(blocked||!mayOpen)return;
   if(!['briefing','await-rise','rising','active','complete'].includes(preparation))return;
   const near=Math.hypot(nav.position.x-opening.x,nav.position.z-opening.z)<1.9&&Math.abs(nav.position.y-floor)<.2;
   if(!requested&&near){requested=true;door.autoReserved=true;const changed=!door.open;if(door.requestOpen)door.requestOpen();else{door.open=true;door.blocked=false;}if(changed)onAutoOpen(door);}
   if(requested){door.open=true;if(phase==='to-front'&&nav.position.distanceTo(wait)<.2){phase='waiting';agent.world.setMode('idle');}}
   if(requested&&door.progress>.98&&mayPass&&['to-front','waiting'].includes(phase)){
    phase='joining';command(outside,[new Vector3(opening.x-.6,floor,opening.z),new Vector3(opening.x+.6,floor,opening.z)]);
   }
   if(phase==='joining'&&nav.mode!=='guide')command(outside,nav.position.x<opening.x+.5?[new Vector3(opening.x-.6,floor,opening.z),new Vector3(opening.x+.6,floor,opening.z)]:[]);
   if(phase==='joining'&&nav.position.x>39.45&&nav.position.z>=opening.z+.8&&Math.abs(nav.position.y-floor)<.2){phase='joined';agent.world.setWalkWhileSpeaking?.(false);agent.world.setMovementHold?.(false);}
  },
  reset(){phase='inactive';requested=false;if(door)door.autoReserved=false;agent?.world.setMovementHold?.(false);agent?.world.setWalkWhileSpeaking?.(false);}
 };
}
