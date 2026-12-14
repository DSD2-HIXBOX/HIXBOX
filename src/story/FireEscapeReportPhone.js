

export function reportKeywords(transcript) {
  const text = transcript.normalize('NFKC');
  return {
    school: text.replace(/\s+/g, '').includes('공주초등학교'),
    fire: /(?:^|[\s\p{P}]|학교(?:에서|에|인데)?|에서)불(?=$|[\s\p{P}이가은을도만로부터]|났|나요)/u.test(text),
  };
}

export function createReportPhone(root, {onReport, onClose, onReceipt}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'hix-panel fire-report-phone';
  dialog.setAttribute('aria-label', '119 모의 신고 휴대폰');
  dialog.innerHTML = [
    '<div class="fire-phone-screen">',
    '<strong>119 모의 신고</strong>',
    '<div data-dial-panel>',
    '<div class="fire-phone-number">',
    '<output aria-label="입력한 번호">번호 입력</output>',
    '<button type="button" data-key="⌫" aria-label="한 자리 지우기">⌫</button>',
    '</div>',
    '<div class="fire-phone-keys"></div>',

    '<button type="button" data-call aria-label="통화하기" title="통화하기"><span aria-hidden="true">📞︎</span></button>',
    '</div>',
    '<div data-call-panel hidden>',
    '<strong>119 모의 통화 중</strong>',
    '<p>주소지 : 공주초등학교</p>',
    '<div class="fire-phone-mic">',
    '<p data-mic-status role="status">마이크 확인 중…</p>',
    '<meter min="0" max="1" value="0" aria-label="마이크 입력 크기"></meter>',
    '</div>',
    '<p class="fire-phone-transcript" data-transcript hidden></p>',
    '<button type="button" data-retry hidden>음성 인식 다시 시작</button>',
    '</div>',
    '<p data-report-status role="status"></p>',
    '<button type="button" data-close>휴대폰 넣기</button>',
    '</div>',
  ].join('');
  root.append(dialog);
  const digits = dialog.querySelector('output');
  const keys = dialog.querySelector('.fire-phone-keys');
  const status = dialog.querySelector('[data-report-status]');

  const dialPanel = dialog.querySelector('[data-dial-panel]');
  const callPanel = dialog.querySelector('[data-call-panel]');
  const retry = dialog.querySelector('[data-retry]');
  const localOptions = {langs: ['ko-KR'], processLocally: true};
  let spokenTail = '';
  const micStatus = dialog.querySelector('[data-mic-status]');
  const meter = dialog.querySelector('meter');
  const transcript = dialog.querySelector('[data-transcript]');
  let recognition;
  let restartTimer;
  let microphone;
  let heard = {school: false, fire: false};
  let number = '';

  let received = false;
  let phoneAudio;
  let receiptBuffer;
  let receiptSource;

  function tone(key) {
    phoneAudio ??= new AudioContext();
    phoneAudio.resume().catch(() => {});
    receiptBuffer ??= fetch(new URL('./audio/fire-pai-receipt.wav', document.baseURI))
      .then(response => response.arrayBuffer())
      .then(bytes => phoneAudio.decodeAudioData(bytes))
      .catch(() => null);
    const digit = '123456789*0#'.indexOf(key);
    const frequencies = digit < 0 ? [425, 620] :
      [[697, 770, 852, 941][Math.floor(digit / 3)], [1209, 1336, 1477][digit % 3]];
    const now = phoneAudio.currentTime;
    const gain = phoneAudio.createGain();
    gain.gain.setValueAtTime(.001, now);
    gain.gain.exponentialRampToValueAtTime(.065, now + .009);
    gain.gain.exponentialRampToValueAtTime(.001, now + .105);
    gain.connect(phoneAudio.destination);
    for (const frequency of frequencies) {
      const oscillator = phoneAudio.createOscillator();
      oscillator.frequency.value = frequency;
      oscillator.connect(gain);
      oscillator.start(now);
      oscillator.stop(now + .11);
      oscillator.onended = () => oscillator.disconnect();
    }
  }

  async function announceReceipt() {
    dialog.classList.add('is-screen-off');
    const buffer = await receiptBuffer;
    if (!received || !dialog.open) return;
    if (buffer && phoneAudio.state === 'running') {
      await new Promise(resolve => {
        receiptSource = phoneAudio.createBufferSource();
        receiptSource.buffer = buffer;
        receiptSource.connect(phoneAudio.destination);
        receiptSource.onended = resolve;
        receiptSource.start();
      });
    }
    if (!received || !dialog.open) return;
    receiptSource = undefined;
    dialog.close();
    onReceipt();
  }

  const letters = {'2': 'ABC', '3': 'DEF', '4': 'GHI', '5': 'JKL', '6': 'MNO',
    '7': 'PQRS', '8': 'TUV', '9': 'WXYZ', '0': '+'};
  for (const key of '123456789*0#') {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = key;
    button.dataset.key = key;
    if (letters[key]) {
      const label = document.createElement('small');
      label.setAttribute('aria-hidden', 'true');
      label.textContent = letters[key];
      button.append(label);
    }
    keys.append(button);
  }

  function enter(key) {
    if (!callPanel.hidden) return;
    tone(key);
    if (key === '지우기') number = '';
    else if (key === '⌫') number = number.slice(0, -1);
    else if (number.length < 6) number += key;
    digits.textContent = number || '번호 입력';
    status.textContent = '';
  }


  function stopMeter() {
    const input = microphone;
    microphone = undefined;
    if (input) {
      cancelAnimationFrame(input.frame);
      input.source?.disconnect();
      input.analyser?.disconnect();
      input.silentOutput?.disconnect();
      for (const track of input.stream?.getTracks() ?? []) track.stop();
    }
    meter.value = 0;
  }

  async function startMeter() {
    stopMeter();
    micStatus.textContent = '마이크 연결 중…';
    const input = {lastSignal: performance.now()};
    microphone = input;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      if (microphone !== input) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      input.stream = stream;
      const track = stream.getAudioTracks()[0];
      const analyser = input.analyser = phoneAudio.createAnalyser();
      input.silentOutput = phoneAudio.createGain();
      input.silentOutput.gain.value = 0;
      analyser.connect(input.silentOutput).connect(phoneAudio.destination);
      input.source = phoneAudio.createMediaStreamSource(stream);
      input.source.connect(analyser);
      analyser.fftSize = 1024;
      const samples = new Float32Array(analyser.fftSize);
      micStatus.textContent = track.muted ? '마이크 입력 대기 중' : '마이크 연결됨 · 말하면 막대가 움직여요';
      track.onmute = () => {
        if (microphone === input) micStatus.textContent = '마이크 입력 대기 중';
      };
      track.onunmute = () => {
        if (microphone === input) micStatus.textContent = '마이크 연결됨 · 말하면 막대가 움직여요';
      };
      track.onended = () => {
        if (microphone !== input) return;
        stopMeter();
        micStatus.textContent = '마이크 연결이 끊겼어요.';
        retry.hidden = false;
      };
      const sample = now => {
        analyser.getFloatTimeDomainData(samples);
        let squares = 0;
        for (const value of samples) squares += value * value;
        const rms = Math.sqrt(squares / samples.length);
        const level = Math.max(0, Math.min(1, (20 * Math.log10(rms) + 54) / 39));
        meter.value += (level - meter.value) * (level > meter.value ? .45 : .16);
        if (level > .06) input.lastSignal = now;
        const noSignal = now - input.lastSignal > 4000 || track.muted;
        const message = noSignal
          ? '마이크에 소리가 들어오지 않아요. 입력을 확인한 뒤 다시 말해 주세요.'
          : '마이크 연결됨 · 말하면 막대가 움직여요';
        if (micStatus.textContent !== message) micStatus.textContent = message;
        if (noSignal) retry.hidden = false;
        input.frame = requestAnimationFrame(sample);
      };
      sample(performance.now());
      return track;
    } catch (error) {
      if (microphone !== input) return;
      stopMeter();
      micStatus.textContent = error.name === 'NotAllowedError'
        ? '마이크 권한이 꺼져 있어요.'
        : '사용할 수 있는 마이크를 찾지 못했어요.';
      retry.hidden = false;
    }
  }

  function stopRecognition() {
    clearTimeout(restartTimer);
    const active = recognition;
    recognition = undefined;
    active?.abort();
  }

  function showMissing() {
    if (!heard.school && !heard.fire) status.textContent = '학교 이름과 어떤 일이 났는지 말해 주세요.';
    else if (!heard.school) status.textContent = '어느 학교인지 말해 주세요.';
    else if (!heard.fire) status.textContent = '학교에서 어떤 일이 났는지 말해 주세요.';
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let localReady = false;
  if (typeof SpeechRecognition?.available === 'function') {
    SpeechRecognition.available(localOptions).then(value => {
      localReady = value === 'available';
    }).catch(() => {});
  }

  function listen(useLocal = localReady) {
    stopRecognition();
    stopMeter();
    retry.hidden = true;
    phoneAudio.resume().catch(() => {});
    if (!SpeechRecognition) {
      status.textContent = '이 브라우저는 음성 인식을 지원하지 않아요. Chrome이나 Edge에서 열어 주세요.';
      return;
    }
    status.textContent = '마이크를 허용하면 음성 인식이 시작돼요.';
    micStatus.textContent = '마이크 연결 중…';
    const session = new SpeechRecognition();
    recognition = session;
    session.lang = 'ko-KR';
    session.continuous = false;
    session.interimResults = true;
    if ('processLocally' in session) session.processLocally = useLocal;
    let started = false;
    const failed = message => {
      if (recognition !== session) return;
      stopRecognition();
      stopMeter();
      micStatus.textContent = '마이크 입력 중지';
      status.textContent = message;
      retry.hidden = false;
    };
    function start() {
      started = false;
      try { session.start(); }
      catch { failed('음성 인식을 시작할 수 없어요. 다시 시도해 주세요.'); }
    }
    session.onstart = () => {
      if (recognition !== session) return;
      started = true;
    };
    session.onaudiostart = () => {
      if (recognition !== session) return;
      if (!microphone) void startMeter();
      showMissing();
    };
    session.onresult = event => {
      if (recognition !== session) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const spoken = result[0].transcript.trim();
        if (!spoken) continue;
        transcript.textContent = '인식한 말: ' + spoken;
        transcript.hidden = false;
        if (!result.isFinal) continue;
        const keywords = reportKeywords(spokenTail + " " + spoken);
        spokenTail = spoken.slice(-60);
        heard.school ||= keywords.school;
        heard.fire ||= keywords.fire;
      }
      if (heard.school && heard.fire) {
        stopRecognition();
        stopMeter();
        received = onReport(number, heard);
        status.textContent = received ? '119 모의 신고가 접수됐어요.' : '신고를 접수할 수 없어요.';
        if (received) void announceReceipt();
        return;
      }
      showMissing();
    };
    session.onerror = ({error}) => {
      if (error === 'no-speech') return;
      if (useLocal && (error === 'service-not-allowed' || error === 'language-not-supported')) {
        listen(false);
        return;
      }
      failed(error === 'not-allowed'
        ? '브라우저에서 마이크 권한을 허용한 뒤 다시 시작해 주세요.'
        : '음성 인식 서비스에 연결할 수 없어요. 다시 시작해 주세요.');
    };
    session.onend = () => {
      if (recognition !== session || !dialog.open || received) return;
      if (!started) {
        failed('음성 인식을 시작할 수 없어요. 마이크 권한과 인터넷 연결을 확인해 주세요.');
        return;
      }
      restartTimer = setTimeout(start, 300);
    };
    start();
  }

  function dial() {
    tone('통화');
    if (number !== '119') {
      status.textContent = '번호를 확인하고 119를 입력해 주세요.';
      return;
    }
    dialPanel.hidden = true;
    callPanel.hidden = false;
    listen();
  }

  function close() {
    if (received) return;
    stopRecognition();
    stopMeter();
    dialog.close();
    onClose();
  }

  dialog.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-call')) dial();

    else if (button.hasAttribute('data-retry')) listen();
    else if (button.hasAttribute('data-close')) close();
    else enter(button.dataset.key);
  });
  dialog.addEventListener('keydown', event => {
    if (/^[0-9*#]$/.test(event.key)) {
      event.preventDefault();
      enter(event.key);
    } else if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      enter(event.key === 'Delete' ? '지우기' : '⌫');
    }
  });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });
  return {
    get open() { return dialog.open; },
    show() {
      number = '';
      received = false;
      dialog.classList.remove('is-screen-off');
      digits.textContent = '번호 입력';
      status.textContent = '';

      heard = {school: false, fire: false};
      spokenTail = '';
      transcript.hidden = true;
      transcript.textContent = '';
      dialPanel.hidden = false;
      callPanel.hidden = true;
      retry.hidden = true;
      dialog.showModal();
    },
    reset() {
      received = false;
      receiptSource?.stop();
      receiptSource = undefined;
      stopRecognition();
      stopMeter();
      if (dialog.open) dialog.close();
    },
  };
}
