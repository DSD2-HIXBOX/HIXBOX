import {Vector3} from 'three';
// Never shrink the artwork/capsule to manufacture space beneath a desk.
export function shelterCandidates({zones,bodies,player,view,collision}){const out=[],direction=view.clone().setY(0).normalize();for(const z of zones.filter(z=>z.type==='underDesk').sort((a,b)=>new Vector3(...a.min).distanceTo(player)-new Vector3(...b.min).distanceTo(player)).slice(0,8)){const center=new Vector3((z.min[0]+z.max[0])/2,player.y,(z.min[2]+z.max[2])/2);if(center.distanceTo(player)>3.2)continue;const desk=bodies.find(b=>b.id===z.id),points=[];if(z.max[1]-player.y>=collision.height+.04)points.push({p:center,kind:'under-desk'});
  if(desk){const b=desk.box,r=collision.radius+.16;for(const x of[b.min.x-r,b.max.x+r])for(const v of[.25,.75])points.push({p:new Vector3(x,player.y,b.min.z+(b.max.z-b.min.z)*v),kind:'nearby-safe'});for(const zz of[b.min.z-r,b.max.z+r])for(const v of[.25,.75])points.push({p:new Vector3(b.min.x+(b.max.x-b.min.x)*v,player.y,zz),kind:'nearby-safe'});}
  for(const entry of points){const d=entry.p.clone().sub(player),distance=d.length();if(distance<1.2||distance>3.2||direction.dot(d.clone().normalize())>.4||entry.p.x<31.5||entry.p.x>38.25||entry.p.z< -10.35||entry.p.z> -1.4)continue;const y=collision.floor(entry.p);if(y===null||Math.abs(y-player.y)>.12)continue;entry.p.y=y;if(collision.clear(entry.p))out.push({...entry,desk:z.id});}
 }return out.sort((a,b)=>(a.kind==='under-desk'?0:1)-(b.kind==='under-desk'?0:1)||a.p.distanceTo(player)-b.p.distanceTo(player));}
export function createPioShelter({agent,session,bodies,rig,camera}){
 let phase='inactive',target=null,kind=null,tried=[];
 function next(){const nav=agent?.world.nav;if(!nav)return;const candidate=tried.shift();if(!candidate){phase='no-safe-space';agent.world.setMode('idle');agent.world.setWalkWhileSpeaking?.(false);return;}target=candidate.p;kind=candidate.kind;phase='moving';agent.world.setWalkWhileSpeaking?.(true);agent.world.guideTo(target);}
 return {get state(){return {phase,kind,target:target?.toArray(),height:agent?.world.nav.collision.height};},
  begin(){if(!agent)return;const n=agent.world.nav;n.collision.setPlayer(rig.position);tried=shelterCandidates({zones:session.zones,bodies,player:rig.position,view:camera.getWorldDirection(new Vector3()),collision:n.collision});next();},
  update(){if(phase!=='moving'||!agent)return;const n=agent.world.nav;if(target&&n.position.distanceTo(target)<.2){phase=kind==='under-desk'?'sheltered':'nearby-safe-wait';agent.world.setMode('idle');agent.world.setWalkWhileSpeaking?.(false);}else if(n.planner.state==='unreachable'||n.waitingReason==='blocked-by-geometry')next();},
  end(){phase='inactive';target=null;kind=null;tried=[];agent?.world.setWalkWhileSpeaking?.(false);}
 };
}
