// 목소리 제공자: 음성 합성 API를 우리 서버를 거쳐 부르는 방식 — 나중에 '삐오 전용 목소리'를 붙일 자리.
// 브라우저는 글을 서버로 보내고(POST endpoint, { text, voice }), 서버가 돌려준 소리(mp3·wav 등)를 재생함.
// 음성 서비스의 API 키는 서버 환경변수에만 둠. 서버 쪽 연결은 server/server.mjs의 synthesizeSpeech()에 구현해야 함.

export function ttsHttp({ endpoint = "/api/pio/tts", voice = "", headers = {}, timeoutMs = 20000 } = {}) {
  const settings = { voice };
  let audio = null, finishCurrent = null;

  return {
    name: "http-tts",
    isAvailable: () => typeof window !== "undefined" && typeof window.Audio === "function",
    configure(next = {}) { Object.assign(settings, next); },
    get settings() { return { ...settings }; },

    async speak(text, { onStart, signal } = {}) {
      const timer = new AbortController();
      const timeout = setTimeout(() => timer.abort(), timeoutMs);
      if (signal) signal.addEventListener("abort", () => timer.abort(), { once: true });
      let res;
      try {
        res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify({ text, voice: settings.voice }),
          signal: timer.signal
        });
      } finally {
        clearTimeout(timeout);
      }
      if (!res.ok) throw new Error(`목소리 서버 오류(${res.status})`);
      const url = URL.createObjectURL(await res.blob());
      if (signal && signal.aborted) { URL.revokeObjectURL(url); return; }

      await new Promise((resolve, reject) => {
        audio = new Audio(url);
        const cleanup = () => { URL.revokeObjectURL(url); audio = null; finishCurrent = null; };
        finishCurrent = () => { cleanup(); resolve(); };
        audio.onplaying = () => { if (onStart) onStart(); };
        audio.onended = () => { cleanup(); resolve(); };
        audio.onerror = () => { cleanup(); reject(new Error("소리 재생 실패")); };
        audio.play().catch((e) => { cleanup(); reject(e); });   // 자동 재생이 막힌 경우 포함
      });
    },
    stop() {
      if (audio) { audio.pause(); audio.src = ""; }
      if (finishCurrent) finishCurrent();
    }
  };
}
