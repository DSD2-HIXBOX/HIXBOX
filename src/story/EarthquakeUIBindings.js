import {STAGES} from './EarthquakeSession.js';
// Presentation only: EarthquakeSession remains the owner of progression/outcomes.
export function missionFor(state) {
 return {number:state.stage,title:state.stageName,goal:STAGES[state.stage-1]};
}
export function selectionForStage(world, stage, startDoor) {
 const selected=stage===4?[startDoor]:stage===6?world.doors.filter(d=>d.config.motion==='hinge'):[];
 return selected.filter(Boolean).flatMap(d=>d.leaves.map(l=>({target:l.pivot,group:d})));
}
