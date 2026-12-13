import { playBubbleBotLines } from './BubbleBotSpeech.js';

export const bubbleBotIntro = '안녕! 나는 너의 홍수 안전 도우미, 버블봇이야! 갑자기 정전이 돼서 많이 놀랐지? 걱정 마! 내가 안전하게 대피할 수 있도록 도와줄게. 우선, 빗물이 들어오고 있는 창문부터 닫아보자!';

// The common subtitle shows two lines, so the introduction is spoken and captioned in turns.
export const bubbleBotIntroLines = Object.freeze([
  '안녕! 나는 너의 홍수 안전 도우미, 버블봇이야!',
  '갑자기 정전이 돼서 많이 놀랐지? 걱정 마! 내가 안전하게 대피할 수 있도록 도와줄게.',
  '우선, 빗물이 들어오고 있는 창문부터 닫아보자!',
]);

// BubbleBot's self-introduction. onEnd runs once the last line's voice has finished.
export function playBubbleBotIntro(ui, onEnd, { lines = bubbleBotIntroLines, mouth } = {}) {
  playBubbleBotLines(ui, 'intro', lines, { mouth, onEnd: () => onEnd?.() });
}
