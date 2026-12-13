import {onAssemblySteps} from './SafeGround.js';
import {Vector3} from 'three';
import {ExploreCollision} from '../explore/ExploreCollision.js';

// Shares authored colliders and animated door slabs, never player body dimensions.
export class PioCollision {
 constructor(source,{radius=.24,height=1.05}={}){this.source=source;this.body=new ExploreCollision(source.navigation);this.body.radius=radius;this.body.height=height;this.assemblySteps=false;this.body.nearExit=(x,z,y)=>source.nearExit(x,z,y)||this.assemblySteps&&onAssemblySteps(x,z,y);this.player=null;this.escapeDistance=null;this.playerObstacle={intersects:(x,y,z,h,r)=>{
  const p=this.player;if(!p||y+h<=p.y+.08||y+.08>=p.y+this.source.height)return false;
  const d=(x-p.x)**2+(z-p.z)**2;if(this.escapeDistance!==null&&d>this.escapeDistance+1e-7)return false;
  return d<(r+this.source.radius+.06)**2;
 }};this.stairObstacle={intersects:(x,y,z,h,r)=>{
 const nav=this.source.navigation,well=nav.wells?.find(w=>x>=w.min[0]&&x<=w.max[0]&&z>=w.min[2]&&z<=w.max[2]&&y>=w.min[1]-.1&&y<=w.max[1]);if(!well)return false;
 const ramps=(nav.ramps??[]).filter(a=>a.well===well.id),inside=ramps.filter(a=>{const axis=a.axis==='x'?0:2,v=axis===0?x:z;return v>a.min[axis]+.02&&v<a.max[axis]-.02;});if(!inside.length)return false;
 return !inside.some(a=>{const axis=a.axis==='x'?0:2,cross=axis===0?2:0,v=axis===0?x:z,side=cross===0?x:z,t=Math.max(0,Math.min(1,(v-a.min[axis])/(a.max[axis]-a.min[axis]))),height=a.intercept!==undefined?Math.max(a.low,Math.min(a.high,a.measuredSlope*v+a.intercept)):a.low+(a.high-a.low)*(a.risingPositive?t:1-t);return side>=a.min[cross]+r+.01&&side<=a.max[cross]-r-.01&&Math.abs(height-y)<.42;});
 }};}
 run(fn){const s=this.source,b=this.body;b.navigation=s.navigation;b.staticCollider=s.staticCollider;b.outdoorSupport=s.outdoorSupport;if(this.meshSource!==s.meshes||this.meshCount!==s.meshes.length){this.meshSource=s.meshes;this.meshCount=s.meshes.length;this.geometryMeshes=[...s.meshes,this.stairObstacle];this.playerMeshes=[...this.geometryMeshes,this.playerObstacle];}b.meshes=this.player&&!this.ignorePlayer?this.playerMeshes:this.geometryMeshes;b.boxes=s.boxes;b.surfaces=s.surfaces;b.exits=s.exits;const clearance=s.staticCollider?.stepClearance;try{return fn(b);}finally{if(s.staticCollider)s.staticCollider.stepClearance=clearance;}}
 setAssemblySteps(value){this.assemblySteps=!!value;}
 geometryOnly(fn){const old=this.ignorePlayer;this.ignorePlayer=true;try{return fn();}finally{this.ignorePlayer=old;}}
 setPlayer(p){this.player=p?.clone()??null;}
 get radius(){return this.body.radius;}get height(){return this.body.height;}
 ground(p){return this.run(b=>{const values=[b.staticCollider?.floorAt(p.x,p.z,p.y),b.outdoorSupport?.floorAt(p.x,p.z,p.y)].filter(y=>y!==null&&y!==undefined&&Math.abs(y-p.y)<.32);return values.sort((a,b)=>Math.abs(a-p.y)-Math.abs(b-p.y))[0]??p.y;});}
 floor(p){return this.run(b=>b.floorAt(p.x,p.z,p.y));}
 clear(p){return this.run(b=>!b.blocked(p.x,p.y,p.z)&&b.floorAt(p.x,p.z,p.y)!==null);}
 move(p,dx,dz){const d=this.player?(p.x-this.player.x)**2+(p.z-this.player.z)**2:Infinity,safe=this.radius+this.source.radius+.06;this.escapeDistance=d<safe*safe?d:null;try{return this.run(b=>b.move(p,dx,dz));}finally{this.escapeDistance=null;}}
 trace(start,end,{heightTolerance=.32}={}){const p=start.clone(),distance=Math.hypot(end.x-start.x,end.z-start.z),steps=Math.max(1,Math.ceil(distance/.08));for(let i=1;i<=steps;i++){const x=start.x+(end.x-start.x)*i/steps,z=start.z+(end.z-start.z)*i/steps;this.move(p,x-p.x,z-p.z);if(Math.hypot(p.x-x,p.z-z)>.012)return null;}return Math.abs(p.y-end.y)<heightTolerance?p:null;}
}
class Heap{
 constructor(){this.items=[];}push(n){const a=this.items;a.push(n);let i=a.length-1;while(i){const p=(i-1)>>1;if(a[p].f<=n.f)break;a[i]=a[p];i=p;}a[i]=n;}
 pop(){const a=this.items,first=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&a[c+1].f<a[c].f)c++;if(a[c].f>=last.f)break;a[i]=a[c];i=c;}a[i]=last;}return first;}
 get length(){return this.items.length;}
}
const DELTAS=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
const key=(x,z,y)=>`${x},${z},${Math.round(y/.25)}`;
// Incremental A*: a small per-frame time/node budget prevents navigation hitches.
export class PioPathfinder{
 constructor(collision,{cell=.28,maxNodes=6500}={}){this.collision=collision;this.cell=cell;this.maxNodes=maxNodes;this.reset();}
 reset(){this.job=null;this.path=null;this.state='idle';this.expanded=0;}
 begin(start,goal,{alternatives=[]}={}){this.reset();if(!this.collision.clear(goal)){this.state='unreachable';return;}const direct=this.collision.trace(start,goal);if(direct){this.path=[direct];this.state='ready';return;}
 const player=this.collision.player;
 if(player){const dir=goal.clone().sub(start).setY(0).normalize(),side=new Vector3(-dir.z,0,dir.x);
  for(const sign of[1,-1]){const a=player.clone().addScaledVector(dir,-.75).addScaledVector(side,.66*sign),b=player.clone().addScaledVector(dir,.85).addScaledVector(side,.66*sign);
   const first=this.collision.trace(start,a,{heightTolerance:Infinity});if(!first)continue;const second=this.collision.trace(first,b,{heightTolerance:Infinity});if(!second)continue;const end=this.collision.trace(second,goal);if(end){this.path=[first,second,end];this.state='ready';return;}
  }
 }
 const x=Math.round(start.x/this.cell),z=Math.round(start.z/this.cell),first={x,z,p:start.clone(),g:0,parent:null};first.key=key(x,z,start.y);first.f=start.distanceTo(goal);const heap=new Heap();heap.push(first);this.job={goal:goal.clone(),goals:[goal,...alternatives].map(p=>p.clone()),heap,best:new Map([[first.key,0]]),closed:new Set()};this.state='planning';}
 step(options={}){return this.collision.geometryOnly(()=>this.expand(options));}
 expand({nodes=12,milliseconds=1}={}){if(!this.job)return;const until=performance.now()+milliseconds,j=this.job;
 for(let i=0;i<nodes&&performance.now()<until;i++){
  if(!j.heap.length||this.expanded>=this.maxNodes){this.state='unreachable';this.job=null;return;}
  const n=j.heap.pop();if(j.closed.has(n.key))continue;j.closed.add(n.key);this.expanded++;
  for(const goal of j.goals??[j.goal])if(n.p.distanceTo(goal)<this.cell*1.6){const end=this.collision.trace(n.p,goal);if(end){const route=[end];for(let t=n;t.parent;t=t.parent)route.push(t.p);this.path=route.reverse();this.job=null;this.state='ready';return;}}
  for(const[dx,dz]of DELTAS){const x=n.x+dx,z=n.z+dz,p=n.p.clone(),tx=x*this.cell,tz=z*this.cell;
   this.collision.move(p,tx-p.x,tz-p.z);if(Math.hypot(p.x-tx,p.z-tz)>.012)continue;
   const k=key(x,z,p.y);if(j.closed.has(k))continue;const g=n.g+n.p.distanceTo(p);if(g>=(j.best.get(k)??Infinity)-.00001)continue;
   j.best.set(k,g);j.heap.push({x,z,p,g,key:k,parent:n,f:g+p.distanceTo(j.goal)*1.04});
  }
 }
 }
}
export const PIO_MODES=Object.freeze(['idle','lead','guide','talk','stop']);
const turn=(a,b,limit)=>a+Math.max(-limit,Math.min(limit,Math.atan2(Math.sin(b-a),Math.cos(b-a))));
export class PioLocomotion{
 constructor(collision){this.collision=collision;this.planner=new PioPathfinder(collision);this.position=new Vector3();this.direction=new Vector3(0,0,-1);this.mode='lead';this.heading=0;this.visible=false;this.placed=false;this.speed=0;this.moving=false;this.distanceMoved=0;this.waitingReason=null;this.lastPlayer=null;this.goal=null;this.path=[];this.planAge=0;this.destination=null;this.waypoints=[];this.conversing=false;this.paused=false;this.doorStamp='';this.failedAt=null;this.blockedPlayer=null;this.lookGoal=null;this.lookPlayer=null;this.lookDirection=null;}
 setMode(mode){if(!PIO_MODES.includes(mode))throw Error('Unknown Pio movement mode');this.mode=mode;this.blockedPlayer=null;this.passingSide=null;this.waitingReason=null;this.path=[];this.planner.reset();this.goal=null;this.failedAt=null;this.lookGoal=null;this.lookPlayer=null;this.resolvedFor=null;this.resolvedGoal=null;this.resolvedPlayer=null;this.speed=0;}
 guideTo(point,{waypoints=[]}={}){this.setMode('guide');this.waypoints=[...waypoints.map(p=>new Vector3(...(Array.isArray(p)?p:[p.x,p.y,p.z]))),new Vector3(point.x??point[0],point.y??point[1],point.z??point[2])];this.destination=this.waypoints.shift();}
 spawn(player,forward=new Vector3(0,0,-1),{distance:preferredDistance=2}={}){
  this.collision.setPlayer(null);
  if(this.placed){this.visible=true;this.lastPlayer=player.clone();this.collision.setPlayer(player);return true;}
  const dir=forward.clone().setY(0).normalize();if(!dir.lengthSq())dir.set(0,0,-1);
  for(const distance of [...new Set([preferredDistance,2,1.75,1.5,1.25,1])])for(const angle of[0,.28,-.28,.55,-.55,.85,-.85]){
   const d=dir.clone().applyAxisAngle(new Vector3(0,1,0),angle),target=player.clone().addScaledVector(d,distance),p=this.collision.trace(player,target,{heightTolerance:Infinity});
   if(p&&this.collision.clear(p)){this.position.copy(p);this.direction.copy(dir);this.heading=Math.atan2(player.x-p.x,player.z-p.z);this.placed=true;this.visible=true;this.lastPlayer=player.clone();this.waitingReason=null;this.collision.setPlayer(player);return true;}

  }
  this.collision.setPlayer(player);this.waitingReason='no-safe-spawn';return false;
 }
 reset(){this.visible=false;this.placed=false;this.lastPlayer=null;this.path=[];this.goal=null;this.speed=0;this.moving=false;this.lookGoal=null;this.lookPlayer=null;this.resolvedFor=null;this.resolvedGoal=null;this.resolvedPlayer=null;this.failedAt=null;this.planAge=0;this.mode='lead';this.passingSide=null;this.destination=null;this.waypoints=[];this.planner.reset();}
 safeGoal(point){if(this.collision.clear(point))return point.clone();for(const radius of[.14,.28]){const candidates=[];for(let i=0;i<8;i++){const p=point.clone();p.x+=Math.cos(i*Math.PI/4)*radius;p.z+=Math.sin(i*Math.PI/4)*radius;const y=this.collision.floor(p);if(y===null||Math.abs(y-point.y)>.31)continue;p.y=y;if(this.collision.clear(p))candidates.push(p);}if(candidates.length)return candidates.sort((a,b)=>a.distanceToSquared(this.position)-b.distanceToSquared(this.position))[0];}return null;}
 forwardGoal(player){
  const straight=player.clone();for(let i=0;i<25;i++){const old=straight.clone();this.collision.move(straight,this.direction.x*.08,this.direction.z*.08);if(straight.distanceTo(old)<.015)break;}
  if(Math.hypot(straight.x-player.x,straight.z-player.z)>=.9&&this.collision.clear(straight))return straight;
  // The player may fit closer to a corridor wall than Pio. Try a parallel lane,
  // requiring a clear forward segment so the lead point cannot jump a wall.
  let y=player.y;for(let i=1;i<=25;i++){const p=player.clone().addScaledVector(this.direction,i*.08);p.y=y;const h=this.collision.floor(p);if(h!==null)y=h;}
  const right=new Vector3(-this.direction.z,0,this.direction.x);
  for(const side of[.28,-.28,.56,-.56,.84,-.84]){const p=player.clone().addScaledVector(this.direction,2).addScaledVector(right,side);p.y=y;const h=this.collision.floor(p);if(h===null)continue;p.y=h;const lane=player.clone().addScaledVector(right,side),ly=this.collision.floor(lane);if(ly===null)continue;lane.y=ly;
   if(this.collision.clear(p)&&this.collision.clear(lane)&&this.collision.trace(lane,p))return p;}
  return null;
 }

 update(dt,player,{paused=false,conversing=false,doorStamp=''}={}){
  dt=Math.min(Math.max(dt,0),.05);const oldPlayer=this.lastPlayer??player;const dx=player.x-oldPlayer.x,dz=player.z-oldPlayer.z,travel=Math.hypot(dx,dz);this.lastPlayer=player.clone();this.collision.setPlayer(player);this.distanceMoved=0;this.moving=false;
  if(!this.visible||!this.placed||!dt||paused||this.mode==='stop'){this.speed=0;return;}
  const face=()=>{this.heading=turn(this.heading,Math.atan2(player.x-this.position.x,player.z-this.position.z),dt*5);};
  if(conversing||this.mode==='talk'||this.mode==='idle'){this.speed=0;face();return;}
  if(this.mode==='lead'&&travel<.00015){this.speed=0;face();return;}
  if(this.blockedPlayer&&player.distanceTo(this.blockedPlayer)<.12&&doorStamp===this.doorStamp&&this.waitingReason==='player-clearance'){this.speed=0;face();return;}this.blockedPlayer=null;
  const playerSpeed=Math.min(travel/dt,4.2);if(this.mode==='lead'&&travel>.00015)this.direction.set(dx,0,dz).normalize();
  const inWell=p=>(this.collision.source.navigation.wells??[]).some(w=>p.x>=w.min[0]&&p.x<=w.max[0]&&p.z>=w.min[2]&&p.z<=w.max[2]&&p.y>=w.min[1]-.1&&p.y<=w.max[1]);
  const narrowStair=inWell(player)||inWell(this.position);if(narrowStair)this.passingSide=null;
  const separation=Math.hypot(this.position.x-player.x,this.position.z-player.z);
  if(!narrowStair&&this.mode==='lead'&&separation<.78&&Math.abs((this.position.x-player.x)*(-this.direction.z)+(this.position.z-player.z)*this.direction.x)<.45&&(this.position.x-player.x)*this.direction.x+(this.position.z-player.z)*this.direction.z>0){
   const side=new Vector3(-this.direction.z,0,this.direction.x);
   for(const sign of[1,-1]){const target=this.position.clone().addScaledVector(side,.55*sign),route=this.collision.trace(this.position,target,{heightTolerance:.32});if(!route||Math.hypot(route.x-player.x,route.z-player.z)<separation+.15)continue;
    const before=this.position.clone();this.collision.move(this.position,side.x*sign*1.6*dt,side.z*sign*1.6*dt);this.distanceMoved=Math.hypot(this.position.x-before.x,this.position.z-before.z);this.moving=this.distanceMoved>.0001;this.heading=turn(this.heading,Math.atan2(side.x*sign,side.z*sign),dt*6);this.speed=this.moving?1.6:0;this.path=[];this.goal=null;this.waitingReason='yielding-to-player';return;
   }
  }
  this.planAge+=dt;
  const changedDoor=doorStamp!==this.doorStamp;
  if(this.mode==='lead'&&(!this.lookGoal||!this.lookPlayer||player.distanceTo(this.lookPlayer)>.12||this.direction.dot(this.lookDirection??this.direction)<.94||changedDoor)){this.lookGoal=this.forwardGoal(player);this.lookPlayer=player.clone();this.lookDirection=this.direction.clone();}
  if(this.mode==='guide'&&this.destination&&(!this.resolvedFor||this.resolvedFor.distanceTo(this.destination)>.001||changedDoor||!this.resolvedGoal&&(!this.resolvedPlayer||player.distanceTo(this.resolvedPlayer)>.1))){this.resolvedGoal=this.safeGoal(this.destination);this.resolvedFor=this.destination.clone();this.resolvedPlayer=player.clone();}
  let desired=this.mode==='guide'?this.resolvedGoal:this.lookGoal;
  if(desired&&this.mode==='lead'&&!narrowStair){
   const side=new Vector3(-this.direction.z,0,this.direction.x),relative=this.position.clone().sub(player),along=relative.dot(this.direction),lateral=relative.dot(side);
   const supported=p=>{const h=this.collision.floor(p);if(h===null)return null;p.y=h;return this.collision.clear(p)?p:null;};
   if(!this.passingSide&&along<.3){const prefer=Math.sign(lateral)||1;for(const sign of[prefer,-prefer]){const lane=supported(desired.clone().addScaledVector(side,.66*sign)),shoulder=supported(player.clone().addScaledVector(this.direction,-.6).addScaledVector(side,.66*sign));if(lane&&shoulder&&this.collision.geometryOnly(()=>this.collision.trace(shoulder,lane))){this.passingSide=sign;break;}}}
   if(this.passingSide){if(along>1.5)this.passingSide=null;else{const goal=this.passingSide*lateral<.52?player.clone().addScaledVector(this.direction,-.6):desired.clone();desired=supported(goal.addScaledVector(side,.66*this.passingSide));}}
  }
  if(!desired){this.waitingReason='narrow-or-closed';this.speed=0;return;}
  if(Math.hypot(this.position.x-desired.x,this.position.z-desired.z)<.13&&Math.abs(this.position.y-desired.y)<.32){if(this.mode==='guide'){this.destination=this.waypoints.shift()??null;if(!this.destination)this.setMode('idle');}this.waitingReason=null;this.speed=0;face();return;}
  this.doorStamp=doorStamp;
  if(changedDoor){this.path=[];this.planner.reset();this.failedAt=null;}
  const changedGoal=!this.goal||desired.distanceTo(this.goal)>.65;
  if(changedGoal&&this.path.length&&this.planner.state!=='planning'){const direct=this.collision.trace(this.position,desired);if(direct){this.path=[direct];this.goal=desired.clone();this.planner.reset();}}
  if(this.planner.state!=='planning'&&!this.path.length&&(!this.failedAt||desired.distanceTo(this.failedAt)>.5||this.planAge>1.2)){
   this.goal=desired.clone();this.planner.begin(this.position,desired);this.planAge=0;
  }
  if(this.planner.state==='planning')this.planner.step();
  if(this.planner.state==='ready'&&this.planner.path){this.path=this.planner.path;this.planner.path=null;this.failedAt=null;}
  if(this.planner.state==='unreachable'){this.failedAt=this.goal?.clone();this.path=[];this.waitingReason='no-clear-path';this.speed=0;return;}
  if(!this.path.length){this.waitingReason='planning';this.speed=0;face();return;}
  while(this.path.length&&Math.hypot(this.path[0].x-this.position.x,this.path[0].z-this.position.z)<.05)this.path.shift();if(!this.path.length)return;
  const next=this.path[0],to=next.clone().sub(this.position);to.y=0;const distance=to.length();
  // Never squeeze through the player's body while routing around a narrow desk/door.
  if(next.y+this.collision.height>player.y+.08&&next.y+.08<player.y+this.collision.source.height&&Math.hypot(next.x-player.x,next.z-player.z)<this.collision.radius+.23){this.path=[];this.waitingReason='player-clearance';this.blockedPlayer=player.clone();this.speed=0;return;}
  const wantedHeading=Math.atan2(to.x,to.z),diff=Math.atan2(Math.sin(wantedHeading-this.heading),Math.cos(wantedHeading-this.heading));
  this.heading=turn(this.heading,wantedHeading,dt*6);const turnPower=Math.max(0,Math.cos(diff));
  const targetSpeed=(this.mode==='lead'?Math.min(4.2,Math.max(1.8,playerSpeed+.4)+Math.min(1.2,this.position.distanceTo(desired)*.9)):Math.min(4.2,Math.max(1.8,playerSpeed+.35)))*turnPower;
  this.speed+=Math.max(-dt*6,Math.min(dt*4,targetSpeed-this.speed));const step=Math.min(distance,this.speed*dt),before=this.position.clone();
  this.collision.move(this.position,to.x/distance*step,to.z/distance*step);this.distanceMoved=Math.hypot(this.position.x-before.x,this.position.z-before.z);this.moving=this.distanceMoved>.0001;
  if(!this.moving&&step>.002){this.path=[];this.goal=null;this.waitingReason=this.position.distanceTo(player)<.85?'player-clearance':'blocked-by-geometry';if(this.waitingReason==='player-clearance')this.blockedPlayer=player.clone();this.speed=0;}else this.waitingReason=null;
 }
 getState(){return {mode:this.mode,visible:this.visible,position:this.position.toArray(),heading:this.heading,moving:this.moving,speed:this.speed,waitingReason:this.waitingReason,planning:this.planner.state,nodes:this.planner.expanded};}
}
