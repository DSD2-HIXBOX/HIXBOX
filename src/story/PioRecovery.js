import {Vector3} from 'three';
// A relocation is a last resort on a clear, level, connected walking surface.
// Sweeps from BOTH actors reject furniture, walls, closed doors and stair wells.
export class PioRecovery {
 constructor(){this.reset();}
 reset(){this.previous=null;this.direction=new Vector3(0,0,-1);this.age=0;this.cooldown=0;this.count=0;this.last=null;}
 update(dt,nav,player,view,{blocked=false}={}){const movement=this.previous?player.clone().sub(this.previous).setY(0):new Vector3();this.previous=player.clone();this.cooldown=Math.max(0,this.cooldown-dt);if(movement.length()>.0002)this.direction.copy(movement).normalize();
  const relative=player.clone().sub(nav.position),behind=relative.dot(this.direction),well=p=>(nav.collision.source.navigation.wells??[]).some(w=>p.x>=w.min[0]-.3&&p.x<=w.max[0]+.3&&p.z>=w.min[2]-.3&&p.z<=w.max[2]+.3);
  if(blocked||!nav.placed||!nav.visible||!['lead','guide'].includes(nav.mode)||Math.abs(relative.y)>.22||relative.length()<6||behind<4||well(player)||well(nav.position)||!dt){this.age=0;return null;}
  // Camera rotation alone never initiates relocation.
  if(movement.length()>.0002)this.age+=dt;else if(!this.age)return null;
  if(this.age<.7||this.cooldown)return null;this.age=0;this.cooldown=12;
  const side=new Vector3(-this.direction.z,0,this.direction.x),forward=view.clone().setY(0).normalize(),c=nav.collision,final=nav.mode==='guide'?(nav.waypoints.at(-1)??nav.destination):null;
  for(const radius of[1.25,1.55])for(const sign of[1,-1])for(const along of[-.3,0,.3]){const candidate=player.clone().addScaledVector(side,radius*sign).addScaledVector(this.direction,along),floor=c.floor(candidate);if(floor===null||Math.abs(floor-player.y)>.12)continue;candidate.y=floor;const to=candidate.clone().sub(player);if(forward.dot(to.clone().normalize())>.4||well(candidate)||!c.clear(candidate))continue;if(final&&candidate.distanceTo(final)>nav.position.distanceTo(final)-.4)continue;
   const safe=c.geometryOnly(()=>c.trace(player,candidate)&&c.trace(nav.position,candidate));if(!safe)continue;const from=nav.position.clone();nav.position.copy(candidate);nav.path=[];nav.planner.reset();nav.goal=null;nav.failedAt=null;nav.resolvedFor=null;nav.resolvedGoal=null;nav.speed=0;nav.lastPlayer=player.clone();nav.direction.copy(this.direction);
   // Drop passed intermediate waypoints, but preserve the final waiting point.
   if(nav.mode==='guide')while(nav.waypoints.length&&nav.destination&&nav.destination.clone().sub(player).dot(this.direction)<-.5)nav.destination=nav.waypoints.shift();
   this.count++;this.last={from:from.toArray(),to:candidate.toArray()};return this.last;
  }return null;
 }
}
