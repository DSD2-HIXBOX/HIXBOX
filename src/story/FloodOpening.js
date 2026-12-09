// Opening sequence on one clock that only advances while the scenario runs
// (not before start, not while paused):
//   0 s    lightning and thunder
//   0.3 s  lights flicker      (FloodClassroomLighting stages)
//   0.6 s  outage               (FloodClassroomLighting stages)
//   1.5 s  broadcast voice, caption and TV CCTV
//   broadcast end -> controls unlocked, mission 1 shown
export const BROADCAST_AT = 1.5;

export function createFloodOpening({ strike, startBroadcast, onFinished }) {
  let time = -1;
  let broadcasting = false;
  let finished = false;
  return {
    // Movement and interaction stay locked until the broadcast has ended.
    get locked() { return !finished; },
    update(dt) {
      if (finished) return;
      if (time < 0) {
        time = 0;
        strike();
      } else {
        time += dt;
      }
      if (!broadcasting && time >= BROADCAST_AT) {
        broadcasting = true;
        startBroadcast(() => {
          finished = true;
          onFinished();
        });
      }
    },
  };
}
