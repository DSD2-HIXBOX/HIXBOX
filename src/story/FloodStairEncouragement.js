import { playBubbleBotLines } from './BubbleBotSpeech.js';

const lines = [
  '잘하고 있어!',
  '조금만 더 힘내서 안전한 곳으로 대피하자. 거의 다 왔어!',
];

export function createFloodStairEncouragement(navigation, collider, { ui, bot }) {
  const landing = navigation.levels[2];
  const flights = navigation.ramps.filter(r =>
    Math.abs(r.high - landing) < 0.02 || Math.abs(r.low - landing) < 0.02);
  let approaching = null;
  let spoken = false;

  return function update(previous, foot) {
    if (spoken || (previous.x === foot.x && previous.z === foot.z)) return;
    if (Math.abs(foot.y - landing) > 0.65) { approaching = null; return; }
    for (const flight of flights) {
      const alongX = flight.axis === 'x';
      const cross = alongX ? foot.z : foot.x;
      const lateral = alongX ? 2 : 0;
      const axis = alongX ? 0 : 2;
      if (cross < flight.min[lateral] - 0.1 || cross > flight.max[lateral] + 0.1 ||
          foot[flight.axis] < flight.min[axis] - 0.8 || foot[flight.axis] > flight.max[axis] + 0.8) continue;

      const ascending = (foot[flight.axis] - previous[flight.axis]) * (flight.risingPositive ? 1 : -1) > 0;
      const floor = collider.floorAt(foot.x, foot.z, foot.y);
      if (floor === null) return;
      if (flight.high < landing + 0.02) {
        if (ascending && floor < landing - 0.05) approaching = flight;
        if (approaching !== flight || Math.abs(floor - landing) > 0.04) return;
      } else {
        // Also cover players who enter the upward flight directly from floor three.
        if (!ascending || floor < landing + 0.05) return;
      }
      spoken = true;
      playBubbleBotLines(ui, 'upstairs', lines, { mouth: bot.voice });
      return;
    }
    approaching = null;
  };
}
