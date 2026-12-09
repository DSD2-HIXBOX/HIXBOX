import paiGif from '../캐릭터/파이.gif'
import sosoGif from '../캐릭터/소소.gif'
import ppioGif from '../캐릭터/삐오.gif'
import bubblebotGif from '../캐릭터/버블봇.gif'
import paiStill from '../캐릭터/character-pai-still.png'
import sosoStill from '../캐릭터/character-soso-still.png'
import ppioStill from '../캐릭터/character-ppio-still.png'
import bubblebotStill from '../캐릭터/character-bubblebot-still.png'

const revealItems=document.querySelectorAll('[data-reveal]')

if('IntersectionObserver' in window){
 const observer=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(entry.isIntersecting){
    entry.target.classList.add('is-visible')
    observer.unobserve(entry.target)
   }
  }
 },{threshold:.12,rootMargin:'0px 0px -32px 0px'})

 for(const item of revealItems){
  item.classList.add('reveal')
  observer.observe(item)
 }
}

const characterAssets={
 pai:{still:paiStill,animated:paiGif},
 soso:{still:sosoStill,animated:sosoGif},
 ppio:{still:ppioStill,animated:ppioGif},
 bubblebot:{still:bubblebotStill,animated:bubblebotGif}
}

for(const card of document.querySelectorAll('.character-card')){
 const image=card.querySelector('.character-image')
 const assets=characterAssets[card.dataset.character]
 if(!image||!assets)throw new Error(`Missing character image setup for ${card.dataset.character}.`)
 image.src=assets.still
 card.addEventListener('mouseenter',()=>{
  image.src=assets.animated
  card.classList.add('is-hovered')
 })
 card.addEventListener('mouseleave',()=>{
  image.src=assets.still
  card.classList.remove('is-hovered')
 })
}

const navLinks=[...document.querySelectorAll('[data-nav-link]')]
const navIndicator=document.querySelector('.nav-indicator')

function selectNavLink(link){
 for(const item of navLinks){
  if(item===link)item.setAttribute('aria-current','page')
  else item.removeAttribute('aria-current')
 }
 navIndicator.style.width=`${link.offsetWidth}px`
 navIndicator.style.transform=`translateX(${link.offsetLeft}px)`
}

for(const link of navLinks){
 link.addEventListener('click',()=>selectNavLink(link))
}

const introLink=navLinks.find(link=>link.hash==='#top')
const initialLink=navLinks.find(link=>link.hash===location.hash)||introLink
selectNavLink(initialLink)
window.addEventListener('hashchange',()=>{
 const link=navLinks.find(item=>item.hash===location.hash)
 if(link)selectNavLink(link)
})
window.addEventListener('resize',()=>selectNavLink(document.querySelector('[aria-current="page"]')||introLink))

if('IntersectionObserver' in window){
 const sectionObserver=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(entry.isIntersecting){
    const link=navLinks.find(item=>item.hash===`#${entry.target.id}`)
    if(link)selectNavLink(link)
   }
  }
 },{rootMargin:'-38% 0px -52% 0px',threshold:0})

 for(const link of navLinks){
  const section=document.querySelector(link.hash)
  if(section)sectionObserver.observe(section)
 }
}

const teamMenu=document.querySelector('.team-menu')
const teamToggle=document.querySelector('.team-toggle')
const teamDropdown=document.querySelector('.team-dropdown')

function setTeamDropdownOpen(isOpen){
 teamToggle.setAttribute('aria-expanded',String(isOpen))
 teamDropdown.hidden=!isOpen
}

teamToggle.addEventListener('click',()=>{
 setTeamDropdownOpen(teamDropdown.hidden)
})

document.addEventListener('pointerdown',event=>{
 if(!teamMenu.contains(event.target))setTeamDropdownOpen(false)
})

document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!teamDropdown.hidden){
  setTeamDropdownOpen(false)
  teamToggle.focus()
 }
})

window.addEventListener('scroll',()=>{
 setTeamDropdownOpen(false)
},{passive:true})
