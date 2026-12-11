import {Vector3,MathUtils} from 'three';
const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
export class StairView {
 constructor(pc){this.pc=pc;this.reset();}
 reset(){this.saved=null;this.restoring=false;this.revision=0;}
 begin(){this.saved={yaw:this.pc.yaw,pitch:this.pc.pitch};this.restoring=false;}
 finish(){if(!this.saved)return;this.restoring=true;this.revision=this.pc.viewRevision??0;}
 steer(yaw,pitch,dt){const gain=1-Math.exp(-3*dt);this.pc.yaw+=MathUtils.clamp(angle(this.pc.yaw,yaw)*gain,-1.2*dt,1.2*dt);this.pc.pitch+=MathUtils.clamp((pitch-this.pc.pitch)*gain,-.4*dt,.4*dt);this.pc.applyView();}
 update(dt,player,path,index,companion){let look=player.clone(),remaining=1.4;for(let i=Math.min(index,path.length-1);i<path.length;i++){const p=new Vector3(...path[i]),d=p.clone().sub(look),length=Math.hypot(d.x,d.z);if(length>=remaining){look.addScaledVector(d,remaining/length);break;}look.copy(p);remaining-=length;}
  const d=look.sub(player),yaw=Math.hypot(d.x,d.z)>.05?Math.atan2(-d.x,-d.z):this.pc.yaw;const pitch=this.saved?.pitch??this.pc.pitch;
  this.steer(yaw,pitch,dt);
 }
 restore(dt){if(!this.restoring||!this.saved)return;if((this.pc.viewRevision??0)!==this.revision){this.reset();return;}this.steer(this.saved.yaw,this.saved.pitch,dt);if(Math.abs(angle(this.pc.yaw,this.saved.yaw))<.015&&Math.abs(this.pc.pitch-this.saved.pitch)<.015){this.pc.yaw=this.saved.yaw;this.pc.pitch=this.saved.pitch;this.pc.applyView();this.reset();}}
}
