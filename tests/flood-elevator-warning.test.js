import { fakeAudio } from './fake-bubblebot-audio.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { installFloodElevatorWarning } from '../src/story/FloodElevatorWarning.js';
import { playBubbleBotLines } from '../src/story/BubbleBotSpeech.js';

test('elevator buttons interrupt other speech and share one captioned warning without operating the lift', async t => {
  const captions = [], mouth = [], looks = [];
  const voice = { start: () => mouth.push('start'), stop: () => mouth.push('stop') };
  const bot = { voice, lookAtViewer: camera => looks.push(camera) };
  let media;
  const ui = {
    agent: { name: '버블봇' },
    speak({ text }, identity) {
      media?.stop();
      captions.push(text);
      media = identity.play({ volume: 1, setCaption: text => captions.push(text) });
    },
  };
  const spoken = fakeAudio(t);
  const targets = Array.from({ length: 9 }, () => ({
    userData: { onInteract: () => assert.fail('Elevator operated') },
  }));
  let enabled = true, interrupted;
  installFloodElevatorWarning({ targets, setEnabled(value) { enabled = value; } }, { ui, bot, camera: 'viewer' });
  playBubbleBotLines(ui, 'upstairs', ['기존 안내', '다음 안내'], { onEnd: event => { interrupted = event.interrupted; } });
  for (const button of targets) button.userData.onInteract();
  await Promise.resolve();
  assert.equal(enabled, false);
  assert.equal(interrupted, true);
  assert.deepEqual(looks, ['viewer']);
  assert.equal(spoken.length, 2);
  assert.ok(spoken[0].paused);
  assert.match(spoken[1].src, /elevator[.]mp3$/);
  spoken[1].advance(4);
  targets[0].userData.onInteract();
  assert.equal(spoken.length, 2);
  spoken[1].onended();
  await Promise.resolve();
  assert.equal(captions.slice(1).join(' '), '잠깐! 홍수가 났을 때는 엘리베이터를 타면 안 돼! 물이 들어오거나 전기가 끊기면 안에 갇힐 수 있어.');
  targets[0].userData.onInteract();
  assert.equal(spoken.length, 3);
  spoken[2].onended();
  assert.deepEqual(mouth, ['start', 'stop', 'start', 'stop']);
});
