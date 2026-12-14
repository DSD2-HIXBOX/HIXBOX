const PAI_VOICE_GAIN = 1.2;

export class FireEscapeAudio {

  async preload(guidanceFiles) {
    const files = ['fire-escape-announcement.mp3', ...guidanceFiles];
    const entries = await Promise.all(files.map(async file => {
      const response = await fetch(new URL('./audio/' + file, document.baseURI));
      if (!response.ok) throw new Error('음성 파일을 불러오지 못했습니다. ' + file);
      return [file, await response.arrayBuffer()];
    }));
    this.bytes = new Map(entries);
    this.decoded = new Map();
  }

  unlock() {
    this.suspendAfterChime = false;
    this.context ??= new AudioContext();
    if (this.context.state !== 'running') {
      this.context.resume().catch(error => console.error('오디오를 시작할 수 없습니다.', error));
    }
  }

  decode(file) {
    if (!this.decoded.has(file)) {
      this.decoded.set(file, this.context.decodeAudioData(this.bytes.get(file).slice(0)));
    }
    return this.decoded.get(file);
  }

  suspend() {
    if (this.completionChime) {
      this.suspendAfterChime = true;
      return;
    }
    this.context?.suspend().catch(() => {});
  }


  playFireEngineSiren(position) {
    const context = this.context;
    if (context?.state !== 'running') return;
    const now = context.currentTime;
    const siren = context.createOscillator();
    const gain = context.createGain();
    const panner = context.createPanner();
    panner.positionX.value = position.x;
    panner.positionY.value = position.y + 2;
    panner.positionZ.value = position.z;
    panner.refDistance = 32;
    siren.type = 'triangle';
    siren.connect(gain).connect(panner).connect(context.destination);
    for (let i = 0; i < 3; i++) {
      const start = now + i * .66;
      siren.frequency.setValueAtTime(620, start);
      siren.frequency.linearRampToValueAtTime(1080, start + .21);
      siren.frequency.linearRampToValueAtTime(690, start + .53);
      gain.gain.setValueAtTime(.001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(.001, .14 * (this.volume ?? 1)), start + .06);
      gain.gain.exponentialRampToValueAtTime(.001, start + .59);
    }
    this.siren = siren;
    siren.start(now);
    siren.stop(now + 2);
    siren.onended = () => {
      if (this.siren === siren) this.siren = null;
      siren.disconnect();
      gain.disconnect();
      panner.disconnect();
    };
  }

  playCompletion() {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    this.completionChime = true;
    const now = context.currentTime;
    const notes = [659.25, 880, 1046.5, 1318.51];
    notes.forEach((frequency, index) => {
      const tone = context.createOscillator();
      const gain = context.createGain();
      const start = now + index * .095;
      tone.type = 'sine';
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(.001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(.001, .11 * (this.volume ?? 1)), start + .014);
      gain.gain.exponentialRampToValueAtTime(.001, start + .33);
      tone.connect(gain).connect(context.destination);
      tone.start(start);
      tone.stop(start + .34);
      tone.onended = () => {
        tone.disconnect();
        gain.disconnect();
        if (index !== notes.length - 1) return;
        this.completionChime = false;
        if (this.suspendAfterChime) this.suspend();
      };
    });
  }

  setVolume(volume) {
    this.volume = volume;

    if (this.announcementGain) this.announcementGain.gain.value = volume;
    if (this.guidanceGain) this.guidanceGain.gain.value = volume * PAI_VOICE_GAIN;
  }

  updateListener(camera) {
    if (!this.context) return;
    const listener = this.context.listener;
    const matrix = camera.matrixWorld.elements;
    listener.positionX.value = matrix[12];
    listener.positionY.value = matrix[13];
    listener.positionZ.value = matrix[14];
    listener.forwardX.value = -matrix[8];
    listener.forwardY.value = -matrix[9];
    listener.forwardZ.value = -matrix[10];
    listener.upX.value = matrix[4];
    listener.upY.value = matrix[5];
    listener.upZ.value = matrix[6];
  }

  playAlarm(position) {
    this.stop();
    const context = this.context;
    if (!context) return;
    const alarm = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    const source = context.createPanner();
    source.panningModel = 'HRTF';
    source.refDistance = 4;
    source.positionX.value = position.x;
    source.positionY.value = position.y;
    source.positionZ.value = position.z;
    alarm.connect(gain).connect(source).connect(context.destination);
    gain.gain.setValueAtTime(0, now);
    for (let pulse = 0; pulse < 9; pulse++) {
      const start = now + pulse * .85;
      const level = pulse < 2 ? .14 : .035;
      alarm.frequency.setValueAtTime(520, start);
      alarm.frequency.linearRampToValueAtTime(740, start + .32);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(level, start + .11);
      gain.gain.linearRampToValueAtTime(0, start + .45);
    }
    alarm.start(now);
    alarm.stop(now + 7.7);
    this.alarm = alarm;
    alarm.onended = () => {
      if (this.alarm === alarm) this.alarm = null;
    };


    const request = {};
    this.announcementRequest = request;
    this.announcing = true;
    this.decode('fire-escape-announcement.mp3').then(buffer => {
      if (this.announcementRequest !== request) return;
      const voice = context.createBufferSource();
      voice.buffer = buffer;
      const voiceGain = context.createGain();
      voiceGain.gain.value = this.volume ?? 1;
      voice.connect(voiceGain).connect(context.destination);
      this.announcementGain = voiceGain;
      this.announcement = voice;
      voice.onended = () => {
        if (this.announcement !== voice) return;
        this.announcement = null;
        this.announcementGain = null;
        this.announcing = false;
      };
      voice.start(Math.max(context.currentTime, now + 1.4));
    }).catch(() => {

      if (this.announcementRequest === request) this.announcing = false;
    });
  }




  playGuidance(file, position) {
    const context = this.context;
    const source = context.createBufferSource();
    const analyser = context.createAnalyser();
    analyser.fftSize = 128;
    const samples = new Float32Array(analyser.fftSize);
    const panner = context.createPanner();
    panner.panningModel = 'HRTF';
    panner.refDistance = 2;
    const gain = context.createGain();
    gain.gain.value = (this.volume ?? 1) * PAI_VOICE_GAIN;
    this.guidanceGain = gain;
    source.connect(analyser).connect(panner).connect(gain).connect(context.destination);
    const update = ({x, y, z}) => {
      panner.positionX.value = x;
      panner.positionY.value = y;
      panner.positionZ.value = z;
    };
    update(position);

    let started = false;
    let stopped = false;
    let finish;
    const finished = new Promise(resolve => { finish = resolve; });
    const stop = () => {
      if (stopped) return;
      stopped = true;
      if (started) source.stop();
      source.disconnect();
      analyser.disconnect();
      panner.disconnect();
      gain.disconnect();
      if (this.guidanceGain === gain) this.guidanceGain = null;
      finish();
    };
    source.onended = () => {
      started = false;
      stop();
    };
    this.decode(file).then(buffer => {
      if (stopped) return;
      source.buffer = buffer;
      source.start();
      started = true;
    }).catch(error => {
      console.error('파이 음성을 재생할 수 없습니다.', file, error);
      stop();
    });
    return {
      finished,
      stop,
      update,
      level() {
        analyser.getFloatTimeDomainData(samples);
        let power = 0;
        for (const sample of samples) power += sample * sample;
        return Math.min(1, Math.sqrt(power / samples.length) * 5);
      },
    };
  }

  select() {
    const context = this.context;
    if (context?.state !== 'running') return;
    this.selection?.stop();
    const tone = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    tone.frequency.value = 480;
    gain.gain.setValueAtTime(.036, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + .11);
    tone.connect(gain).connect(context.destination);
    tone.start();
    tone.stop(now + .12);
    this.selection = tone;
    tone.onended = () => {
      if (this.selection === tone) this.selection = null;
    };
  }

  stop() {
    this.announcementRequest = null;
    this.siren?.stop();
    this.siren = null;
    this.alarm?.stop();
    this.selection?.stop();
    this.announcement?.stop();
    this.alarm = null;
    this.selection = null;
    this.announcement = null;
    this.announcementGain = null;
    this.announcing = false;
  }
}
