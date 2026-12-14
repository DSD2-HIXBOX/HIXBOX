import './style.css'
import {createLobby} from './scene.js'
import {missions} from './missions.js'
import {scenarioDestination} from './scenario-links.js'
window.addEventListener('mission-select',event=>{const url=scenarioDestination(event.detail?.id);if(url)window.location.assign(url)})

const held=new Set()
const inputs={KeyA:[-1,0],KeyD:[1,0],KeyW:[0,-1],KeyS:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
const classroom=document.querySelector('.classroom-stage')
const heroModelStatus=document.querySelector('.hero-model-status')
import('./hero-model.js')
 .then(({createHeroModel})=>createHeroModel(document.querySelector('.hero-model-view')))
 .catch(error=>{
  console.error('Failed to initialize the 3D school model.',error)
  if(heroModelStatus){
   heroModelStatus.dataset.state='error'
   heroModelStatus.textContent='학교 모델 로딩 모듈을 불러오지 못했습니다. 브라우저 콘솔을 확인해 주세요.'
   heroModelStatus.hidden=false
  }
 })
window.addEventListener('keydown',e=>{
 if(!inputs[e.code])return
 if(e.code.startsWith('Arrow')&&!classroom.matches(':hover')&&!classroom.contains(document.activeElement))return
 e.preventDefault();held.add(e.code)
})
window.addEventListener('keyup',e=>held.delete(e.code))
window.addEventListener('blur',()=>held.clear())
document.addEventListener('visibilitychange',()=>held.clear())
function direction(){
 let x=0,z=0
 for(const code of held){x+=inputs[code][0];z+=inputs[code][1]}
 return [Math.sign(x),Math.sign(z)]
}
const cards=missions.map(({id,label})=>{
 const button=document.createElement('button')
 button.type='button';button.setAttribute('aria-label',label)
 button.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('mission-select',{detail:{id}})))
 document.querySelector('.classroom-stage nav').append(button)
 return button
})
function startLobby(){createLobby(document.querySelector('.classroom-stage canvas'),direction,cards)}
document.fonts.load('100px "Classroom Chalk"',missions.map(m=>m.label).join('')).then(startLobby,startLobby)
