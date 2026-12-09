import {drawChalkCard} from './card-art.js'
import {missions} from './missions.js'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {move,desks,lectern,shelf} from './movement.js'

export function createLobby(canvas,direction,cards){
 const r=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
 r.setPixelRatio(Math.min(devicePixelRatio,2))
 r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(5,1,.1,250)
 const pitch=.19
 const cameraDistance=86
 scene.background=new T.Color(getComputedStyle(canvas.closest('.classroom-stage')).backgroundColor)
 scene.add(new T.HemisphereLight(0xffffff,0xd9dfd8,2.05))
 const light=new T.DirectionalLight(0xffffff,2.6)
 light.position.set(-5,10,6);scene.add(light);light.castShadow=true
 light.shadow.mapSize.set(2048,2048)
 Object.assign(light.shadow.camera,{left:-10,right:10,top:9,bottom:-9})
 light.shadow.normalBias=.018;light.shadow.bias=-.0003;light.shadow.radius=3
 const geo=new Map(),mats=new Map()
 function material(c){if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.85}));return mats.get(c)}
 function mesh(g,m,x,y,z,parent=scene){
   const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;parent.add(o);return o
 }
 function box(x,y,z,w,h,d,c,radius=.035,parent=scene){
   const key=[w,h,d,radius].join('/')
   if(!geo.has(key))geo.set(key,new RoundedBoxGeometry(w,h,d,2,Math.min(radius,w/2,h/2,d/2)))
   return mesh(geo.get(key),c.isMaterial ? c : material(c),x,y,z,parent)
 }
 const sphere=new T.SphereGeometry(1,24,18)
 function oval(x,y,z,w,h,d,c,p){const o=mesh(sphere,material(c),x,y,z,p);o.scale.set(w,h,d);return o}
 function cylinder(x,y,z,top,base,h,c,p=scene,n=24){
   return mesh(new T.CylinderGeometry(top,base,h,n),material(c),x,y,z,p)
 }
 const wood='#b7aa92',oak='#d4cbb9',darkwood='#a99b83',cream='#eee9dd',sage='#91c9ac',metal='#718c82'
 let seed=11
 function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
 // Continuous room surfaces extend beyond the playable area and the camera crop.
 const plank=['#d8d1c2','#dfd8ca','#d7cebe','#e4ddcf','#dad2c3']
 const tile=document.createElement('canvas');tile.width=1024;tile.height=512
 const floorCtx=tile.getContext('2d')
 floorCtx.fillStyle='#c9c0af';floorCtx.fillRect(0,0,1024,512)
 for(let row=0;row<8;row++)for(let col=-1;col<5;col++){
   const x=col*256+(row%2)*128,y=row*64
   floorCtx.fillStyle=plank[(row*3+(col+4)%4)%5]
   floorCtx.fillRect(x+1,y+1,254,62)
   floorCtx.fillStyle='rgba(255,255,255,.30)';floorCtx.fillRect(x+1,y+1,254,1)
 }
 const floorMap=new T.CanvasTexture(tile);floorMap.colorSpace=T.SRGBColorSpace
 floorMap.wrapS=floorMap.wrapT=T.RepeatWrapping;floorMap.repeat.set(20,32)
 floorMap.anisotropy=Math.min(8,r.capabilities.getMaxAnisotropy())
 const floor=mesh(new T.PlaneGeometry(240,160),new T.MeshStandardMaterial({map:floorMap,roughness:.85}),0,0,50)
 floor.rotation.x=-Math.PI/2;floor.castShadow=false
 const wallFinish=new T.MeshBasicMaterial({color:scene.background,toneMapped:false})
 box(0,36,-4.22,240,72,.23,wallFinish)
 box(0,.63,-4.065,240,1.28,.10,'#91c9ac')
 for(let i=-46;i<=46;i++)box(i*.45,.61,-4.002,.027,1.2,.025,'#82b99d',.008)
 box(0,1.29,-4,240,.13,.17,'#b7aa92')
 box(0,.10,-3.99,240,.20,.15,wood)
 // Continue the front wall finishes around both inside corners.
 const sideWalls=[-1,1].map(side=>{
   const wall=new T.Group()
   const length=100,midZ=-4.10+length/2
   box(side*.12,36,midZ,.24,72,length,wallFinish,.025,wall)
   box(-side*.045,.63,midZ,.10,1.28,length,'#91c9ac',.02,wall)
   box(-side*.09,1.29,midZ,.17,.13,length,'#b7aa92',.025,wall)
   box(-side*.08,.10,midZ,.15,.20,length,wood,.025,wall)
   for(let z=-3.87;z<18;z+=.45)box(-side*.10,.61,z,.025,1.2,.027,'#82b99d',.008,wall)
   wall.traverse(part=>{part.castShadow=false})
   scene.add(wall)
   return wall
 })
 const boardStart=scene.children.length
 // Faded chalk dust, chalk grain and individual irregular strokes share a board texture.
 const board={x:0,y:2.99,z:-3.916,w:8.04,h:2.45}
 box(board.x,board.y,-4,8.35,2.76,.22,darkwood,.075)
 box(board.x,board.y,-3.905,8.23,2.64,.15,oak,.065)
 const surface=document.createElement('canvas');surface.width=2048;surface.height=624
 const ctx=surface.getContext('2d'),data=ctx.createImageData(surface.width,surface.height)
 for(let y=0;y<624;y++)for(let x=0;x<2048;x++){
   const i=(y*2048+x)*4,v=rand()*9+1.8*Math.sin(x*.01+y*.018)+2*Math.sin(y*.03)
   data.data[i]=36+v;data.data[i+1]=68+v;data.data[i+2]=63+v;data.data[i+3]=255
 }
 ctx.putImageData(data,0,0)
 const boardTex=new T.CanvasTexture(surface);boardTex.colorSpace=T.SRGBColorSpace
 board.z=-3.82
 const face=mesh(new T.PlaneGeometry(board.w,board.h),new T.MeshBasicMaterial({map:boardTex}),board.x,board.y,board.z)
 face.castShadow=false
 const cardWidth=1.59,cardHeight=1.68,centers=[-2.85,-.95,.95,2.85]
 function chalkTexture(mission){
   const c=document.createElement('canvas');c.width=320;c.height=340;const g=c.getContext('2d')
   const points=[[9,10],[311,9],[310,330],[9,331],[9,10]]
   for(let i=0;i<4;i++){
     const [x,y]=points[i],[xx,yy]=points[i+1]
     for(let j=0;j<2400;j++){
       const t=rand(),wav=Math.sin(t*9+i)*1.55+Math.sin(t*25)*.48
       const offset=(rand()+rand()+rand()-1.5)*3.4+wav
       g.fillStyle='rgba(251,249,226,'+(.13+rand()*.54)+')'
       g.fillRect(x+(xx-x)*t+(i%2?offset:0),y+(yy-y)*t+(i%2?0:offset),1+rand()*2,.7+rand()*1.4)
     }
   }
   drawChalkCard(g,mission,rand)
   const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex
 }
 const cards3d=centers.map((x,i)=>{
   const m=new T.MeshBasicMaterial({map:chalkTexture(missions[i]),transparent:true,depthWrite:false})
   const o=mesh(new T.PlaneGeometry(cardWidth,cardHeight),m,board.x+x,board.y-.14,board.z+.013)
   o.castShadow=false
   const button=cards[i];let hover=false,focus=false,pressed=false
   function style(){o.scale.setScalar(pressed?.985:hover||focus?1.045:1)}
   button.onpointerenter=()=>{hover=true;style()};button.onpointerleave=()=>{hover=false;pressed=false;style()}
   button.onfocus=()=>{focus=true;style()};button.onblur=()=>{focus=false;style()}
   button.onpointerdown=()=>{pressed=true;style()};button.onpointerup=()=>{pressed=false;style()}
   return o
 })
 box(board.x,1.63,-3.78,8.45,.15,.43,oak)
 box(2.83,1.76,-3.74,.53,.13,.22,'#b9ad98')
 box(2.83,1.71,-3.74,.54,.05,.23,'#534d46')
 for(let i=0;i<3;i++)box(-2.99+i*.24,1.733,-3.72,.2,.053,.058,['#f5f1e8','#d8cfc0','#b9c9b8'][i])
 const boardAssembly=new T.Group()
 boardAssembly.position.set(0,board.y,board.z)
 const boardParts=scene.children.slice(boardStart)
 scene.add(boardAssembly)
 for(const part of boardParts)boardAssembly.attach(part)
 // Teacher's lectern and two rows of desks with curved chair backs.
 box(lectern.x,.62,lectern.z,1.65,1.21,.86,wood,.06)
 box(lectern.x,.69,lectern.z+.445,1.39,.86,.045,'#c9bda8',.055)
 box(lectern.x,1.30,lectern.z,1.85,.18,1,oak,.07)
 function book(x,y,z,w,h,d,c){
   box(x,y,z,w,h,d,c,.015);box(x,y,z+.01,w*.96,h*.63,d,'#f2e1b8',.008)
 }
 book(lectern.x+.33,1.445,lectern.z,.65,.10,.43,'#91b5a4')
 const deskLeg='#87978d'
 for(const [x,z] of desks){
   box(x,.98,z,1.72,.145,.86,oak,.085)
   box(x,.80,z,1.50,.22,.67,'#c5baa5')
   for(const s of [-1,1]){
     for(const t of [-1,1])box(x+s*.67,.395,z+t*.28,.095,.79,.095,deskLeg)
     box(x+s*.67,.19,z,.09,.07,.62,deskLeg)
   }
   const cz=z+.72
   for(const s of [-1,1])for(const t of [-1,1])box(x+s*.31,.25,cz+t*.27,.078,.5,.078,deskLeg)
   box(x,.49,cz,.82,.12,.72,'#d4c8b3',.065)
   for(const s of [-1,1])box(x+s*.31,.73,cz+.31,.08,.56,.08,deskLeg)
   box(x,.96,cz+.32,.83,.38,.105,'#d4c8b3',.065)
 }
 book(desks[1][0]+.25,1.094,desks[1][1]-.06,.53,.07,.38,'#8eaaa8')
 book(desks[2][0]-.42,1.093,desks[2][1]-.03,.51,.07,.34,'#b89f93')
 // Cubbies and small potted plants.
 const X=shelf.x,Z=shelf.z
 for(const y of [.12,.65,1.22])box(X,y,Z,1.36,.11,.85,oak)
 for(const s of [-1,1])box(X+s*.63,.66,Z,.10,1.19,.85,wood)
 box(X,.64,Z-.39,1.28,1.14,.08,'#c2b59f')
 for(let j=0;j<5;j++)box(X-.45+j*.16,.92,Z+.05,.13,.40+(j%2)*.09,.47,['#8eaaa0','#c1ab9b','#c4b99e','#afbec3','#afb9a9'][j])
 box(X+.13,.34,Z+.03,.65,.30,.56,'#a6b9ad')
 function plant(x,y,z,size){
   const g=new T.Group();g.position.set(x,y,z);g.scale.setScalar(size);scene.add(g)
   cylinder(0,.19,0,.245,.18,.38,'#b89f8b',g);cylinder(0,.37,0,.26,.25,.09,'#c5ad98',g)
   cylinder(0,.416,0,.215,.21,.014,'#816f5d',g)
   for(let i=0;i<9;i++){const a=i*2.4,b=i%3
     const leaf=oval(Math.sin(a)*.14,.65+b*.06,Math.cos(a)*.14,.095,.26,.088,['#668e60','#86aa72','#759968'][b],g)
     leaf.rotation.z=-Math.sin(a)*.57;leaf.rotation.x=Math.cos(a)*.57
   }
 }
 plant(X,1.285,Z,.9);plant(lectern.x-.67,1.39,lectern.z-.04,.63)
 // A single schoolchild with articulated limbs and a small canvas backpack.
 const actor=new T.Group(),body=new T.Group();actor.add(body);scene.add(actor);actor.position.z=1.95
 const skin='#edb48a',hair='#52382e',shirt='#91c9ac',navy='#3e4845',bag='#55645d'
 oval(0,1.02,0,.33,.37,.22,shirt,body)
 box(0,.72,0,.56,.25,.39,navy,.085,body)
 cylinder(0,1.36,0,.12,.12,.19,skin,body)
 oval(0,1.64,0,.349,.36,.318,skin,body)
 oval(0,1.75,.036,.373,.309,.326,hair,body)
 for(let i=0;i<5;i++)oval((i-2)*.111,1.86+.045*Math.cos(i),-.203,.125,.127,.13,hair,body)
 for(const s of [-1,1]){
   oval(s*.326,1.6,-.015,.075,.093,.07,skin,body)
   oval(s*.112,1.65,-.298,.025,.034,.021,hair,body)
   box(s*.186,1.07,-.17,.074,.53,.075,bag,.03,body)
 }
 box(0,1.00,.216,.49,.49,.24,bag,.085,body)
 box(0,.92,.346,.37,.20,.091,'#789b88',.046,body)
 box(0,1.155,.335,.42,.095,.06,'#a0cdb5',.032,body)
 const limbs=[]
 for(const s of [-1,1]){
   const arm=new T.Group(),leg=new T.Group();body.add(arm,leg)
   arm.position.set(s*.31,1.24,0);leg.position.set(s*.146,.68,0)
   oval(0,-.105,0,.122,.164,.13,shirt,arm)
   oval(s*.016,-.274,0,.085,.16,.083,skin,arm)
   oval(0,-.093,0,.139,.175,.15,navy,leg)
   cylinder(0,-.323,0,.087,.078,.28,skin,leg)
   cylinder(0,-.476,0,.088,.089,.155,cream,leg)
   oval(0,-.566,-.042,.12,.104,.18,'#897a68',leg)
   box(0,-.631,-.04,.225,.058,.328,cream,.026,leg)
   limbs.push({arm,leg,s})
 }
 function resize(){
   const w=canvas.clientWidth,h=canvas.clientHeight,aspect=w/h
   const height=Math.max(6.35,11.65/aspect),width=height*aspect
   const targetY=height*.27+.52
   const sin=Math.sin(pitch),cos=Math.cos(pitch)
   camera.position.set(0,targetY+cameraDistance*sin,cameraDistance*cos)
   camera.lookAt(0,targetY,0)
   boardAssembly.scale.setScalar(Math.min(width*.76/8.45,height*.47/2.76))
   const framingY=targetY+(height*.135+board.z*sin)/cos
   boardAssembly.position.y=framingY-height*.085/cos
   // Match the previous framing at the chalkboard plane as the viewport changes.
   const boardDepth=cameraDistance-(framingY-targetY)*sin-board.z*cos
   camera.aspect=aspect
   camera.fov=T.MathUtils.radToDeg(2*Math.atan(height/(2*boardDepth)))
   camera.updateProjectionMatrix();camera.updateMatrixWorld();r.setSize(w,h,false)
   const halfRoom=Math.max(5.72,width*.452)
   sideWalls[0].position.x=-halfRoom;sideWalls[1].position.x=halfRoom
   boardAssembly.updateMatrixWorld(true)
   cards3d.forEach((o,i)=>{
     const corners=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([x,y])=>{
       const v=new T.Vector3(o.position.x+x*cardWidth/2,o.position.y+y*cardHeight/2,o.position.z)
       boardAssembly.localToWorld(v).project(camera)
       return ((v.x+1)*50)+'% '+((1-v.y)*50)+'%'
     })
     cards[i].style.clipPath='polygon('+corners.join(',')+')'
   })
 }
 new ResizeObserver(resize).observe(canvas);resize()
 let previous=0,phase=0
 r.setAnimationLoop(time=>{
   const dt=Math.min(.05,(time-previous)/1000);previous=time
   const [dx,dz]=direction(),walking=move(actor.position,dx,dz,dt)
   if(walking){phase+=dt*10;const target=Math.atan2(-dx,-dz)
     actor.rotation.y+=Math.atan2(Math.sin(target-actor.rotation.y),Math.cos(target-actor.rotation.y))*Math.min(1,dt*15)}
   const wave=walking?Math.sin(phase):0
   for(const {arm,leg,s} of limbs){leg.rotation.x=wave*s*.48;arm.rotation.x=-wave*s*.46}
   body.position.y=.008+Math.abs(wave)*.037;r.render(scene,camera)
 })
}
