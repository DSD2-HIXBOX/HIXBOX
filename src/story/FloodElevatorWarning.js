import { playBubbleBotLines } from './BubbleBotSpeech.js';

const warningLines = [
  '잠깐! 홍수가 났을 때는 엘리베이터를 타면 안 돼!',
  '물이 들어오거나 전기가 끊기면 안에 갇힐 수 있어.',
];

export function installFloodElevatorWarning(elevator, { ui, bot, camera }) {
  elevator.setEnabled(false);
  let playing = false;
  function warn() {
    if (playing) return;
    playing = true;
    bot.lookAtViewer(camera);
    playBubbleBotLines(ui, 'elevator', warningLines, {
      mouth: bot.voice,
      onEnd: () => { playing = false; },
    });
  }
  for (const button of elevator.targets) button.userData.onInteract = warn;
}
