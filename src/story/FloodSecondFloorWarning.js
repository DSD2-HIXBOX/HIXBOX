import { playBubbleBotLines } from './BubbleBotSpeech.js';

const notice = '벌써 2층까지 물이 올라왔어. 서둘러서 올라가야 할 것 같아.';
const urgent = '이제 진짜 위험해. 서둘러서 이동하자!';

export function createSecondFloorWarning({ levels, ramps, wells }, collider, { ui, bot }) {
  const landing = levels[1];
  const flights = ramps.filter(r => r.storey === 1 && Math.abs(r.low - landing) < 0.02);
  let phase = 'watching', remaining = 5;
  let clearAlert;

  function hasReachedStairs(foot) {
    if (foot.y >= levels[2] - 0.04) return true;
    if (foot.y > landing + 0.35) return wells.some(({ min, max }) =>
      foot.x >= min[0] && foot.x <= max[0] && foot.z >= min[2] && foot.z <= max[2]);
    if (foot.y < landing - 0.08) return false;
    return flights.some(({ min, max }) =>
      foot.x >= min[0] - 0.03 && foot.x <= max[0] + 0.03 &&
      foot.z >= min[2] - 0.03 && foot.z <= max[2] + 0.03 &&
      collider.floorAt(foot.x, foot.z, foot.y) > landing + 0.05);
  }

  return function update(dt, foot, waterHeight) {
    if (phase === 'done' || !(waterHeight >= landing)) return;
    if (hasReachedStairs(foot)) {
      // Before the notice, use the current position each frame: someone can
      // step onto a stair and return to the flooded classroom or corridor.
      if (phase === 'watching') return;
      phase = 'done';
      clearAlert?.();
      return;
    }
    if (phase === 'watching') {
      // Compare the water to the storey's floor, independently of the height
      // of the surface the player is standing on (sills, props, raised floors).
      if (foot.y < landing - 0.08 || foot.y >= levels[2] - 0.04) return;
      phase = 'speaking';
      playBubbleBotLines(ui, 'second-floor', [notice], { mouth: bot.voice, onEnd: () => {
        if (phase === 'speaking') phase = 'waiting';
      } });
    } else if (phase === 'waiting') {
      remaining -= dt;
      if (remaining > 0) return;
      phase = 'urgent';
      clearAlert = ui.warning(urgent);
      playBubbleBotLines(ui, 'second-floor-urgent', [urgent], { mouth: bot.voice, onEnd: () => {
        phase = 'done';
        clearAlert?.();
      } });
    }
  };
}
