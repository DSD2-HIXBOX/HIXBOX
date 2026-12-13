import { fakeAudio } from './fake-bubblebot-audio.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { bubbleBotIntro, bubbleBotIntroLines, playBubbleBotIntro } from '../src/story/BubbleBotIntro.js';

test('introduction lines together are exactly the requested script', () => {
  assert.equal(bubbleBotIntroLines.join(' '), bubbleBotIntro);
});

test('one intro recording drives the captions, mouth and completion', async t => {
  const clips = fakeAudio(t);
  const events = [], captions = [];
  const mouth = Object.fromEntries(['start', 'stop', 'pause', 'resume'].map(k => [k, () => events.push(k)]));
  let media;
  const ui = { speak({ text }, identity) {
    captions.push(text);
    media = identity.play({ volume: 0.8, setCaption: line => captions.push(line) });
  } };
  playBubbleBotIntro(ui, () => events.push('end'), { mouth });
  const [audio] = clips;
  assert.match(audio.src, /intro\.mp3$/);
  assert.equal(audio.volume, 0.8);
  media.setVolume(0.5);
  assert.equal(audio.volume, 0.5);
  audio.advance(3);
  assert.deepEqual(captions, [bubbleBotIntroLines[0]]);
  media.pause();
  assert.ok(audio.paused);
  media.resume();
  audio.advance(4);
  audio.advance(10);
  assert.deepEqual(captions, bubbleBotIntroLines);
  assert.equal(clips.length, 1);
  assert.deepEqual(events, ['start', 'pause', 'resume']);
  audio.onended();
  media.stop();
  await media.finished;
  assert.deepEqual(events, ['start', 'pause', 'resume', 'stop', 'end']);
});
