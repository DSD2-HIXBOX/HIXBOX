// Inside the previously surveyed playground zone, ~36m from the west facade.
export const SAFE_GROUND=Object.freeze({id:'playground-assembly',x:-11.5,z:5,y:1.54556,radius:3});
export const FIELD_PATH=Object.freeze([[24.5,2.6996,19.6],[17.8,2.518643,19.6],[17.8,2.395557,18],[15.8,2.395557,18],[15.8,2.395557,17.6],[1.4,1.54556,17.6],[-11.5,1.54556,5]]);
export const PIO_ASSEMBLY=Object.freeze([-13,1.54556,5]);
export function inSafeGround(p){return Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)&&Math.abs(p.y-SAFE_GROUND.y)<.25&&Math.hypot(p.x-SAFE_GROUND.x,p.z-SAFE_GROUND.z)<=SAFE_GROUND.radius;}

export const onAssemblySteps=(x,z,y)=>x>=17&&x<=24.8&&z>=19.3&&z<=24.5&&y>=1.5&&y<=2.72;
