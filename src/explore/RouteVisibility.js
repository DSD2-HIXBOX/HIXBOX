// Conservative per-floor interior culling, only in authored rooms/corridors with
// opaque separating slabs. Shell/windows/site and all stair/hall viewpoints stay.
export function routeVisible(box,feet,{shell=false}={}){
 if(shell)return true;
 const inClassroom=feet.x>30.8&&feet.x<38.5&&feet.z>-10.6&&feet.z<-1.3;
 const inCorridor=feet.x>=38.8&&feet.x<41.55&&feet.z>-35&&feet.z<15.5;
 if(!inClassroom&&!inCorridor)return true;
 if(box.min.x<30.5||box.max.x>42.1||box.min.z<-37||box.max.z>16)return true;
 const floor=2.6996+Math.round((feet.y-2.6996)/3.05)*3.05;
 return box.max.y>=floor-.1&&box.min.y<=floor+3.12;
}
