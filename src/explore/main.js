import { createCommonUI } from '../common-ui/index.js';
import { accents } from '../common-ui/config.js';
import { createOutlines } from '../common-ui/outline.js';
import { createSelectionTargets } from '../common-ui/selection-targets.js';
import {installClassroomStudyProps} from './ClassroomStudyProps.js';
import {installClassroomDeskElectronics} from './ClassroomDeskElectronics.js';
import {installFloodCctv} from '../story/FloodCctv.js';
import {installFloodDeskPuddle} from '../story/FloodDeskPuddle.js';
import {installClassroomWindow} from './ClassroomWindow.js';
import {removePlaygroundFence, removePlaygroundFenceCollision} from './PlaygroundFence.js';
import {prepareRooftopCollision, removeRooftopCanopy} from './RooftopAccess.js';
import {playFloodAnnouncement} from '../story/FloodAnnouncement.js';
import {createFloodMissions} from '../story/FloodMissions.js';
import {createFloodOpening} from '../story/FloodOpening.js';
import {playFloodThunder} from '../story/FloodThunder.js';
import {installBubbleBot} from '../character/BubbleBot.js';
import {playBubbleBotIntro} from '../story/BubbleBotIntro.js';
import {installPowerStripWarning} from '../story/FloodPowerStripWarning.js';
import {installFloodWater} from '../story/FloodWater.js';
import {installFloodClassroomLighting} from '../story/FloodClassroomLighting.js';
import {installFloodRain} from '../story/FloodRain.js';
import{installElevator,ELEVATOR}from './ElevatorSystem.js';
import{loadPackedModel}from './loadPackedModel.js';
import{DAYLIGHT,applySurfaceStability,isStableShell,daylightLights}from './RenderAppearance.js';
import{gunzipSync}from'three/addons/libs/fflate.module.js';
import{MeshoptDecoder}from'meshoptimizer';
import * as T from 'three';
import {GLTFLoader}from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment}from 'three/addons/environments/RoomEnvironment.js';
import {PCInput}from '../input/PCInput.js';
import {ExploreInteraction}from './ExploreInteraction.js';
import {CompactCollider}from './CompactCollider.js';
import {ExploreCollision}from './ExploreCollision.js';
import {installDoors}from './HingedDoors.js';
import {SmoothEye}from './SmoothEye.js';
import {OcclusionCuller}from './OcclusionCuller.js';
import './style.css';
const $=s=>document.querySelector(s);let noticeTimer;function notify(message){$('#notice').textContent=message;$('#notice').classList.add('visible');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('#notice').classList.remove('visible'),4500);}
const EYE=1.6;const loading=(text,p)=>{$('#load-status').textContent=text;if(p!==undefined)$('#progress').style.width=`${p}%`;};
async function main(){
 const canvas=$('#scene'),renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=DAYLIGHT.exposure;renderer.localClippingEnabled=true;
 const scene=new T.Scene();scene.background=new T.Color('#c8d9df');const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();scene.environment=pmrem.fromScene(room,.04).texture;scene.environmentIntensity=DAYLIGHT.environment;room.dispose();pmrem.dispose();const [ambient,sun]=daylightLights();scene.add(ambient,sun);const updateRain=installFloodRain(scene,sun,ambient);const cctv=installFloodCctv(scene);const updateDeskPuddle=installFloodDeskPuddle(scene);
 const rig=new T.Group(),tracking=new T.Group(),camera=new T.PerspectiveCamera(70,innerWidth/innerHeight,DAYLIGHT.near,DAYLIGHT.far);scene.add(rig);rig.add(tracking);tracking.add(camera);camera.position.y=EYE;rig.position.set(40.4,5.7496,-9.486);camera.rotation.y=Math.PI/2;
 renderer.setAnimationLoop(()=>renderer.render(scene,camera));
 const collision=new ExploreCollision();let ready=false,world;
 function showPlaying(active){document.body.classList.toggle('playing',active);$('#menu').hidden=active;$('#footer').hidden=active;}
 const modelBase=new URL('models/explore/',document.baseURI).href;
 const navigationPromise=fetch(modelBase+'navigation.json').then(r=>{if(!r.ok)throw Error('계단 경로 정보를 읽지 못했습니다.');return r.json();});
 const manifestPromise=fetch(modelBase+'doors.json').then(r=>{if(!r.ok)throw Error('문 분석 정보를 읽지 못했습니다.');return r.json();});const colliderPromise=fetch(modelBase+'collision.bin.gz').then(r=>{if(!r.ok)throw Error('충돌 데이터를 읽지 못했습니다.');return r.arrayBuffer().then(buffer=>{
  const bytes=new Uint8Array(buffer);
  // A server may send Content-Encoding: gzip, which fetch decodes automatically.
  return bytes[0]===0x1f&&bytes[1]===0x8b?gunzipSync(bytes).buffer:buffer;
 });});
 loading('학교 GLB를 불러오는 중… 처음 실행할 때는 시간이 걸릴 수 있습니다.',3);
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);const gltf=import.meta.env.VITE_PACKAGED_SCHOOL==='1'?await loadPackedModel(loader,modelBase,loading):await loader.loadAsync(modelBase+'render.glb',e=>{if(e.total)loading(`학교 GLB 불러오는 중 · ${Math.round(e.loaded/e.total*100)}%`,5+e.loaded/e.total*72);});
 removePlaygroundFence(gltf.scene);removeRooftopCanopy(gltf.scene);const classroomWindow=installClassroomWindow(gltf.scene);applySurfaceStability(gltf.scene);const sampledTextures=new Set();gltf.scene.traverse(o=>{for(const m of(o.isMesh?(Array.isArray(o.material)?o.material:[o.material]):[]))for(const value of Object.values(m))if(value?.isTexture&&!sampledTextures.has(value)){sampledTextures.add(value);value.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);}});
 scene.add(gltf.scene);installClassroomStudyProps(scene,gltf.scene);loading('벽·바닥 충돌과 문을 연결하는 중…',82);await new Promise(requestAnimationFrame);
 const [manifest,colliderBuffer,navigation]=await Promise.all([manifestPromise,colliderPromise,navigationPromise]);collision.navigation=navigation;const positions=prepareRooftopCollision(new Float32Array(colliderBuffer));const collider=new CompactCollider(removePlaygroundFenceCollision(positions));collision.staticCollider=collider;collision.meshes.push(collider);const updateWater=installFloodWater(scene,collider);
 const elevator=await installElevator({root:gltf.scene,scene,collision,rig,notify,assetURL:modelBase+'elevator.json'});
 const powerStrip=installClassroomDeskElectronics(scene);const updatePowerStripPuddle=installFloodDeskPuddle(scene,{position:[powerStrip.position.x,6.640,powerStrip.position.z+.07],width:.39,depth:.29,fillTime:48});
 const nodeObjects=new Map();gltf.scene.traverse(o=>{if(o.userData.originalNodeIndex!==undefined)nodeObjects.set(o.userData.originalNodeIndex,o);});const doors=installDoors(gltf.scene,manifest,nodeObjects,collision,notify),occluders=[];gltf.scene.traverse(o=>{if(o.isMesh&&!doors.movingMeshes.has(o))occluders.push(o);});
 // Original render data is not edited. Far-away batches are only culled while
 // walking; returning to the area restores them, like ordinary frustum culling.
 const bounds=occluders.map(o=>({o,box:new T.Box3().setFromObject(o,true)}));const spawn=new T.Vector3(...(new URLSearchParams(location.search).has('elevatorPreview')?[37.82,5.7496,10.8]:[34.35,5.7496,-5.85])),ground=collision.floorAt(spawn.x,spawn.z,spawn.y);if(ground!==null)spawn.y=ground;if(ground===null||collision.blocked(...spawn.toArray()))throw Error('안전한 교실 시작 위치를 확인하지 못했습니다.');rig.position.copy(spawn);
 world={root:gltf.scene,targets:[...doors.targets,...elevator.targets],ignoreOccluderHit:elevator.ignoreHit,occluders,doors:doors.doors,spawn,zone:p=>{if(p.y>14.82)return '옥상';const level=Math.max(1,Math.min(4,Math.round((p.y-2.6956)/3.05)+1));const room=p.z> -16&&p.z< -.2&&p.x>30&&p.x<42?(p.x>=38.72?'복도':'교실'):'학교 내부';return `${level}층 · ${collision.nearStair(p.x,p.z,p.y)?'계단':room}`;},update:doors.update,resetDoors:doors.reset};
 const updateClassroomLighting=installFloodClassroomLighting(bounds,undefined,navigation.wells);
 const occlusion=new OcclusionCuller(renderer,new URLSearchParams(location.search).get('occlusion')==='0'?[]:bounds.filter(({o})=>!isStableShell(o)));renderer.info.autoReset=false;
 const smoothEye=new SmoothEye(EYE);smoothEye.reset(spawn.y);
 const interaction=new ExploreInteraction(world,notify);interaction.ray.far=2.5;
 const posture={updatePC(p,c){collision.height=1.7;c.position.y=EYE;},toggle(){},reset(){collision.height=1.7;}};
 const devModule=import.meta.env.DEV && new URLSearchParams(location.search).get('dev')==='1'
   ? await import('../common-ui/dev/dev-mode.js')
   : null;
 let dev;
 let started=false;
 let introduced=false;
 // Pointer lock fallback message from the previous start button.
 const startInput=()=>pc.start().then(locked=>{if(!locked)notify('화면을 드래그해 시점을 돌릴 수 있습니다. Chrome·Edge에서는 마우스 잠금을 지원합니다.');});
 const ui=createCommonUI({
   scenario:'flood',
   extraControls:[
     ['Shift','빠르게 이동'],['R','시작 위치로 이동'],
     ...(devModule?[['마우스 드래그','개발 모드 시점 변경']]:[]),
   ],
   evaluate:devModule?.evaluateDemo,
   onPause(paused){
     if(paused)thunder?.pause();else thunder?.resume();
     pc.keys.clear();
     pc.dragging=false;
     if(paused){
       pc.dragMode=false;
       if(document.pointerLockElement===canvas) document.exitPointerLock();
     }else if(started){
       if(devModule) pc.dragMode=true;
       else startInput();
     }
   },
   onRestart:()=>location.reload(),
   onHome:()=>location.assign(new URL('./',document.baseURI)),
 });
 const missions=createFloodMissions(ui,[classroomWindow]);
 // 1 s after the broadcast BubbleBot appears at the player's right-front and introduces itself.
 // WASD/E stay locked (mouse look only) until its voice ends; then controls, mission 1 and
 // following start together.
 const bubbleBot=installBubbleBot(scene);
 const INTRO_DELAY=1;let introIn=-1,introPlaying=false;
 function startBubbleBotIntro(){introPlaying=true;bubbleBot.appear({camera,blockers:occluders});playBubbleBotIntro(ui,()=>{introPlaying=false;pc.keys.clear();missions.start();bubbleBot.follow();},{mouth:bubbleBot.voice});}
 const controlsLocked=()=>opening.locked||introIn>=0||introPlaying;
 let thunder;
 // One clock for the opening; the broadcast end unlocks movement and shows mission 1.
 const opening=createFloodOpening({
   strike:()=>{pc.keys.clear();updateRain.strikeNow();thunder=playFloodThunder();},
   startBroadcast:done=>{cctv.start();playFloodAnnouncement(ui,done);},
   onFinished:()=>{pc.keys.clear();introIn=INTRO_DELAY;},
 });
 const lockedKeys=new Set(['KeyW','KeyA','KeyS','KeyD','KeyE','KeyR']);
 // Losing pointer lock (ESC) opens the common pause menu instead of the start menu.
 const pc=new PCInput(camera,canvas,interaction,active=>{
   if(!active&&started) ui.pause();
 },posture);
 const startYaw=new URLSearchParams(location.search).has('elevatorPreview')?Math.PI:0;
 // The window's E target is an invisible marker; outline its sliding sash instead.
 // nearby() inside the window zone returns that marker while the window is open.
 const windowTarget=classroomWindow?.nearby({x:31.5,y:5.7496,z:-7.73})??null;
 // Blue outlines replace the white glows. Shapes sit where the glows used to be;
 // they are never drawn in the normal pass, never hit by rays and carry no
 // occlusion userData (which the outline copy cannot serialise).
 const outlineShapes=new Map();
 const shapeMaterial=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide});
 function outlineShape(width,height,x,y,z,rotationY,parent=scene){const m=new T.Mesh(new T.PlaneGeometry(width,height),shapeMaterial);m.position.set(x,y,z);m.rotation.y=rotationY;m.raycast=()=>{};parent.add(m);return m;}
 // Window: the open gap.
 if(windowTarget){
   const opening=classroomWindow.openingBounds,size=opening.getSize(new T.Vector3()),center=opening.getCenter(new T.Vector3());
   outlineShapes.set(windowTarget,outlineShape(size.z,size.y,30.968,center.y,center.z,Math.PI/2));
 }
 // Elevator: each floor's call button and landing door, outlined together.
 const elevatorChoices=elevator.callButtons.map(button=>{
   const p=button.getWorldPosition(new T.Vector3()),shape=new T.Group();shape.name='ElevatorOutlineShape';scene.add(shape);
   // 6 cm in front of the old glow planes: the outline depth pass ignores the
   // elevator shaft cut shader, so the wall across the opening would hide them.
   outlineShape(.092,.303,p.x,p.y+.002,12.205-.06,Math.PI,shape);
   outlineShape(ELEVATOR.x1-ELEVATOR.x0-.060,2.043,(ELEVATOR.x0+ELEVATOR.x1)/2,p.y-.332,ELEVATOR.z-.004-.06,Math.PI,shape);
   outlineShapes.set(button,shape);
   return {target:button};
 });
 const outlines=createOutlines(accents.flood,target=>outlineShapes.get(target)??target);
 const selections=createSelectionTargets(outlines);
 // The two entrances of the classroom used by this exploration spawn.
 const starterDoors=doors.doors.filter(door=>['door-19','door-20'].includes(door.id));
 const startTargets=starterDoors.flatMap(door=>door.leaves.map(({pivot})=>({target:pivot,group:door})));
 selections.setDefaults(startTargets);
 const startPivots=new Set(startTargets.map(entry=>entry.target));
 const doorGroups=new Map(doors.doors.flatMap(door=>door.leaves.map(({pivot})=>[pivot,door])));
 // Elevator call buttons, window and power strip keep the flood highlight glow.
 const explorationChoices=world.targets
   .filter(target=>!startPivots.has(target)&&target.material?.colorWrite!==false)
   .map(target=>({target,group:doorGroups.get(target)}));
 if(windowTarget)explorationChoices.push({target:windowTarget,isSelectable:()=>classroomWindow.isOpen});
 // Power strip: outline the strip itself.
 explorationChoices.push(...elevatorChoices,{target:powerStrip});
 selections.setChoices(explorationChoices);
 // Wet power strip: E only triggers BubbleBot's warning; the strip itself is never operated.
 const powerStripWarning=installPowerStripWarning(powerStrip,{ui,bot:bubbleBot,camera});world.targets.push(powerStrip);
 pc.yaw=startYaw;pc.pitch=0;pc.onProtection=()=>true;pc.applyView();
 function reset(showNotice=true){smoothEye.reset(spawn.y);doors.reset();classroomWindow?.reset();rig.position.copy(spawn);rig.rotation.set(0,0,0);tracking.position.set(0,0,0);posture.reset();pc.keys.clear();pc.yaw=startYaw;pc.pitch=0;camera.position.set(0,EYE,0);pc.applyView();if(showNotice)notify('교실 시작 위치로 돌아왔습니다.');}
 $('#pc').onclick=()=>{
   if(!ready) return;
   started=true;
   posture.reset();
   showPlaying(true);
   ui.show();
   if(!introduced){
     introduced=true;
     ui.introduction();
   }else{
     startInput();
   }
 };
 document.addEventListener('keydown',event=>{
   if(!started) return;
   if(ui.paused){
     if(pc.active && event.code !== 'Escape') event.stopImmediatePropagation();
     return;
   }
   if(event.code==='Escape'){
     event.preventDefault();
     event.stopImmediatePropagation();
     ui.pause();
   }
   // Until the broadcast ends only looking around is allowed.
   if(controlsLocked()&&lockedKeys.has(event.code)){
     event.preventDefault();
     event.stopImmediatePropagation();
     return;
   }
   if(dev && event.target.closest?.('.hix-dev')) {
     event.stopImmediatePropagation();
     return;
   }
   if(event.code==='KeyR'&&pc.active&&!event.repeat) reset();
 },true);
 function previewDoor(preset){
   reset(false);
   if(preset==='start') return;
   const outside=preset==='outside';
   const door=outside?doors.doors.find(item=>item.id==='exit-5'):starterDoors[0];
   if(!door) return;
   const point=door.openingCenter;
   if(preset!=='aim'){
     const offset=preset==='corridor'?1.3:-1.3;
     const x=outside?point.x:point.x+offset;
     const z=outside?point.z-2:point.z;
     const base=outside?door.config.min[1]:spawn.y;
     const y=collision.floorAt(x,z,base);
     if(y!==null&&!collision.blocked(x,y,z)){
       rig.position.set(x,y,z);
       smoothEye.reset(y);
     }
   }
   pc.yaw=Math.atan2(rig.position.x-point.x,rig.position.z-point.z);
   pc.applyView();
 }
 loading('화면과 셰이더를 준비하는 중…',95);await renderer.compileAsync(scene,camera);
 if(devModule){
   dev=devModule.mountDevMode({ui,scene,camera,outlines,selections,explorationChoices,previewDoor});
   started=true;
   introduced=true;
   pc.dragMode=true;
   showPlaying(true);
   ui.show();
 }
 ready=true;$('#pc').disabled=false;$('#pc').textContent='시작하기';$('#loading').hidden=true;loading('준비 완료 · 교실에서 탐색을 시작합니다.',100);$('#door-report').textContent=`교실 출입문 ${doors.doors.filter(d=>d.config.motion!=='hinge').length}곳 · 외부 출입문 ${doors.doors.filter(d=>d.config.motion==='hinge').length}곳 · 원본 문짝으로 열기 / 닫기`;let previous=performance.now(),cullTimer=0;const diagnostics=new URLSearchParams(location.search).has('diagnostics'),drawScene=!(diagnostics&&new URLSearchParams(location.search).get('render')==='off');let perf=null,frameTimes=[];const gl=renderer.getContext(),gpuExtension=gl.getExtension('WEBGL_debug_renderer_info'),gpu=gpuExtension?gl.getParameter(gpuExtension.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);if(diagnostics){perf=document.createElement('output');perf.id='diagnostics';perf.style.cssText='position:fixed;right:15px;top:15px;z-index:99;background:#001c;color:#fff;padding:12px;font:12px monospace';document.body.append(perf);}
 renderer.setAnimationLoop(time=>{const elapsed=Math.max((time-previous)/1000,0),dt=Math.min(elapsed,.05);previous=time;const admitsRain=classroomWindow?.admitsRain;
 // Paused: render only. Before start the rain keeps falling behind the start button.
 if(!started||ui.paused){if(!started)updateRain(dt,admitsRain);if(drawScene){renderer.render(scene,camera);outlines.render(renderer,scene,camera);}return;}
 ui.tick(elapsed*1000);
 if(pc.active)opening.update(dt);
 if(introIn>=0&&(introIn-=dt)<0){introIn=-1;startBubbleBotIntro();}
 updateRain(dt,admitsRain);updateDeskPuddle(dt,pc.active&&admitsRain);updatePowerStripPuddle(dt,pc.active&&admitsRain);if(pc.active){updateClassroomLighting(dt);updateWater(dt);}const cpuStart=performance.now();pc.update(dt,rig,collision);smoothEye.update(dt,rig.position.y,camera);const body=rig.position;camera.updateMatrixWorld(true);classroomWindow?.update(dt);missions.update();bubbleBot.update(dt,camera);const target=pc.active?(interaction.fromCamera(camera)??classroomWindow?.nearby(body)):null;interaction.current=target;
 const inRange=selections.canInteract(target)?target:null;
 const hint=inRange?.userData.interactionLabel?.()?.replace(/^E\s*(?:키로\s*|[·:]\s*)/, '');
 ui.hint(dev?.hint??(controlsLocked()?null:hint));
 const normalRange=interaction.ray.far;
 interaction.ray.far=12;
 const aimed=target??(pc.active?interaction.fromCamera(camera):null);
 interaction.ray.far=normalRange;
 interaction.current=target;
 const sample=dev?.sample;
 selections.update({
   aimed:sample??aimed,inRange,ms:dt*1000,enabled:dev?.outlinesEnabled??true,
   preview:sample?[sample]:[],
 });
 const physicsMs=performance.now()-cpuStart;doors.update(dt,body);elevator.update(dt,body,delta=>{smoothEye.reset(rig.position.y);});if((cullTimer-=dt)<=0){cullTimer=.3;const p=camera.getWorldPosition(new T.Vector3());for(let{o,box}of bounds){const limit=100;o.userData.distanceVisible=o.material.opacity>0&&box.distanceToPoint(p)<limit+(o.userData.distanceVisible!==false?10:0);o.visible=o.userData.distanceVisible&&(o.userData.occlusionCell?.visible??true);}}occlusion.setEnabled(drawScene);if(drawScene)occlusion.update(camera,doors.doors.some(d=>Math.abs(d.progress-(d.open?1:0))>.001));if(drawScene)cctv.update(elapsed,renderer,camera,bounds);renderer.info.reset();if(drawScene)renderer.render(scene,camera);if(drawScene){occlusion.render(camera);outlines.render(renderer,scene,camera);}if(perf){if(elapsed>0&&elapsed<1)frameTimes.push(elapsed);if(frameTimes.length>120)frameTimes.shift();const avg=frameTimes.reduce((a,b)=>a+b,0)/frameTimes.length;perf.textContent=`${world.zone(body)} (${body.x.toFixed(2)},${body.y.toFixed(2)},${body.z.toFixed(2)}) ${pc.yaw.toFixed(2)} ${elevator.state.phase} · ${(1/avg).toFixed(1)} FPS · ${renderer.info.render.calls} calls · ${renderer.info.render.triangles.toLocaleString()} triangles · CPU ${(performance.now()-cpuStart).toFixed(1)}ms / 이동 ${physicsMs.toFixed(1)}ms · 발높이 ${body.y.toFixed(3)}m · ${document.visibilityState}/${document.hasFocus()?'focus':'unfocused'} · ${gpu}`;}});
 window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});window.schoolExplore={renderer,scene,rig,camera,collision,world,interaction,pc,doors,elevator,reset,ui,selections,missions,opening,bubbleBot,powerStripWarning};
}
main().catch(e=>{console.error(e);$('#loading').hidden=false;loading(`불러오기 실패 · ${e.message}`,0);$('#support').textContent='로컬 서버와 모델 파일 경로를 확인한 뒤 다시 불러와 주세요.';$('#pc').disabled=true;$('#retry').hidden=false;});$('#retry').onclick=()=>location.reload();
