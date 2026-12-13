import { createCommonUI } from '../common-ui/index.js';
import { accents } from '../common-ui/config.js';
import { createOutlines } from '../common-ui/outline.js';
import { createSelectionTargets } from '../common-ui/selection-targets.js';
import {installClassroomStudyProps} from './ClassroomStudyProps.js';
import {installClassroomDeskElectronics} from './ClassroomDeskElectronics.js';
import {installFloodCctv} from '../story/FloodCctv.js';
import {installFloodDeskPuddle} from '../story/FloodDeskPuddle.js';
import {installClassroomWindows} from './ClassroomWindow.js';
import {removePlaygroundFence, removePlaygroundFenceCollision} from './PlaygroundFence.js';
import {createFloodRoofArrival} from '../story/FloodRoofArrival.js';
import {installRooftopDoors} from './RooftopDoors.js';
import {prepareRooftopCollision, repairRooftopStairwell} from './RooftopAccess.js';
import {playFloodAnnouncement} from '../story/FloodAnnouncement.js';
import {createFloodMissions,evaluateFlood} from '../story/FloodMissions.js';
import {createFloodOpening} from '../story/FloodOpening.js';
import {playFloodThunder} from '../story/FloodThunder.js';
import {createBubbleBotCollision} from './BubbleBotDoorCollision.js';
import {installBubbleBot} from '../character/BubbleBot.js';
import {playBubbleBotLines} from '../story/BubbleBotSpeech.js';
import {playBubbleBotIntro} from '../story/BubbleBotIntro.js';
import {createSecondFloorWarning} from '../story/FloodSecondFloorWarning.js';
import {createFloodStayWarning} from '../story/FloodStayWarning.js';
import {createFloodStairOutlines} from './FloodStairOutlines.js';
import {createFloodStairEncouragement} from '../story/FloodStairEncouragement.js';
import {createFloodStairWarning} from '../story/FloodStairWarning.js';
import {installFloodElevatorWarning} from '../story/FloodElevatorWarning.js';
import {installPowerStripWarning} from '../story/FloodPowerStripWarning.js';
import {createFloodUnderwater} from '../story/FloodUnderwater.js';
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
 removePlaygroundFence(gltf.scene);repairRooftopStairwell(gltf.scene);const classroomWindows=installClassroomWindows(gltf.scene);
 const [rightWindow]=classroomWindows;applySurfaceStability(gltf.scene);const sampledTextures=new Set();gltf.scene.traverse(o=>{for(const m of(o.isMesh?(Array.isArray(o.material)?o.material:[o.material]):[]))for(const value of Object.values(m))if(value?.isTexture&&!sampledTextures.has(value)){sampledTextures.add(value);value.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);}});
 scene.add(gltf.scene);installClassroomStudyProps(scene,gltf.scene);loading('벽·바닥 충돌과 문을 연결하는 중…',82);await new Promise(requestAnimationFrame);
 const [manifest,colliderBuffer,navigation]=await Promise.all([manifestPromise,colliderPromise,navigationPromise]);collision.navigation=navigation;const positions=prepareRooftopCollision(new Float32Array(colliderBuffer));const collider=new CompactCollider(removePlaygroundFenceCollision(positions));collision.staticCollider=collider;collision.meshes.push(collider);const updateWater=installFloodWater(scene,collider,navigation.levels[1]);
 const elevator=await installElevator({root:gltf.scene,scene,collision,rig,notify,assetURL:modelBase+'elevator.json'});
 const powerStrip=installClassroomDeskElectronics(scene);const updatePowerStripPuddle=installFloodDeskPuddle(scene,{position:[powerStrip.position.x,6.640,powerStrip.position.z+.07],width:.39,depth:.29,fillTime:48});
 const nodeObjects=new Map();gltf.scene.traverse(o=>{if(o.userData.originalNodeIndex!==undefined)nodeObjects.set(o.userData.originalNodeIndex,o);});const doors=installDoors(gltf.scene,manifest,nodeObjects,collision,notify);
 const roofExits=installRooftopDoors(gltf.scene,doors,collision);
 const occluders=[];gltf.scene.traverse(o=>{if(o.isMesh&&!doors.movingMeshes.has(o))occluders.push(o);});
 // Original render data is not edited. Far-away batches are only culled while
 // walking; returning to the area restores them, like ordinary frustum culling.
 const bounds=occluders.map(o=>({o,box:new T.Box3().setFromObject(o,true)}));const spawn=new T.Vector3(34.35,5.7496,-5.85),ground=collision.floorAt(spawn.x,spawn.z,spawn.y);if(ground!==null)spawn.y=ground;if(ground===null||collision.blocked(...spawn.toArray()))throw Error('안전한 교실 시작 위치를 확인하지 못했습니다.');rig.position.copy(spawn);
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
 const underwater=createFloodUnderwater();
 const ui=createCommonUI({
   onVolume:underwater.ambience.setVolume,
   scenario:'flood',
   extraControls:[
     ['Shift','빠르게 이동'],['R','시작 위치로 이동'],
     ...(devModule?[['마우스 드래그','개발 모드 시점 변경']]:[]),
   ],
   evaluate:events=>evaluateFlood(events)??devModule?.evaluateDemo(events),
   onPause(paused){
     if(paused)underwater.ambience.setImmersion(0);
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
 // 1 s after the broadcast BubbleBot appears at the player's right-front and introduces itself.
 // WASD/E stay locked (mouse look only) until its voice ends; then controls, mission 1 and
 // following start together.
 const botCollision=createBubbleBotCollision(collision,doors.doors);
 const bubbleBot=installBubbleBot(scene,{
   isBlocked:botCollision.isBlocked,
   isTightSpace(level,right){
     const {x,y,z}=rig.position;
     if(collision.nearStair(x,z,y)||navigation.wells.some(({min,max})=>
       x>=min[0]&&x<=max[0]&&y>=min[1]&&y<=max[1]&&z>=min[2]&&z<=max[2]))return true;
     // Check the side lane, including low rails and desks, using the model's spatial index.
     for(const distance of [0.45,0.9,1.35]){
       if(botCollision.staticBlocked(x+right.x*distance,y+0.45,z+right.z*distance,level.y-y-0.25,0.23))return true;
     }
     return false;
   },
 });
 const missions=createFloodMissions(ui,classroomWindows,()=>{
   playBubbleBotLines(ui, 'first-window', ['잘했어! 아직 열려 있는 창문이 두 개 더 있어. 나머지 창문도 닫아보자!'],{mouth:bubbleBot.voice});
 },()=>{
   playBubbleBotLines(ui, 'all-windows', [
     '정말 잘했어! 열린 창문을 모두 닫았구나!',
     '그런데 빗물에 젖은 책상 주변에 위험한 물건이 있는 것 같아.',
     '어떤 물건이 위험한지 살펴볼까?',
   ],{mouth:bubbleBot.voice,onEnd:missions.startWetDeskMission});
 },()=>{
   playBubbleBotLines(ui, 'roof', [
     '정말 잘했어! 무사히 옥상까지 대피했구나!',
     '이제 구조대가 도착할 때까지 안전한 곳에서 기다리자!',
   ],{mouth:bubbleBot.voice,onEnd:({interrupted})=>{
     if(!interrupted)ui.finish();
   }});
 });
 const INTRO_DELAY=1;let introIn=-1,introPlaying=false;
 function startBubbleBotIntro(){introPlaying=true;bubbleBot.appear({camera,blockers:occluders});playBubbleBotIntro(ui,()=>{introPlaying=false;pc.keys.clear();missions.start();bubbleBot.follow(rig.position);},{mouth:bubbleBot.voice});}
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
 const startYaw=0;
 // Blue outlines replace the white glows. Shapes sit where the glows used to be;
 // they are never drawn in the normal pass, never hit by rays and carry no
 // occlusion userData (which the outline copy cannot serialise).
 const outlineShapes=new Map();
 const shapeMaterial=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide});
 function outlineShape(width,height,x,y,z,rotationY,parent=scene){const m=new T.Mesh(new T.PlaneGeometry(width,height),shapeMaterial);m.position.set(x,y,z);m.rotation.y=rotationY;m.raycast=()=>{};parent.add(m);return m;}
 function nearbyWindowTarget(body){
   let closest=null;
   for(const window of classroomWindows){
     if(window.nearby(body)&&(!closest||Math.abs(body.z-window.centerZ)<Math.abs(body.z-closest.centerZ)))closest=window;
   }
   return closest?.target;
 }
 // Window: the open gap.
 for(const {target,openingBounds:opening} of classroomWindows){
   const size=opening.getSize(new T.Vector3()),center=opening.getCenter(new T.Vector3());
   outlineShapes.set(target,outlineShape(size.z,size.y,30.968,center.y,center.z,Math.PI/2));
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
 const stairOutlines=createFloodStairOutlines(gltf.scene,navigation,rig.position,shapeMaterial);
 selections.setDefaults([...startTargets,...stairOutlines]);
 const startPivots=new Set(startTargets.map(entry=>entry.target));
 const doorGroups=new Map(doors.doors.flatMap(door=>door.leaves.map(({pivot})=>[pivot,door])));
 // Elevator call buttons, window and power strip keep the flood highlight glow.
 const explorationChoices=world.targets
   .filter(target=>!startPivots.has(target)&&target.material?.colorWrite!==false)
   .map(target=>({target,group:doorGroups.get(target)}));
 for(const window of classroomWindows)explorationChoices.push({target:window.target,isSelectable:()=>window.isOpen});
 // Wet power strip: E only triggers BubbleBot's warning; the strip itself is never operated.
 const updateStairWarning=createFloodStairWarning(navigation,collider,{ui,bot:bubbleBot});
 const updateStairEncouragement=createFloodStairEncouragement(navigation,collider,{ui,bot:bubbleBot});
 const updateSecondFloorWarning=createSecondFloorWarning(navigation,collider,{ui,bot:bubbleBot});
 const updateStayWarning=createFloodStayWarning(navigation,collider,{ui,bot:bubbleBot});
 let waterHeight;
 const updateRoofArrival=createFloodRoofArrival(roofExits,collision.radius,missions.completeEvacuation);
 const previousFoot=new T.Vector3();
 installFloodElevatorWarning(elevator,{ui,bot:bubbleBot,camera});
 const powerStripWarning=installPowerStripWarning(powerStrip,{ui,bot:bubbleBot,camera,onInspect:missions.identifyPowerStrip,onWarningEnd:missions.startEvacuation});
 world.targets.push(powerStrip);
 explorationChoices.push(...elevatorChoices,{target:powerStrip,isSelectable:()=>!powerStripWarning.hasWarned});
 selections.setChoices(explorationChoices);
 pc.yaw=startYaw;pc.pitch=0;pc.onProtection=()=>true;pc.applyView();
 function reset(showNotice=true){smoothEye.reset(spawn.y);doors.reset();for(const window of classroomWindows)window.reset();rig.position.copy(spawn);rig.rotation.set(0,0,0);tracking.position.set(0,0,0);posture.reset();pc.keys.clear();pc.yaw=startYaw;pc.pitch=0;camera.position.set(0,EYE,0);pc.applyView();if(showNotice)notify('교실 시작 위치로 돌아왔습니다.');}
 $('#pc').onclick=()=>{
   if(!ready) return;
   underwater.ambience.unlock();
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
   const endingInteraction=missions.state==='completed'&&(event.code==='KeyE'||event.code==='KeyR');
   if(endingInteraction||(controlsLocked()&&lockedKeys.has(event.code))){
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
   window.addEventListener('pointerdown',underwater.ambience.unlock,{once:true});
   window.addEventListener('keydown',underwater.ambience.unlock,{once:true});
   dev=devModule.mountDevMode({ui,scene,camera,outlines,selections,explorationChoices,previewDoor});
   started=true;
   introduced=true;
   pc.dragMode=true;
   showPlaying(true);
   ui.show();
 }
 ready=true;$('#pc').disabled=false;$('#pc').textContent='시작하기';$('#loading').hidden=true;loading('준비 완료 · 교실에서 탐색을 시작합니다.',100);$('#door-report').textContent=`교실 출입문 ${doors.doors.filter(d=>d.config.motion!=='hinge').length}곳 · 외부 출입문 ${doors.doors.filter(d=>d.config.motion==='hinge').length}곳 · 원본 문짝으로 열기 / 닫기`;let previous=performance.now(),cullTimer=0;const diagnostics=new URLSearchParams(location.search).has('diagnostics'),drawScene=!(diagnostics&&new URLSearchParams(location.search).get('render')==='off');let perf=null,frameTimes=[];const gl=renderer.getContext(),gpuExtension=gl.getExtension('WEBGL_debug_renderer_info'),gpu=gpuExtension?gl.getParameter(gpuExtension.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);if(diagnostics){perf=document.createElement('output');perf.id='diagnostics';perf.style.cssText='position:fixed;right:15px;top:15px;z-index:99;background:#001c;color:#fff;padding:12px;font:12px monospace';document.body.append(perf);}
 renderer.setAnimationLoop(time=>{const elapsed=Math.max((time-previous)/1000,0),dt=Math.min(elapsed,.05);previous=time;const admitsRain=rightWindow.admitsRain;
 // Paused: render only. Before start the rain keeps falling behind the start button.
 if(!started||ui.paused){if(!started)updateRain(dt,classroomWindows);if(drawScene)underwater.render(renderer,scene,camera,()=>outlines.render(renderer,scene,camera));return;}
 ui.tick(elapsed*1000);
 if(pc.active)opening.update(dt);
 if(introIn>=0&&(introIn-=dt)<0){introIn=-1;startBubbleBotIntro();}
 updateRain(dt,classroomWindows);updateDeskPuddle(dt,pc.active&&admitsRain);updatePowerStripPuddle(dt,pc.active&&admitsRain);if(pc.active){updateClassroomLighting(dt);waterHeight=updateWater(dt);}const cpuStart=performance.now();previousFoot.copy(rig.position);pc.update(dt,rig,collision);if(pc.active){updateRoofArrival(previousFoot,rig.position);updateStairWarning(previousFoot,rig.position);updateStairEncouragement(previousFoot,rig.position);updateStayWarning(elapsed,rig.position,waterHeight);updateSecondFloorWarning(elapsed,rig.position,waterHeight);}smoothEye.update(dt,rig.position.y,camera);const body=rig.position;camera.updateMatrixWorld(true);for(const window of classroomWindows)window.update(dt);missions.update();bubbleBot.update(dt,camera,body,ui.warningVisible);const target=pc.active?(interaction.fromCamera(camera)??nearbyWindowTarget(body)):null;interaction.current=target;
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
 const physicsMs=performance.now()-cpuStart;doors.update(dt,body);elevator.update(dt,body,delta=>{smoothEye.reset(rig.position.y);});if((cullTimer-=dt)<=0){cullTimer=.3;const p=camera.getWorldPosition(new T.Vector3());for(let{o,box}of bounds){const limit=100;o.userData.distanceVisible=o.material.opacity>0&&box.distanceToPoint(p)<limit+(o.userData.distanceVisible!==false?10:0);o.visible=o.userData.distanceVisible&&(o.userData.occlusionCell?.visible??true);}}occlusion.setEnabled(drawScene);if(drawScene)occlusion.update(camera,doors.doors.some(d=>Math.abs(d.progress-(d.open?1:0))>.001));if(drawScene)cctv.update(elapsed,renderer,camera,bounds,waterHeight);underwater.update(dt,camera,waterHeight);renderer.info.reset();if(drawScene)underwater.render(renderer,scene,camera,()=>{occlusion.render(camera);outlines.render(renderer,scene,camera);});if(perf){if(elapsed>0&&elapsed<1)frameTimes.push(elapsed);if(frameTimes.length>120)frameTimes.shift();const avg=frameTimes.reduce((a,b)=>a+b,0)/frameTimes.length;perf.textContent=`${world.zone(body)} (${body.x.toFixed(2)},${body.y.toFixed(2)},${body.z.toFixed(2)}) ${pc.yaw.toFixed(2)} ${elevator.state.phase} · ${(1/avg).toFixed(1)} FPS · ${renderer.info.render.calls} calls · ${renderer.info.render.triangles.toLocaleString()} triangles · CPU ${(performance.now()-cpuStart).toFixed(1)}ms / 이동 ${physicsMs.toFixed(1)}ms · 발높이 ${body.y.toFixed(3)}m · ${document.visibilityState}/${document.hasFocus()?'focus':'unfocused'} · ${gpu}`;}});
 window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});window.schoolExplore={renderer,scene,rig,camera,collision,world,interaction,pc,doors,elevator,reset,ui,selections,missions,opening,bubbleBot,powerStripWarning};
}
main().catch(e=>{console.error(e);$('#loading').hidden=false;loading(`불러오기 실패 · ${e.message}`,0);$('#support').textContent='로컬 서버와 모델 파일 경로를 확인한 뒤 다시 불러와 주세요.';$('#pc').disabled=true;$('#retry').hidden=false;});$('#retry').onclick=()=>location.reload();
