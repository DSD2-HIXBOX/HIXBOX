import {Vector3} from 'three';
export const PIO_SPACE=Object.freeze({minimum:1.2,retreat:1.65,comfortable:1.95});
// Actor-only clearance. Authored walls, floor, doors and player capsule stay unchanged.
export class PioPersonalSpace {
 constructor(nav){
  this.nav=nav;this.reset();
  this.comfortMinimum=PIO_SPACE.minimum;
  this.obstacle={intersects:(x,y,z)=>{
   const n=this.nav;
   if(!n.visible||!n.placed||!this.lineClear||Math.abs(y-n.position.y)>.4)return false;
   const next=Math.hypot(x-n.position.x,z-n.position.z),
    current=this.player?Math.hypot(this.player.x-n.position.x,this.player.z-n.position.z):Infinity;
   return next<this.comfortMinimum&&next<current-.0001;
  }};
 }
 reset(){this.player=null;this.previous=null;this.lineClear=false;this.checkAge=1;this.retreating=false;this.linePlayer=null;this.lineActor=null;this.doorStamp=null;}
 update(dt,player,{blocked=false,doorStamp='',nearDoor=false}={}){
  this.comfortMinimum=nearDoor?.55:PIO_SPACE.minimum;
  const n=this.nav,c=n.collision,travel=this.previous?player.distanceTo(this.previous):0;
  this.previous=player.clone();this.player=player.clone();c.setPlayer(player);
  const distance=Math.hypot(n.position.x-player.x,n.position.z-player.z);this.checkAge+=dt;
  if(!n.placed||!n.visible||distance>PIO_SPACE.comfortable+.3||Math.abs(player.y-n.position.y)>.3){this.lineClear=false;this.retreating=false;return false;}
  if(nearDoor&&n.mode==='guide'&&distance>=.65){this.retreating=false;return false;}
  if(this.checkAge>.15&&(!this.linePlayer||player.distanceTo(this.linePlayer)>.08||!this.lineActor||n.position.distanceTo(this.lineActor)>.08||doorStamp!==this.doorStamp)){this.checkAge=0;this.linePlayer=player.clone();this.lineActor=n.position.clone();this.doorStamp=doorStamp;this.lineClear=!!c.geometryOnly(()=>c.trace(player,n.position));}
  if(distance>=PIO_SPACE.comfortable)this.retreating=false;
  if(distance<PIO_SPACE.retreat)this.retreating=true;
  if(blocked||!dt||!this.retreating||n.mode==='stop'||!this.lineClear)return false;
  const away=n.position.clone().sub(player).setY(0).normalize();
  if(!away.lengthSq())away.copy(n.direction).negate();
  const speed=Math.min(4.2,Math.max(1.8,travel/dt+.4)),step=speed*Math.min(dt,.05);
  for(const angle of[0,.55,-.55,1.1,-1.1]){
   const direction=away.clone().applyAxisAngle(new Vector3(0,1,0),angle),
    candidate=n.position.clone().addScaledVector(direction,step),floor=c.floor(candidate);
   if(floor===null||Math.abs(floor-n.position.y)>.12)continue;candidate.y=floor;
   if(candidate.distanceTo(player)<=n.position.distanceTo(player)+.0001||!c.clear(candidate)||!c.trace(n.position,candidate))continue;
   const before=n.position.clone();n.position.copy(candidate);n.distanceMoved=n.position.distanceTo(before);
   n.speed=n.distanceMoved/dt;n.moving=true;
   const target=Math.atan2(player.x-n.position.x,player.z-n.position.z),delta=Math.atan2(Math.sin(target-n.heading),Math.cos(target-n.heading));
   n.heading+=Math.max(-6*dt,Math.min(6*dt,delta));
   n.lastPlayer=player.clone();n.path=[];n.planner.reset();n.goal=null;n.resolvedFor=null;
   n.waitingReason='maintaining-personal-space';return true;
  }return false;
 }
}
