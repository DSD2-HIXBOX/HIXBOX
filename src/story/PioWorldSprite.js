import {PioPersonalSpace} from './PioPersonalSpace.js';
import {PioRecovery} from './PioRecovery.js';
import * as T from 'three';
import {SPRITE_FILES,ARM_PIVOT} from '../agents/pio/sprite-manifest.js';
import {MOTION as M} from '../agents/pio/motion-config.js';
import {PioCollision,PioLocomotion} from './PioNavigation.js';
const W=600,H=700,PAD=96,CW=W+PAD*2,CH=H+PAD*2;
const rad=d=>d*Math.PI/180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function keys(frames,t){for(let i=1;i<frames.length;i++){if(t<=frames[i][0]){const a=frames[i-1],b=frames[i],u=clamp((t-a[0])/(b[0]-a[0]),0,1),e=(1-Math.cos(u*Math.PI))/2;return a[1]+(b[1]-a[1])*e;}}return frames.at(-1)[1];}
function image(url){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('삐오 스프라이트 로딩 실패'));im.src=url;});}
export async function createWorldPio({scene,rig,camera,collision,assetBase}){
 const images=Object.fromEntries(await Promise.all(Object.entries(SPRITE_FILES).map(async([key,file])=>[key,await image(new URL(file,assetBase).href)])));
 const viewFrustum=new T.Frustum(),viewProjection=new T.Matrix4(),viewSphere=new T.Sphere();
 const nav=new PioLocomotion(new PioCollision(collision)),recovery=new PioRecovery(),personal=new PioPersonalSpace(nav);
 const root=new T.Group();root.name='pio-world-agent';root.visible=false;scene.add(root);
 const canvas=document.createElement('canvas');canvas.width=CW;canvas.height=CH;const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;
 const unit=nav.collision.height/H,material=new T.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.025,depthTest:true,depthWrite:true,toneMapped:false,side:T.DoubleSide});
 const mesh=new T.Mesh(new T.PlaneGeometry(CW*unit,CH*unit),material);mesh.name='pio-original-sprite';root.add(mesh);
 const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;const s=shadowCanvas.getContext('2d'),gradient=s.createRadialGradient(32,32,0,32,32,32);gradient.addColorStop(0,'rgba(43,38,35,.22)');gradient.addColorStop(.6,'rgba(43,38,35,.07)');gradient.addColorStop(1,'rgba(43,38,35,0)');s.fillStyle=gradient;s.fillRect(0,0,64,64);
 const shadowMap=new T.CanvasTexture(shadowCanvas);shadowMap.colorSpace=T.SRGBColorSpace;const shadow=new T.Mesh(new T.PlaneGeometry(.7,.46),new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false,depthTest:true,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-64,polygonOffsetUnits:-64}));shadow.name='pio-contact-shadow';shadow.rotation.x=-Math.PI/2;shadow.position.y=.035;root.add(shadow);
 let baseGround=null;
 let stairTransit=false;
 let spawnDistance=2,movementHold=false,walkWhileSpeaking=false;
 let emit=()=>{},motion='idle',motionTime=0,motionDone=null,clock=0,gait=0,drawAge=1,fade=0,wantedVisible=false,lastFrame=0,baseY=0;
 function finish(completed){motionDone?.({name:motion,completed});if(motionDone)emit('animationend',{name:motion,completed});motionDone=null;}
 function play(name){if(!['idle','greet','warn','bounce'].includes(name))return Promise.reject(Error('Unknown Pio animation'));finish(false);motion=name;motionTime=0;emit('animationstart',{name});if(name==='idle')return Promise.resolve({name,completed:true});return new Promise(resolve=>motionDone=resolve);}
 function drawArm(im,x,y,width,pivotX,angle){const height=width*im.height/im.width,px=x+width*pivotX,py=y+height*.18;ctx.save();ctx.translate(px,py);ctx.rotate(rad(angle));ctx.drawImage(im,-width*pivotX,-height*.18,width,height);ctx.restore();}
 function part(im,frame,{x=0,y=0,angle=0,pivot=[50,50]}={}){ctx.save();ctx.translate(x,y);ctx.translate(W*pivot[0]/100,H*pivot[1]/100);ctx.rotate(rad(angle));ctx.drawImage(im,frame*264,0,264,308,-W*pivot[0]/100,-H*pivot[1]/100,W,H);ctx.restore();}
 function redraw(frame,moving,power){
  ctx.clearRect(0,0,CW,CH);ctx.save();ctx.translate(PAD,PAD);
  const relative=frame*22.5,side=-Math.sin(rad(relative)),beat=Math.sin(gait),R=M.run;
  const active=motion!=='idle',front=!moving&&(frame===0||active);
  let angle=0,shift=0;
  if(motion==='greet'){const duration=M.greet.duration/1000,t=clamp(motionTime/duration,0,1);angle=keys([[0,0],...M.greet.angles.map((v,i)=>[(i+1)/(M.greet.angles.length+1),v]),[1,0]],t);shift=Math.sign(angle)*W*M.greet.shift/100*Math.abs(angle)/7;}
  else if(motion==='warn')shift=W*M.warn.shake/100*Math.sin(motionTime*48)*Math.max(0,1-motionTime/(M.warn.shakeDuration/1000));
  else if(!moving)angle=Math.sin(clock/(M.tilt.duration/1000))*.8;
  ctx.translate(W/2+shift,H*.984);ctx.rotate(rad(angle+(moving?side*R.lean*power:0)));ctx.translate(-W/2,-H*.984);
  if(front){
   let armAngle=8;if(motion==='greet'){const t=clamp(motionTime/(M.greet.duration/1000),0,1),A=M.wave,frames=[[0,A.rest]];for(let i=0;i<=A.swings*2;i++)frames.push([A.raise+(1-A.raise-A.lower)*i/(A.swings*2),i%2===0?A.up:A.down]);frames.push([1,A.rest]);armAngle=keys(frames,t);}
   drawArm(images.armL,W*.024,H*.54,W*.23,.76,-8);drawArm(images.armR,W*.748,H*.54,W*.228,.23,armAngle);ctx.drawImage(images.front,0,0,W,H);
   if(motion==='warn'&&Math.sin(motionTime*Math.PI*2/(M.warn.blinkPeriod/1000))>0){ctx.save();ctx.beginPath();ctx.rect(W*.373,H*.01,W*(1-.365-.373),H*(1-.856-.01));ctx.clip();ctx.filter='brightness(1.25) saturate(1.7)';ctx.drawImage(images.front,0,0,W,H);ctx.restore();}
  }else{
   const reach=side*R.legReach/100*W*power*Math.cos(gait),liftA=Math.max(0,beat)*R.legLift/100*H*power,liftB=Math.max(0,-beat)*R.legLift/100*H*power,bob=-R.bob/100*H*power*Math.abs(beat),armAngle=(-Math.cos(gait)*side*R.armSwing+beat*(1-Math.abs(side))*R.armFlap)*power;
   part(images.spinLegB,frame,{x:reach,y:-liftB});part(images.spinLegA,frame,{x:-reach,y:-liftA});
   part(images.spinArmL,frame,{y:bob,angle:armAngle,pivot:ARM_PIVOT[frame].l??[50,50]});part(images.spinArmR,frame,{y:bob,angle:armAngle,pivot:ARM_PIVOT[frame].r??[50,50]});
   part(images.spinBody,frame,{y:bob});part(images.spinArmO,frame,{y:bob,angle:armAngle,pivot:ARM_PIVOT[frame].o??[50,50]});
  }
  ctx.restore();
  // Anchor the lowest opaque foot pixel on the real support plane, including turns.
  const band=210,data=ctx.getImageData(0,CH-band,CW,band).data;let bottom=PAD+H*.984;
  find:for(let y=band-1;y>=0;y--)for(let x=0;x<CW;x+=2)if(data[(y*CW+x)*4+3]>32){bottom=CH-band+y+1;break find;}
  baseY=(bottom-CH/2)*unit;mesh.position.y=baseY;texture.needsUpdate=true;lastFrame=frame;
 }
 function update(dt,{paused=false,conversing=false,doorStamp='',recoveryBlocked=false,nearDoor=false,onRelocate=()=>{}}={}){
  dt=clamp(dt,0,.05);clock+=dt;
  if(wantedVisible&&!nav.placed){const forward=camera.getWorldDirection(new T.Vector3());nav.spawn(rig.position,forward,{distance:spawnDistance});}
  const relocated=recovery.update(dt,nav,rig.position,camera.getWorldDirection(new T.Vector3()),{blocked:paused||movementHold||recoveryBlocked});if(relocated)onRelocate(relocated);
  const retreated=personal.update(dt,rig.position,{blocked:paused||recoveryBlocked,doorStamp,nearDoor});
  if(!retreated)nav.update(dt,rig.position,{paused:paused||movementHold,conversing:(conversing&&!(walkWhileSpeaking&&nav.mode==='guide'))||motion==='greet'||motion==='warn',doorStamp});
  root.visible=!stairTransit&&nav.placed&&(wantedVisible||fade>.001);if(!root.visible)return;
  root.position.copy(nav.position);if(nav.distanceMoved>.00001||relocated||baseGround===null)baseGround=nav.collision.ground(nav.position);root.position.y=baseGround;fade=T.MathUtils.damp(fade,wantedVisible?1:0,12,dt);material.opacity=fade;shadow.material.opacity=fade;
  const view=Math.atan2(camera.getWorldPosition(new T.Vector3()).x-nav.position.x,camera.getWorldPosition(new T.Vector3()).z-nav.position.z);mesh.rotation.y=view;
  const frame=((Math.round((view-nav.heading)*8/Math.PI)%16)+16)%16;
  const actualSpeed=dt?nav.distanceMoved/dt:0;gait+=nav.distanceMoved/(M.run.stepLength*nav.collision.height)*Math.PI;
  if(!paused){motionTime+=dt;const duration=motion==='greet'?M.greet.duration:motion==='warn'?M.warn.blinkPeriod*M.warn.blinks:motion==='bounce'?M.bounce.duration:Infinity;if(motionTime*1000>=duration){finish(true);motion='idle';}}
  viewFrustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));viewSphere.center.copy(root.position).y+=.55;viewSphere.radius=.8;const onScreen=viewFrustum.intersectsSphere(viewSphere);
  drawAge+=dt;if(!paused&&onScreen&&(drawAge>=(nav.moving||motion!=='idle'?1/24:1/12)||frame!==lastFrame)){drawAge=0;redraw(frame,nav.moving,clamp(actualSpeed/2.2,0,1));}
  const jump=motion==='bounce'?Math.max(0,keys([[0,0],[.12,0],[.38,M.bounce.height/100],[.58,0],[.74,M.bounce.secondHeight/100],[.88,0],[1,0]],motionTime/(M.bounce.duration/1000)))*nav.collision.height:0;mesh.position.y=baseY+jump;shadow.material.opacity=fade*(1-jump*2);
 }
 const character={setHome(){},setInteractive(){},contains:()=>false,placeAt(){},resetToHome(){},
  show(){wantedVisible=true;nav.spawn(rig.position,camera.getWorldDirection(new T.Vector3()),{distance:spawnDistance});return Promise.resolve();},
  hide(){wantedVisible=false;nav.visible=false;return Promise.resolve();},
  play,bounce:()=>play('bounce'),runTo:()=>Promise.resolve({arrived:false,reason:'screen-space-movement-disabled'}),goHome:()=>Promise.resolve({arrived:false,reason:'screen-space-movement-disabled'}),
  get state(){return nav.moving?'roam':motion;},get moving(){return nav.moving;},get position(){return nav.position.clone();},
  destroy(){finish(false);root.removeFromParent();mesh.geometry.dispose();material.dispose();texture.dispose();shadow.geometry.dispose();shadow.material.dispose();shadowMap.dispose();}};
 return {root,nav,character,update,personalObstacle:personal.obstacle,characterFactory(options){emit=options.emit;return character;},
  setStairWaiting(position){stairTransit=true;root.visible=false;nav.visible=false;movementHold=true;nav.setMode('idle');nav.position.copy(position);nav.placed=true;baseGround=null;root.position.copy(position);fade=0;personal.reset();},
  finishStairWaiting(){stairTransit=false;nav.visible=wantedVisible;movementHold=false;},
  setWalkWhileSpeaking(value){walkWhileSpeaking=!!value;},setMovementHold(value){movementHold=!!value;},setSpawnDistance(value){spawnDistance=Math.max(1,Math.min(4,value));},setMode:mode=>nav.setMode(mode),guideTo:(p,options)=>nav.guideTo(p,options),reset({resume=false}={}){stairTransit=false;finish(false);motion='idle';motionTime=0;gait=0;nav.reset();recovery.reset();personal.reset();baseGround=null;movementHold=false;walkWhileSpeaking=false;spawnDistance=2;wantedVisible=resume;fade=0;root.visible=false;},
  body(){return nav.visible&&nav.placed?{position:nav.position,height:nav.collision.height,radius:nav.collision.radius}:null;},
  getState:()=>({...nav.getState(),recovery:{count:recovery.count,last:recovery.last},personalSpace:{retreating:personal.retreating,distance:Math.hypot(nav.position.x-rig.position.x,nav.position.z-rig.position.z)},renderPosition:root.position.toArray()})};
}
