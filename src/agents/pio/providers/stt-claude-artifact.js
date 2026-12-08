// 음성 인식 제공자: Claude 게시 페이지(아티팩트) 안에서만 동작하는 받아쓰기 — 지금 테스트 페이지가 쓰는 그대로.
// 마이크는 claude.ai가 잡고, 페이지는 글만 받음. PC의 크롬 계열 브라우저에서만 됨.
// 제약: 시작(start)은 반드시 사용자의 클릭·키 입력 안에서 불러야 하므로 '계속 듣기'가 안 됨 → mode: "once"로 쓸 것.
// claude.ai 밖에서는 쓸 수 없음 → stt-browser.js를 쓸 것.

export function sttClaudeArtifact({ silenceMs = 1400 } = {}) {
  let dict = null;
  const ready = ((window.claude && typeof window.claude.use === "function")
    ? window.claude.use("dictation").catch(() => null) : Promise.resolve(null))
    .then((d) => { dict = d; });
  let offs = [], silenceTimer = 0, discard = false;

  const CODE = { not_granted: "mic-denied", unavailable: "mic-unavailable" };

  return {
    name: "claude-artifact-dictation",
    ready,
    isAvailable: () => !!dict,

    start({ onPartial, onFinal, onEnd, onError }) {
      if (!dict) { onError({ code: "mic-unavailable", message: "받아쓰기를 쓸 수 없음" }); onEnd(); return; }
      let heard = "";
      discard = false;
      offs = [
        dict.onPartial(({ text }) => { if (text) { clearTimeout(silenceTimer); onPartial((heard + " " + text).trim()); } }),
        dict.onFinal(({ text }) => {
          heard += text;
          clearTimeout(silenceTimer);                 // 말이 끝나고 잠깐 조용하면 듣기를 끝냄
          silenceTimer = setTimeout(() => { dict.stop().catch(() => {}); }, silenceMs);
        }),
        dict.onState(({ state, reason }) => {
          if (state !== "idle") return;
          clearTimeout(silenceTimer);
          offs.forEach((off) => off()); offs = [];
          if (CODE[reason]) onError({ code: CODE[reason], message: `받아쓰기 종료: ${reason}` });
          if (!discard && heard.trim()) onFinal(heard.trim());
          onEnd();
        })
      ];
      // 클릭 안에서 바로 불러야 함(앞에서 아무것도 기다리지 않음)
      return dict.start().catch((e) => {
        const code = CODE[e && e.code] || (e && e.code === "no_gesture" ? "stt-failed" : null);
        if (code) throw { code, message: `받아쓰기를 시작하지 못함: ${e.code}` };
      });
    },
    stop() { if (dict) dict.stop().catch(() => {}); },
    abort() { discard = true; if (dict) dict.stop().catch(() => {}); }
  };
}
