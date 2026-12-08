// 목소리 제공자: 브라우저에 내장된 읽어주기(Web Speech API, speechSynthesis).
// 키도 서버도 필요 없지만 목소리는 기기·브라우저에 설치된 것 중에서만 고를 수 있음(삐오 전용 목소리 아님).
// claude.ai 밖에서 쓰는 기본 목소리.

export function ttsBrowser({ lang = "ko-KR", rate = 1.05, pitch = 1.15, volume = 1, voiceName = "" } = {}) {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
  const settings = { lang, rate, pitch, volume, voiceName };
  let pauseGuard=null,resumeGuard=null;
  let active = null;         // 지금 읽는 문장을 끝내는 함수

  function pickVoice() {
    const voices = synth ? synth.getVoices() : [];
    if (settings.voiceName) {
      const named = voices.find((v) => v.name === settings.voiceName);
      if (named) return named;
    }
    const prefix = settings.lang.slice(0, 2).toLowerCase();
    return voices.find((v) => v.lang === settings.lang)
      || voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(prefix))
      || null;
  }

  return {
    name: "browser-speech-synthesis",
    isAvailable: () => !!synth && typeof window.SpeechSynthesisUtterance === "function",

    /** 고를 수 있는 목소리 이름들(기기마다 다름). 처음에는 빈 목록일 수 있어 잠깐 뒤 다시 불러야 함 */
    listVoices() {
      return (synth ? synth.getVoices() : []).map((v) => ({ name: v.name, lang: v.lang, local: v.localService }));
    },
    /** 목소리 설정 바꾸기: { voiceName, rate, pitch, volume, lang } */
    configure(next = {}) { Object.assign(settings, next); },
    get settings() { return { ...settings }; },

    speak(text, { onStart } = {}) {
      return new Promise((resolve, reject) => {
        if (!synth) { reject(new Error("speechSynthesis 없음")); return; }
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text);
        const voice = pickVoice();
        if (voice) u.voice = voice;
        u.lang = (voice && voice.lang) || settings.lang;
        u.rate = settings.rate; u.pitch = settings.pitch; u.volume = settings.volume;

        let done = false, guard = 0;
        const finish = (err) => {
          if (done) return;
          done = true;
          clearTimeout(guard);pauseGuard=resumeGuard=null;
          active = null;
          if (err) reject(err); else resolve();
        };
        u.onstart = () => { if (onStart) onStart(); };
        u.onend = () => finish();
        u.onerror = (e) => {
          // 우리가 멈춘 경우(canceled·interrupted)는 오류가 아님
          if (e.error === "canceled" || e.error === "interrupted") finish(); else finish(new Error(e.error || "tts error"));
        };
        active = () => finish();
        // 일부 브라우저는 끝났다는 신호를 주지 않을 때가 있어, 넉넉한 시간 뒤에는 끝난 것으로 봄
        let remaining=4000+text.length*350,startedAt=Date.now(),paused=false;
        const arm=()=>{startedAt=Date.now();guard=setTimeout(()=>finish(),remaining);};
        pauseGuard=()=>{if(paused)return;paused=true;clearTimeout(guard);remaining=Math.max(0,remaining-(Date.now()-startedAt));};
        resumeGuard=()=>{if(!paused)return;paused=false;arm();};arm();
        synth.speak(u);
      });
    },
    pause(){pauseGuard?.();synth?.pause();},
    resume(){resumeGuard?.();synth?.resume();},
    stop() {
      if (synth) synth.cancel();
      if (active) active();
    }
  };
}
