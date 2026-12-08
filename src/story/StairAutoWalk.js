import {Vector3} from 'three';
// Central stairs: approach via the left hallway, never the elevator rear wall.
export const CENTRAL_STAIRS=[[35.9,5.7496,19.8],[36.4,5.7496,19.8],[40.6,4.26639,19.8],[40.6,4.26639,23.5],[36.2,2.6996,23.5],[35.9,2.6996,23.5]];
export const PIO_STAIR_EXIT=[35.9,2.6996,21.2];
const GUIDANCE_PATH=[...CENTRAL_STAIRS,PIO_STAIR_EXIT];
export class StairAutoWalk {
 constructor(collision){this.collision=collision;this.reset();}
 reset(){this.index=0;this.status='idle';this.stalled=0;}
 begin(){this.reset();this.status='moving';}
 update(dt,position,{hold=false,companion=null}={}){if(this.status!=='moving'||hold)return;const goal=new Vector3(...CENTRAL_STAIRS[this.index]),dx=goal.x-position.x,dz=goal.z-position.z,d=Math.hypot(dx,dz);if(d<.035){if(++this.index===CENTRAL_STAIRS.length)this.status=Math.abs(position.y-2.6996)<.15?'arrived':'blocked';return;}const step=Math.min(d,1.05*Math.min(dt,.05)),before=position.clone();const meshes=this.collision.meshes;const actor=companion?{intersects:(x,y,z,h,r)=>y+h>companion.y+.08&&y+.08<companion.y+1.05&&Math.hypot(x-companion.x,z-companion.z)<r+.30}:null;try{if(actor)this.collision.meshes=[...meshes,actor];this.collision.move(position,dx/d*step,dz/d*step);}finally{this.collision.meshes=meshes;}this.stalled=position.distanceTo(before)<.0001?this.stalled+dt:0;if(this.stalled>2)this.status='blocked';}
}

export function stairProgress(p){let best=Infinity,result=0,total=0;for(let i=1;i<GUIDANCE_PATH.length;i++){const a=new Vector3(...GUIDANCE_PATH[i-1]),b=new Vector3(...GUIDANCE_PATH[i]),d=b.clone().sub(a),len=d.length(),u=Math.max(0,Math.min(1,p.clone().sub(a).dot(d)/d.lengthSq())),err=p.distanceTo(a.addScaledVector(d,u));if(err<best){best=err;result=total+u*len;}total+=len;}return result;}

export const CENTRAL_APPROACH=[[39.5,5.7496,8.2],[35.9,5.7496,8.2]];
export function atCentralStairs(p){return p.x>=35.5&&p.x<=36.5&&p.z>=18.7&&p.z<=21.2&&Math.abs(p.y-5.7496)<.15;}
