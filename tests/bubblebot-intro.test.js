import test from 'node:test';
import assert from 'node:assert/strict';
import { bubbleBotIntro, bubbleBotIntroLines, playBubbleBotIntro } from '../src/story/BubbleBotIntro.js';

test('introduction lines together are exactly the requested script', () => {
  assert.equal(bubbleBotIntroLines.join(' '), bubbleBotIntro);
});

test('each line is voiced and captioned in turn; onEnd runs after the last voice ends', async () => {
  const spoken = [];
  const pending = [];
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.speechSynthesis = {
    getVoices: () => [],
    speak(u) { spoken.push(u); pending.push(u); u.onstart?.(); },
    pause() {}, resume() {}, cancel() {},
  };
  const shown = [];
  let ended = 0;
  const ui = {
    agent: { name: '버블봇' },
    speak({ text }, identity) { shown.push([identity.name, text]); identity.play({ volume: 1 }); },
  };
  const tick = () => new Promise(r => setTimeout(r, 0));
  try {
    playBubbleBotIntro(ui, () => { ended++; });
    for (let i = 0; i < bubbleBotIntroLines.length; i++) {
      assert.equal(shown.length, i + 1);
      assert.equal(ended, 0);
      pending.shift().onend();
      await tick();
    }
    assert.deepEqual(shown, bubbleBotIntroLines.map(text => ['버블봇', text]));
    assert.deepEqual(spoken.map(u => [u.text, u.lang, u.pitch]), bubbleBotIntroLines.map(text => [text, 'ko-KR', 1.3]));
    assert.equal(ended, 1);
  } finally {
    delete globalThis.speechSynthesis;
    delete globalThis.SpeechSynthesisUtterance;
  }
});

test('mouth hooks follow only the BubbleBot voice: start, words, stop per line, pause/resume', async () => {
  const pending = [];
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.speechSynthesis = {
    getVoices: () => [], speak(u) { pending.push(u); }, pause() {}, resume() {}, cancel() {},
  };
  const events = [];
  const mouth = Object.fromEntries(['start', 'word', 'stop', 'pause', 'resume'].map(k => [k, () => events.push(k)]));
  let media;
  const ui = { agent: { name: '버블봇' }, speak(_, identity) { media = identity.play({ volume: 1 }); } };
  const tick = () => new Promise(r => setTimeout(r, 0));
  try {
    playBubbleBotIntro(ui, () => events.push('end'), { mouth });
    let u = pending.shift();
    u.onstart(); u.onboundary({ name: 'word' }); u.onboundary({ name: 'sentence' });
    media.pause(); media.resume();
    u.onend(); await tick();
    assert.deepEqual(events, ['start', 'word', 'pause', 'resume', 'stop']);
    events.length = 0;
    u = pending.shift(); u.onstart(); u.onerror(); await tick(); // interrupted line
    u = pending.shift(); u.onstart(); u.onend(); await tick();
    assert.deepEqual(events, ['start', 'stop', 'start', 'stop', 'end']);
  } finally {
    delete globalThis.speechSynthesis;
    delete globalThis.SpeechSynthesisUtterance;
  }
});
