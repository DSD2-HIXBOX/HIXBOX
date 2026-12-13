import {Vector3,Raycaster} from 'three';
const names=new Set(['open_exit_door','guide_to_exit','wait_near_exit']);
const horizontal=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export class PioAgentActions{
 constructor({session,world,rig,agent,ui,exit}){Object.assign(this,{session,world,rig,agent,ui,exit});this.request=0;this.reset();}
 reset(){this.generation=(this.generation??0)+1;this.age=0;this.idle=0;this.cooldown=0;this.sample=0;this.lastPosition=null;this.asked=new Set();this.executed=new Set();this.pending=false;this.last=null;}
 safe(){const s=this.session.state;return s.started&&s.stage===6&&s.exit.phase==='active'&&s.route.floorReached&&!s.shaking&&s.quake.phase==='ended'&&s.route.aftershock.phase!=='shaking'&&!this.ui.paused;}
 doorPosition(d){return new Vector3(d.openingCenter.x,d.floor,d.openingCenter.z);}
 visible(d){const from=this.agent.world.nav.position.clone().add(new Vector3(0,.9,0)),to=this.doorPosition(d).add(new Vector3(0,.9,0)),v=to.sub(from),distance=v.length();if(distance<.15)return true;
 const ray=new Raycaster(from,v.normalize(),0,distance-.12);
 return !ray.intersectObjects(this.world.occluders??[],false).some(h=>{let o=h.object;for(;o;o=o.parent)if(d.leaves.some(l=>l.pivot===o))return false;return !this.world.ignoreOccluderHit?.(h)&&!(h.object.material?.transparent&&h.object.material.opacity<.3);});
 }
 eligible(){if(!this.safe())return [];const actor=this.agent.world.nav;return this.world.doors.filter(d=>/^exit-[6789]$/.test(d.id)&&d.config.motion==='hinge'&&!d.open&&!d.autoReserved&&Math.abs(d.floor-this.rig.position.y)<.2&&Math.abs(d.floor-actor.position.y)<.2&&horizontal(this.rig.position,this.doorPosition(d))<3.5&&horizontal(actor.position,this.doorPosition(d))<4&&d.leaves.every(l=>l.pivot.userData.canInteract?.()!==false)&&this.visible(d)).sort((a,b)=>horizontal(this.rig.position,this.doorPosition(a))-horizontal(this.rig.position,this.doorPosition(b)));}
 context(){const s=this.session.state,near=this.world.doors.filter(d=>horizontal(this.rig.position,this.doorPosition(d))<8&&Math.abs(d.floor-this.rig.position.y)<.3).slice(0,8);
 const objects=[];for(const o of this.world.targets??[]){if(!o.visible)continue;const p=o.getWorldPosition(new Vector3());if(p.distanceTo(this.rig.position)>6)continue;objects.push({id:o.name||o.uuid,label:String(o.userData.interaction??'object'),position:p.toArray().map(v=>+v.toFixed(2))});if(objects.length===8)break;}
 return {run:s.runId,stage:s.stage,mission:s.stageName,position:this.rig.position.toArray().map(v=>+v.toFixed(2)),lastAction:s.lastAction,lastActionAt:s.lastActionAt,preparation:{requiresRise:s.preparation?.requiresRise,stood:s.preparation?.stood,headProtection:s.preparation?.headProtection},agentPosition:this.agent.world.nav.position.toArray().map(v=>+v.toFixed(2)),disaster:{shaking:s.shaking,quake:s.quake.phase,aftershock:s.route.aftershock.phase},doors:near.map(d=>({id:d.id,open:d.open,progress:+d.progress.toFixed(2),blocked:d.blocked})),nearbyObjects:objects,permitted:this.safe()?[...this.eligible().map(d=>({name:'open_exit_door',target:d.id})),{name:'guide_to_exit',target:'current-exit'},{name:'wait_near_exit',target:'current-exit'}]:[]};
 }
 capture(){return {id:++this.request,run:this.session.state.runId,stage:this.session.state.stage};}
 decide(reply,token){const s=this.session.state;if(!token||token.run!==s.runId||token.stage!==s.stage||this.ui.paused&&!(s.finale?.phase==='complete'&&this.ui.page==='result'))return {blocked:true};
 const results=[];for(const [i,a]of (reply.actions??[]).slice(0,2).entries()){const key=token.run+':'+token.id+':'+i;if(this.executed.has(key))continue;this.executed.add(key);let ok=false,reason='not-permitted';
 if(names.has(a.name)&&this.safe()){
  if(a.name==='open_exit_door'){const d=this.eligible().find(d=>d.id===a.target);if(d){ok=d.requestOpen?.()===true;if(ok){this.session.exitDoorAction(d.id,true);reason='opening';}}}
  else if(a.target==='current-exit'){ok=this.exit.agentAction(a.name);reason=ok?'accepted':'not-ready';}
 }
 results.push({name:a.name,target:a.target,ok,reason});}
 this.last={token,results};if(results.length)this.session.emit('agent_actions',{request:token.id,results});
 if(results.some(r=>!r.ok))return {say:'지금은 그 문을 열 수 없어. 안전한 위치에서 출구를 다시 확인하자!',actions:results};
 return {actions:results};
 }
 update(dt,active){if(!active||this.ui.paused)return;this.age+=dt;this.cooldown=Math.max(0,this.cooldown-dt);this.sample+=dt;if(this.sample<.5)return;const delta=this.sample;this.sample=0;const p=this.rig.position;this.idle=this.lastPosition&&p.distanceTo(this.lastPosition)<.15?this.idle+delta:0;this.lastPosition=p.clone();
 const state=this.session.state;if(!state.started||state.shaking||state.stage<4||state.completed||state.route.phase==='descending'||this.pending||this.cooldown||this.agent.busy||!['idle','listening'].includes(this.agent.status.phase)||!this.agent.status.configured)return;
 const doors=this.eligible(),reason=doors.length?'closed-exit':this.idle>=10?'hesitating':null;if(!reason)return;
 const signature=this.session.state.runId+':'+this.session.state.stage+':'+reason+':'+doors.map(d=>d.id).join(',');if(this.asked.has(signature)||[...this.asked].filter(k=>k.startsWith(state.runId+':'+state.stage+':')).length>=2)return;
 if(reason==='closed-exit'&&this.idle<4)return;this.asked.add(signature);this.cooldown=25;this.pending=true;const generation=this.generation;
 const text=reason==='closed-exit'?'사용자가 닫힌 1층 출입구 근처에서 망설이고 있어. 현재 문과 허용 행동을 보고 필요한 경우 문을 열어주겠다고 제안하고 실제 열기 행동을 선택해. 필요 없다면 기다려.':'사용자가 현재 미션 '+state.stageName+'에서 길을 찾지 못하고 있어. 현재 층과 자세, 주변 상황과 대화 기록에 맞춰 짧게 안내해. 제공된 허용 행동이 있을 때만 행동을 선택하고, 아직 일어나지 않았으면 먼저 책상 아래에서 안전하게 나오도록 안내해. 반복 안내는 하지 마.';
 Promise.resolve(this.agent.pio.notifyEvent(text,{speak:true})).catch(()=>{}).finally(()=>{if(generation===this.generation)this.pending=false;});
 }
}
