export function earthquakeMusic(state){
 if(!state.started||state.shaking||state.quake?.phase==='shaking'||state.route?.aftershock?.phase==='shaking')return null;
 if(state.finale?.arrived)return 'success';
 if(state.stage===1)return 'intro';
 return state.stage>=4?'evacuation':null;
}
export class EarthquakeBGM{
 constructor({base=new URL('audio/earthquake/',document.baseURI).href,makeAudio=url=>new Audio(url)}={}){
  this.players=new Map();for(const name of ['intro','evacuation','success']){const audio=makeAudio(base+name+'.m4a');audio.loop=true;audio.preload='metadata';audio.volume=0;this.players.set(name,{audio,gain:0});}
  this.volume=.35;this.duck=1;this.current=null;this.paused=true;this.unlocked=false;this.destroyed=false;this.error=null;
 }
 unlock(){this.unlocked=true;}
 play(record){if(!this.unlocked||this.paused||this.destroyed)return;try{Promise.resolve(record.audio.play()).catch(e=>{if(!this.destroyed&&e.name!=='AbortError')this.error=e.name;});}catch(e){this.error=e.name;}}
 setVolume(v){this.volume=Math.max(0,Math.min(1,Number(v)||0));}
 reset(){this.current=null;for(const p of this.players.values()){p.audio.pause();p.audio.currentTime=0;p.audio.volume=0;p.gain=0;}this.duck=1;}
 update(dt,state,{paused=false,speaking=false}={}){
  if(this.destroyed)return;dt=Math.min(.1,Math.max(0,dt));const next=earthquakeMusic(state);
  if(next===null&&this.current!==null)this.reset(); // Quake and aftershock stop immediately, no fade over the effect.
  if(paused!==this.paused){this.paused=paused;for(const [name,p] of this.players)if(paused)p.audio.pause();else if(p.gain>0||name===this.current)this.play(p);}
  if(next!==this.current){this.current=next;if(next){const p=this.players.get(next);p.audio.currentTime=0;p.gain=0;this.play(p);}}
  if(this.paused)return;
  this.duck+=( (speaking?.25:1)-this.duck)*Math.min(1,dt/(speaking?.16:.65));
  for(const [name,p]of this.players){const goal=name===this.current?1:0;p.gain+=Math.sign(goal-p.gain)*Math.min(Math.abs(goal-p.gain),dt/.7);const volume=p.gain*this.volume*this.duck;if(Math.abs(p.audio.volume-volume)>.0005)p.audio.volume=volume;if(p.gain===0&&!p.audio.paused){p.audio.pause();p.audio.currentTime=0;}}
 }
 get diagnostics(){return {track:this.current,volume:this.volume,duck:this.duck,paused:this.paused,error:this.error,playing:[...this.players].filter(([,p])=>!p.audio.paused).map(([name])=>name)};}
 destroy(){if(this.destroyed)return;this.reset();this.destroyed=true;for(const p of this.players.values()){p.audio.removeAttribute('src');p.audio.load();}this.players.clear();}
}
