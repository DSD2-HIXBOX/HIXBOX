import {Vector3,Box3} from 'three';
import {MeshCollider} from '../core/MeshCollider.js';
import {PioPathfinder} from './PioNavigation.js';
// Use the existing player collision mesh at a crouched capsule height. No
// teleport, no wall bypass and no replacement/simplification of the collider.
export class CoverCollision {
 constructor(source,triangleCollider=source.staticCollider){this.source=source;const staticMesh=triangleCollider,cache=new Map();
 this.exact={intersects(x,y,z,h,r){const triangles=[],seen=new Set();for(let ix=Math.floor(x-r);ix<=Math.floor(x+r);ix++)for(let iz=Math.floor(z-r);iz<=Math.floor(z+r);iz++)for(let iy=staticMesh.bodyCells?Math.floor((y+.025)/2):0;iy<=(staticMesh.bodyCells?Math.floor((y+h)/2):0);iy++)for(const i of (staticMesh.bodyCells?staticMesh.bodyCells.get(ix+','+iz+','+iy):staticMesh.cells.get(ix+','+iz))??[]){const k=i*6,l=staticMesh.limits;if(l[k]>x+r||l[k+3]<x-r||l[k+1]>y+h||l[k+4]<y+.025||l[k+2]>z+r||l[k+5]<z-r)continue;if(seen.has(i))continue;seen.add(i);let item=cache.get(i);if(!item){const triangle=staticMesh.getTriangle(i).clone();item={triangle,bounds:new Box3().setFromPoints([triangle.a,triangle.b,triangle.c])};cache.set(i,item);}triangles.push(item);}return MeshCollider.prototype.intersects.call({bounds:new Box3(new Vector3(x-r,y,z-r),new Vector3(x+r,y+h,z+r)),triangles},x,y,z,h,r);}};
 }
 run(fn){const c=this.source,h=c.height,r=c.radius,meshes=c.meshes,clearance=c.staticCollider?.stepClearance;try{c.height=.32;c.radius=.15;c.meshes=meshes.map(m=>m===c.staticCollider?this.exact:m);return fn(c);}finally{c.height=h;c.radius=r;c.meshes=meshes;if(c.staticCollider)c.staticCollider.stepClearance=clearance;}}
 clear(p){return this.run(c=>!c.blocked(p.x,p.y,p.z));}
 floor(p){return this.source.floorAt(p.x,p.z,p.y);}
 move(p,dx,dz){return this.run(c=>{const start=p.clone(),x=start.x+dx,z=start.z+dz;c.move(p,dx,dz);const error=Math.hypot(p.x-x,p.z-z);if(error>.002&&dx&&dz){const alternate=start.clone();c.move(alternate,0,dz);c.move(alternate,dx,0);if(Math.hypot(alternate.x-x,alternate.z-z)<error-.00001)p.copy(alternate);}return p;});}
 geometryOnly(fn){return fn();}
 trace(a,b){const p=a.clone(),n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.035));for(let i=1;i<=n;i++){const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n;this.move(p,x-p.x,z-p.z);if(Math.hypot(p.x-x,p.z-z)>.01)return null;}return Math.abs(p.y-b.y)<.3?p:null;}
}
export class QuakeCover {
 constructor(collision,triangleCollider){this.collision=new CoverCollision(collision,triangleCollider);this.reset();}
 reset(){this.planner=null;this.path=[];this.target=null;this.status='idle';this.age=0;this.trail=[];}
 begin(position,zone){this.reset();this.target=zone.id;this.zone=zone;this.trail=[position.clone()];const candidates=[];for(const u of[.5,.25,.75])for(const v of[.5,.25,.75]){const p=new Vector3(zone.min[0]+(zone.max[0]-zone.min[0])*u,position.y,zone.min[2]+(zone.max[2]-zone.min[2])*v);if(this.collision.clear(p))candidates.push(p);}this.candidates=candidates.sort((a,b)=>a.distanceTo(position)-b.distanceTo(position));this.status='planning';
 // Try short swept aisle routes before a grid search. Every segment still uses
 // the same exact triangle/door collision; blocked desks are never bypassed.
 const sweep=points=>{const route=[];let last=position;for(const point of points){const p=this.collision.trace(last,point);if(!p)return null;route.push(p);last=p;}return route;};
 for(const goal of this.candidates){const route=sweep([goal]);if(route){this.planner={state:'ready',path:route};return;}}
 for(const offset of[0,.12,-.12,.24,-.24,.36,-.36])for(const goal of this.candidates){for(const axis of['x','z']){const other=axis==='x'?'z':'x',first=position.clone();first[other]+=offset;const corner=first.clone();corner[axis]=goal[axis];const route=sweep([first,corner,goal]);if(route){this.planner={state:'ready',path:route};return;}}}
 this.next(position);}
 next(position){const p=this.candidates.shift();if(!p){this.status='unreachable';return;}this.planner=new PioPathfinder(this.collision,{cell:.10,maxNodes:3500});this.planner.begin(position,p,{alternatives:this.candidates});this.candidates=[];}
 update(dt,position){if(!['planning','moving'].includes(this.status))return;this.age+=dt;if(this.age>7){this.status='unreachable';return;}if(this.planner.state==='planning')this.planner.step({nodes:64,milliseconds:3});if(this.planner.state==='unreachable'){this.next(position);return;}if(this.planner.state==='ready'&&this.planner.path){this.path=this.planner.path;this.planner.path=null;this.status='moving';}
 if(this.status!=='moving')return;if(this.path.length&&this.path[0].distanceTo(position)<.025){const end=this.collision.trace(position,this.path[0]);if(end){position.copy(end);this.path.shift();return;}}if(!this.path.length){this.status='secured';return;}const goal=this.path[0],d=goal.clone().sub(position);d.y=0;const length=d.length(),step=Math.min(length,dt*.85);this.collision.move(position,d.x/length*step,d.z/length*step);if(this.trail.at(-1)?.distanceTo(position)>.015)this.trail.push(position.clone());}
}
