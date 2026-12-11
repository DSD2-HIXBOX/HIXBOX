import {Vector3} from 'three';
import {CoverCollision} from './QuakeCover.js';
import {PioPathfinder} from './PioNavigation.js';
// Find a supported standing destination, then crawl there before raising the view.
export class DeskExit {
 constructor(source,low){this.source=source;this.low=low;this.path=[];this.planner=null;this.status='idle';}
 standing(p){const c=this.source,h=c.height;try{c.height=1.7;const y=c.floorAt(p.x,p.z,p.y);return y!==null&&Math.abs(y-p.y)<.12&&!c.blocked(p.x,p.y,p.z);}finally{c.height=h;}}
 begin(position,cover){
  this.cover=cover;this.stalled=0;this.path=[];this.planner=null;this.status='planning';this.low=cover.collision?.trace?cover.collision:new CoverCollision(this.source);
  const zone=cover.zone,outside=p=>!zone||p.x<zone.min[0]-.2||p.x>zone.max[0]+.2||p.z<zone.min[2]-.2||p.z>zone.max[2]+.2;
  this.safe=p=>outside(p)&&this.standing(p);
  const candidates=[];
  for(let r=.25;r<=3;r+=.25)for(let i=0;i<24;i++){const a=i*Math.PI/12,p=position.clone().add(new Vector3(Math.cos(a)*r,0,Math.sin(a)*r));if(this.safe(p))candidates.push(p);}
  candidates.sort((a,b)=>a.distanceToSquared(position)-b.distanceToSquared(position));
  for(const p of candidates){const end=this.low.trace(position,p);if(end&&this.safe(end)){this.path=[end];this.status='moving';return;}}
  // Revalidate the recorded path: furniture/doors may have changed since entry.
  let last=position;const route=[];
  for(const p of (cover.trail??[]).slice().reverse()){const end=this.low.trace(last,p);if(!end)break;route.push(end);last=end;if(this.safe(end)){this.path=route;this.status='moving';return;}}
  if(!candidates.length){this.status='blocked';return;}
  this.planner=new PioPathfinder(this.low,{cell:.1,maxNodes:6000});this.planner.begin(position,candidates[0],{alternatives:candidates.slice(1)});
 }
 update(dt,p){
  if(this.status==='planning'){this.planner.step({nodes:64,milliseconds:3});if(this.planner.state==='unreachable'){this.status='blocked';return;}if(this.planner.state==='ready'){this.path=this.planner.path??[];this.status='moving';}}
  if(this.status!=='moving')return;
  if(this.path.length&&this.path[0].distanceTo(p)<.025){const end=this.low.trace(p,this.path[0]);if(end){p.copy(end);this.path.shift();return;}}
  if(!this.path.length){if(this.safe(p))this.status='clear';else this.begin(p,this.cover);return;}
  const before=p.clone();const d=this.path[0].clone().sub(p);d.y=0;const distance=d.length();if(distance>.001)this.low.move(p,d.x/distance*Math.min(distance,.85*dt),d.z/distance*Math.min(distance,.85*dt));
  this.stalled=p.distanceToSquared(before)<1e-8?this.stalled+dt:0;if(this.stalled>.6)this.begin(p,this.cover);
 }
}
