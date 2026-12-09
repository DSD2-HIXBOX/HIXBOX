export const desks=[[-3.2,1.3],[3.2,1.3],[-3.2,2.94],[3.2,2.94]]
export const lectern={x:-4.6,z:-2.9,w:1.85,d:1}
export const shelf={x:4.92,z:-3.55,w:1.35,d:.85}
export const furniture=[lectern,shelf,...desks.flatMap(([x,z])=>[
  {x,z,w:1.72,d:.86},{x,z:z+.72,w:.81,d:.79}
])]
export function clear(x,z){
 const radius=.26
 return Math.abs(x)<=5.65-radius && z>=-4+radius && z<=3.95-radius &&
 furniture.every(o=>Math.hypot(Math.max(0,Math.abs(x-o.x)-o.w/2),Math.max(0,Math.abs(z-o.z)-o.d/2))>=radius)
}
export function move(p,dx,dz,dt){
 const length=Math.hypot(dx,dz)
 if(!length)return false
 const step=2.75*Math.min(dt,.05)/length
 const x=p.x+dx*step,z=p.z+dz*step
 let moved=false
 if(dx&&clear(x,p.z)){p.x=x;moved=true}
 if(dz&&clear(p.x,z)){p.z=z;moved=true}
 return moved
}
