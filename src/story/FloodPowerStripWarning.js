import { playBubbleBotLines } from './BubbleBotSpeech.js';

export const powerStripWarning = '잠깐! 젖은 멀티탭은 절대 만지면 안 돼! 지금은 정전 상태지만, 전기가 다시 들어오면 감전될 수 있어. 멀티탭에서 떨어져 안전한 곳으로 이동하자!';

// Captioned in turns because the common subtitle shows two lines.
export const powerStripWarningLines = Object.freeze([
  '잠깐! 젖은 멀티탭은 절대 만지면 안 돼!',
  '지금은 정전 상태지만, 전기가 다시 들어오면 감전될 수 있어.',
  '멀티탭에서 떨어져 안전한 곳으로 이동하자!',
]);

// The wet power strip is never operated. Touching it makes BubbleBot turn to the player at once
// and warn them; speech already playing is cut off, and presses while the warning plays are ignored.
export function installPowerStripWarning(strip, { ui, bot, camera }) {
  let playing = false;
  function warn() {
    if (playing) return;
    playing = true;
    bot.lookAtViewer(camera);
    playBubbleBotLines(ui, powerStripWarningLines, { mouth: bot.voice, onEnd: () => { playing = false; } });
  }
  strip.userData.interaction = '젖은 멀티탭';
  strip.userData.interactionLabel = () => 'E · 젖은 멀티탭 만지기';
  strip.userData.onInteract = warn;
  return { get playing() { return playing; }, warn };
}
