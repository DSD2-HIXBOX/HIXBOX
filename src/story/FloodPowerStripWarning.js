import { playBubbleBotLines } from './BubbleBotSpeech.js';

export const powerStripWarning = '맞아! 젖은 멀티탭은 절대 만지면 안 돼! 지금은 정전 상태지만, 전기가 다시 들어오면 감전될 수 있어. 멀티탭에서 떨어져 안전한 곳으로 이동하자!';

// Captioned in turns because the common subtitle shows two lines.
export const powerStripWarningLines = Object.freeze([
  '맞아! 젖은 멀티탭은 절대 만지면 안 돼!',
  '지금은 정전 상태지만, 전기가 다시 들어오면 감전될 수 있어.',
  '멀티탭에서 떨어져 안전한 곳으로 이동하자!',
]);

// The wet power strip is never operated. Touching it makes BubbleBot turn to the player at once
// and warn them; speech already playing is cut off, and presses while the warning plays are ignored.
export function installPowerStripWarning(strip, { ui, bot, camera, onInspect, onWarningEnd }) {
  let playing = false;
  let hasWarned = false;
  function warn() {
    onInspect?.();
    if (playing) return;
    playing = true;
    hasWarned = true;
    bot.lookAtViewer(camera);
    playBubbleBotLines(ui, 'power-strip', powerStripWarningLines, { mouth: bot.voice, onEnd: () => { playing = false; onWarningEnd?.(); } });
  }
  strip.userData.interaction = '젖은 멀티탭';
  strip.userData.interactionLabel = () => 'E · 멀티탭 빼기';
  strip.userData.onInteract = warn;
  return {
    get playing() { return playing; },
    get hasWarned() { return hasWarned; },
    warn,
  };
}
