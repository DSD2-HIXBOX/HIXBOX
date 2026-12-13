import { playBubbleBotLines } from './BubbleBotSpeech.js';

const warning = [
  '위험해! 물이 계속 차오르고 있어!',
  '여기에 더 오래 있으면 위험할 수 있으니, 서둘러 계단을 이용해 위층으로 올라가자!',
];
const firstWarningDelay = 8;
const repeatInterval = 15;

// Horizontal footprint of the three school wings in FloodWater.
function insideSchool(x, z) {
  if (z < -43.3 || z > 48.4 || x > 41.9) return false;
  return x >= (z < -20.1 ? 16 : z < 18.2 ? 30.9 : 26.2);
}

export function createFloodStayWarning({ levels, wells }, collider, { ui, bot }) {
  let elapsed = 0, warned = false, stop = null;
  return function update(dt, { x, y, z }, waterHeight) {
    const stair = y < levels[1] + 0.32 && wells.some(({ min, max }) =>
      x >= min[0] && x <= max[0] && z >= min[2] && z <= max[2] && y >= min[1]);
    // On the top tread the smoothed movement ramp can already report landing
    // height. Use the actual supporting surface to stop on the landing itself.
    const surface = stair && Math.abs(y - levels[1]) < 0.32
      ? collider.floorAt(x, z, y) : y;
    // A ray can fall in the seam between the last tread and the landing.
    if (surface === null && !warned && elapsed === 0) return;
    if (surface !== null && surface >= levels[1] - 0.04) {
      elapsed = 0;
      if (warned) ui.warning(null);
      warned = false;
      stop?.();
      stop = null;
      return;
    }
    if (!warned) {
      const floodedFloor = Math.abs(y - levels[0]) <= 0.32 && y <= waterHeight && insideSchool(x, z);
      if (!stair && !floodedFloor) { elapsed = 0; return; }
    }
    elapsed += dt;
    const delay = warned ? repeatInterval : firstWarningDelay;
    if (elapsed < delay) return;
    elapsed = (elapsed - delay) % repeatInterval;
    if (stop) return;
    if (!warned) ui.warning(warning[0]);
    warned = true;
    const cancel = playBubbleBotLines(ui, 'stay-downstairs', warning, {
      mouth: bot.voice,
      onEnd: () => { if (stop === cancel) stop = null; },
    });
    stop = cancel;
  };
}
