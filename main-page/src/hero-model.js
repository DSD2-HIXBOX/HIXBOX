import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {loadHeroModel} from './load-hero-model.js'

const modelPath = '학교 모델링/school.glb'

export function createHeroModel(viewport){
 if(!viewport)throw new Error('The hero model viewport is missing.')
 const canvas=viewport.querySelector('canvas')
 const status=viewport.querySelector('.hero-model-status')
 if(!canvas||!status)throw new Error('The hero model canvas or status element is missing.')

 function showError(error){
  console.error(`Failed to load the 3D school model from ${modelPath}.`,error)
  viewport.dataset.modelError='true'
  delete viewport.dataset.modelLoaded
  status.dataset.state='error'
  status.textContent=`학교 모델을 불러오지 못했습니다. ${modelPath} 경로와 브라우저 콘솔을 확인해 주세요.`
  status.hidden=false
 }

 let renderer
 try{
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true})
 }catch(error){
  showError(error)
  return
 }

 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2))
 renderer.setClearColor(0x000000,0)
 const scene=new THREE.Scene()
 const camera=new THREE.PerspectiveCamera(32,1,.1,1000)
 scene.add(new THREE.HemisphereLight(0xffffff,0xd9dfd8,2.05))
 const keyLight=new THREE.DirectionalLight(0xffffff,2.6)
 keyLight.position.set(-5,10,6)
 scene.add(keyLight)

 const controls=new OrbitControls(camera,viewport)
 controls.enableDamping=true
 controls.dampingFactor=.06
 controls.enablePan=false
 controls.enableZoom=false
 controls.minPolarAngle=THREE.MathUtils.degToRad(22)
 controls.maxPolarAngle=THREE.MathUtils.degToRad(88)
 controls.autoRotate=true
 controls.autoRotateSpeed=.35

 let modelRadius=0,modelCorners=[]
 let hasModel=false
 const cameraDirection=new THREE.Vector3(.16,.65,1).normalize()

 function fitCamera(){
  if(!modelCorners.length)return
  const verticalFov=THREE.MathUtils.degToRad(camera.fov)
  const horizontalFov=2*Math.atan(Math.tan(verticalFov/2)*camera.aspect)
  const currentDirection=camera.position.clone().sub(controls.target)
  if(currentDirection.lengthSq()>.0001)cameraDirection.copy(currentDirection.normalize())
  const forward=cameraDirection.clone().negate()
  const right=new THREE.Vector3().crossVectors(forward,new THREE.Vector3(0,1,0)).normalize()
  const up=new THREE.Vector3().crossVectors(right,forward).normalize()
  const horizontalLimit=Math.tan(horizontalFov/2),verticalLimit=Math.tan(verticalFov/2)
  const offset=new THREE.Vector3()
  let distance=0
  for(const corner of modelCorners){
   offset.copy(corner).sub(controls.target)
   const depth=offset.dot(cameraDirection)
   distance=Math.max(
    distance,
    depth+Math.abs(offset.dot(right))/horizontalLimit,
    depth+Math.abs(offset.dot(up))/verticalLimit
   )
  }
  distance=Math.max(distance,modelRadius*.1)*1.05
  camera.position.copy(controls.target).addScaledVector(cameraDirection,distance)
  camera.near=Math.max(modelRadius/1000,.01)
  camera.far=distance+modelRadius*3
  camera.updateProjectionMatrix()
  controls.minDistance=distance*.7
  controls.maxDistance=distance*1.6
 }

 function resize(){
  const width=viewport.clientWidth
  const height=viewport.clientHeight
  if(!width||!height)return
  renderer.setSize(width,height,false)
  camera.aspect=width/height
  camera.updateProjectionMatrix()
  if(hasModel){fitCamera();controls.update()}
 }

 const resizeObserver=new ResizeObserver(resize)
 resizeObserver.observe(viewport)
 window.addEventListener('resize',resize)
 resize()

 const loader=new GLTFLoader()
 const onLoad=gltf=>{
   try{
    const model=gltf.scene
    const bounds=new THREE.Box3().setFromObject(model)
    if(bounds.isEmpty())throw new Error('The loaded school model has no visible geometry.')
    const center=bounds.getCenter(new THREE.Vector3())
    const size=bounds.getSize(new THREE.Vector3())
    modelRadius=size.length()/2
    if(!Number.isFinite(modelRadius)||modelRadius<=0)throw new Error('The loaded school model has invalid bounds.')
    model.position.sub(center)
    scene.add(model)
    model.updateMatrixWorld(true)
    modelCorners=[]
    model.traverse(part=>{
     if(!part.isMesh)return
     if(!part.geometry.boundingBox)part.geometry.computeBoundingBox()
     const box=part.geometry.boundingBox
     for(const x of [box.min.x,box.max.x]){
      for(const y of [box.min.y,box.max.y]){
       for(const z of [box.min.z,box.max.z]){
        modelCorners.push(new THREE.Vector3(x,y,z).applyMatrix4(part.matrixWorld))
       }
      }
     }
    })
    if(!modelCorners.length)throw new Error('The loaded school model has no mesh geometry.')
    hasModel=true
    fitCamera()
    controls.update()
    status.hidden=true
    delete viewport.dataset.modelError
    viewport.dataset.modelLoaded='true'
    renderer.setAnimationLoop(()=>{
     controls.update()
     fitCamera()
     renderer.render(scene,camera)
    })
   }catch(error){
    showError(error)
   }
  };
 const onProgress=event=>{if(event.total>0)status.textContent='학교 모델을 불러오는 중... '+Math.round(event.loaded/event.total*100)+'%';};
 if(import.meta.env.DEV)loader.load(new URL('hero-school.glb',document.baseURI).href,onLoad,onProgress,showError);
 else loadHeroModel(loader,onProgress).then(onLoad,showError);


 window.addEventListener('pagehide',()=>{
  renderer.setAnimationLoop(null)
  resizeObserver.disconnect()
  window.removeEventListener('resize',resize)
  controls.dispose()
  renderer.dispose()
 },{once:true})
}
