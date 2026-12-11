import * as T from 'three';
import {indexedBounds} from '../explore/IndexedBounds.js';
import {StoryAudio} from './StoryAudio.js';
export function splitQuakeObjects(root,scene,manifest){
 const byName=new Map();root.updateMatrixWorld(true);root.traverse(o=>{if(o.isMesh)byName.set(o.name,o);});
 const edits=new Map(),bodies=[];
 for(const spec of manifest.bodies){const pivot=new T.Group();pivot.name='quake-'+spec.id;const box=new T.Box3(new T.Vector3(...spec.min),new T.Vector3(...spec.max)),center=box.getCenter(new T.Vector3());pivot.position.copy(center);scene.add(pivot);const parts=[];
  for(const part of spec.parts){const source=byName.get(T.PropertyBinding.sanitizeNodeName(part.node));if(!source?.geometry.index)throw Error('지진 면 선택의 모델 버전이 일치하지 않습니다: '+part.node);const old=source.geometry,selected=[];if(!edits.has(source))edits.set(source,new Set());const used=edits.get(source);for(const offset of part.offsets??part.ranges.flatMap(([start,count])=>Array.from({length:count},(_,i)=>start+i*3))){if(offset<0||offset+2>=old.index.count||used.has(offset))throw Error('중복되거나 유효하지 않은 지진 면 선택');used.add(offset);selected.push(old.index.getX(offset),old.index.getX(offset+1),old.index.getX(offset+2));}
   const geometry=new T.BufferGeometry();for(const[name,attribute]of Object.entries(old.attributes))geometry.setAttribute(name,attribute);geometry.setIndex(selected);indexedBounds(geometry);const mesh=new T.Mesh(geometry,source.material);mesh.matrixAutoUpdate=false;mesh.matrix.copy(new T.Matrix4().makeTranslation(-center.x,-center.y,-center.z).multiply(source.matrixWorld));pivot.add(mesh);parts.push(mesh);
  }
  bodies.push({...spec,root:pivot,parts,box,base:center.clone(),rotation:pivot.rotation.clone()});
 }
 for(const[source,used]of edits){const old=source.geometry,keep=[];for(let i=0;i<old.index.count;i+=3)if(!used.has(i))keep.push(old.index.getX(i),old.index.getX(i+1),old.index.getX(i+2));const geometry=new T.BufferGeometry();for(const[n,a]of Object.entries(old.attributes))geometry.setAttribute(n,a);geometry.setIndex(keep);indexedBounds(geometry);source.geometry=geometry;}
 return bodies;
}
export const quakeEnvelope=t=>Math.max(0,Math.min(1,t/.3,(20-t)/2.5));
const wave=(t,seed)=>Math.sin(t*17.3+seed)*.48+Math.sin(t*29.7+seed*2.1)*.29+Math.sin(t*8.9+seed*.7)*.23;
export class QuakeEffects {
 constructor({bodies,tracking}){this.bodies=bodies;this.tracking=tracking;this.audio=new StoryAudio();this.volume=1;this.paused=false;this.stableStamp=null;this.bookOrder=new Map(bodies.filter(b=>b.kind==='book').map((b,i)=>[b,i]));}
 unlock(){this.audio.unlock();}
 pause(value){this.paused=value;const c=this.audio.context;if(c){if(value)c.suspend().catch(()=>{});else c.resume().catch(()=>{});}}
 alert(){this.audio.alert();}
 reset(){this.stableStamp=null;this.tracking.position.set(0,0,0);this.tracking.rotation.set(0,0,0);for(const b of this.bodies){b.root.position.copy(b.base);b.root.rotation.copy(b.rotation);}this.audio.reset();}
 update(dt,state){if(this.paused)return;const q=state.quake,shock=state.route?.aftershock,aftershock=shock?.phase==='shaking',t=aftershock?shock.elapsed:q.elapsed,active=q.phase==='shaking'||aftershock,fade=active?(aftershock?Math.max(0,Math.min(1,t/.3,(10-t)/1.2)):quakeEnvelope(t)):0;
 const stamp=q.phase+':'+q.elapsed+':'+shock?.phase;if(!active&&this.stableStamp===stamp)return;this.stableStamp=active?null:stamp;
 this.tracking.position.set(fade*.009*wave(t,1),fade*.006*wave(t,2),fade*.005*wave(t,3));this.tracking.rotation.set(fade*.004*wave(t,5),fade*.003*wave(t,8),fade*.007*wave(t,13));
 for(let i=0;i<this.bodies.length;i++){const b=this.bodies[i];if(b.kind==='window')continue;b.root.position.copy(b.base);b.root.rotation.copy(b.rotation);
  if(b.kind==='book'){const k=this.bookOrder.get(b),age=q.elapsed-(3+k*2),eject=Math.min(1,Math.max(0,age/.5)),fall=Math.max(0,age-.35);if(age>0){b.root.position.z-=eject*.72;b.root.rotation.x=-Math.min(Math.PI/2,fall*5);b.root.rotation.z=Math.min(.5,fall*.6)*(k%2?1:-1);const size=b.box.getSize(new T.Vector3()),rotation=new T.Matrix4().makeRotationFromEuler(b.root.rotation).elements,halfY=(Math.abs(rotation[1])*size.x+Math.abs(rotation[5])*size.y+Math.abs(rotation[9])*size.z)/2;const ground=5.7496+halfY+.006;b.root.position.y=Math.max(ground,b.base.y-4.9*fall*fall);continue;}}
  b.root.position.x+=fade*.006*wave(t,i*.9);b.root.position.z+=fade*.004*wave(t,i*.9+3);b.root.rotation.z+=fade*(b.kind==='bookcase'?.002:.0015)*wave(t,i+6);
 }
 this.audio.volume=this.volume;this.audio.update(active,active,t,.65*fade);
 }
}
