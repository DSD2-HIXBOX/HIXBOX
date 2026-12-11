export function captureSceneResources(scene){
 const resources=new Set(),disposed=new Set();
 const texture=value=>{if(value?.isTexture)resources.add(value);};
 scene.traverse(o=>{if(o.geometry)resources.add(o.geometry);for(const m of(o.material?(Array.isArray(o.material)?o.material:[o.material]):[])){resources.add(m);Object.values(m).forEach(texture);for(const u of Object.values(m.uniforms??{}))texture(u?.value);}});texture(scene.environment);texture(scene.background);
 const mark=e=>disposed.add(e.target);resources.forEach(r=>r.addEventListener?.('dispose',mark));
 return ()=>{for(const resource of resources){if(!disposed.has(resource))resource.dispose?.();resource.removeEventListener?.('dispose',mark);}resources.clear();disposed.clear();};
}
export function createExperienceExit({stop,dispose,navigate}){
 let exited=false;
 return async destination=>{if(exited)return false;exited=true;try{stop();await dispose();}finally{if(destination)navigate(destination);}return true;};
}
