import { playBubbleBotLines } from './BubbleBotSpeech.js';

const warning = [
  '잠깐! 1층은 이미 물에 잠겨 있어서 위험해!',
  '홍수가 났을 때는 아래층으로 내려가지 말고, 계단을 이용해 더 높은 층으로 대피해야 해!',
];

export function createFloodStairWarning(navigation, collider, { ui, bot }) {
  const landing = navigation.levels[1];
  const flights = navigation.ramps.filter(r => r.storey === 0 && Math.abs(r.high - landing) < 0.02);
  let approach = null;
  let playing = false;

  return function update(previous, foot) {
    if (previous.x === foot.x && previous.z === foot.z) return;
    for (const flight of flights) {
      const alongX = flight.axis === 'x';
      const cross = alongX ? foot.z : foot.x;
      const lateral = alongX ? 2 : 0;
      const axis = alongX ? 0 : 2;
      const top = flight.risingPositive ? flight.max[axis] : flight.min[axis];
      const down = (foot[flight.axis] - top) * (flight.risingPositive ? -1 : 1);
      if (cross < flight.min[lateral] || cross > flight.max[lateral] ||
          down < -1 || down > 1.2 || Math.abs(foot.y - landing) > 0.38) continue;

      // Movement follows a smooth ramp. Use the mesh underfoot to distinguish the
      // flat landing, the small seam at its edge, and the first physical tread.
      const floor = collider.floorAt(foot.x, foot.z, landing);
      if (floor === null) return;
      if (Math.abs(floor - landing) < 0.035) {
        approach = flight;
        return;
      }
      const fromLanding = approach === flight;
      approach = null;
      if (fromLanding && floor < landing - 0.06 && floor > flight.max[1] + 0.035 && !playing) {
        playing = true;
        playBubbleBotLines(ui, 'downstairs', warning, { mouth: bot.voice, onEnd: () => { playing = false; } });
      }
      return;
    }
    approach = null;
  };
}
