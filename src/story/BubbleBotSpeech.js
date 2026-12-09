import { playKoreanSpeech } from './FloodAnnouncement.js';

// BubbleBot's voice: a brighter, slightly quicker free browser TTS voice than the school broadcast.
export const bubbleBotVoice = Object.freeze({ rate: 1.02, pitch: 1.3, gain: 1 });

// Speaks lines in turn as BubbleBot, each shown in the common UI subtitle (which shows two lines).
// The common UI owns pause, volume and cleanup, and a new ui.speak() stops whatever is playing.
// mouth ({ start, word, stop, pause, resume }) is driven by this voice only.
// onEnd({ interrupted }) runs once: after the last line's voice, or when another speech cut it off.
export function playBubbleBotLines(ui, lines, { mouth, onEnd } = {}) {
  let done = false;
  const finish = interrupted => { if (!done) { done = true; onEnd?.({ interrupted }); } };
  const say = index => {
    const text = lines[index];
    const play = ({ volume }) => {
      let stopped = false;
      const audio = playKoreanSpeech(text, {
        volume, ...bubbleBotVoice, onStart: mouth?.start, onWord: mouth?.word, onStop: mouth?.stop,
      });
      audio.finished.then(() => {
        if (stopped) finish(true);
        else if (index + 1 < lines.length) say(index + 1);
        else finish(false);
      });
      return {
        ...audio,
        pause() { audio.pause(); mouth?.pause(); },
        resume() { audio.resume(); mouth?.resume(); },
        stop() { stopped = true; audio.stop(); },
      };
    };
    ui.speak({ text, timeoutMs: 60000 }, { ...ui.agent, play });
  };
  say(0);
}
