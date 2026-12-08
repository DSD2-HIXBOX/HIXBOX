// 목소리 제공자: Claude 게시 페이지(아티팩트) 안에서만 동작하는 내장 목소리 — 지금 테스트 페이지의 '기본 AI 목소리'.
// 목소리 이름은 buttery(기본) · airy · glassy · rounded. 소리는 claude.ai가 직접 재생하며 페이지는 소리 파일을 받지 못함.
// claude.ai 밖에서는 window.claude가 없어 쓸 수 없음 → tts-browser.js 또는 tts-http.js를 쓸 것.

export function ttsClaudeArtifact({ voice = "buttery", rate = 1.05, language = "ko" } = {}) {
  const settings = { voice, rate, language };
  let tts = null, knowsLanguage = false;
  const ready = ((window.claude && typeof window.claude.use === "function")
    ? window.claude.use("tts").catch(() => null) : Promise.resolve(null))
    .then(async (t) => {
      tts = t;
      if (t && t.languages) {
        const langs = await t.languages().catch(() => undefined);
        knowsLanguage = Array.isArray(langs) && langs.includes(settings.language);
      }
    });

  return {
    name: "claude-artifact-tts",
    ready,
    isAvailable: () => !!tts,
    configure(next = {}) { Object.assign(settings, next); },
    get settings() { return { ...settings }; },
    async listVoices() { return tts ? tts.voices().catch(() => []) : []; },

    async speak(text, { onStart } = {}) {
      await ready;
      if (!tts) throw new Error("Claude 내장 목소리를 쓸 수 없음");
      const opts = { voice: settings.voice, rate: settings.rate };
      if (knowsLanguage) opts.language = settings.language;
      const off = tts.onState(({ state }) => { if (state === "speaking" && onStart) onStart(); });
      try {
        await tts.speak(text, opts);
      } catch (e) {
        if (e && e.code === "stopped") return;       // 우리가 멈춘 경우
        throw e;
      } finally {
        off();
      }
    },
    stop() { if (tts) tts.stop().catch(() => {}); }
  };
}
