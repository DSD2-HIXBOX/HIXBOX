// 삐오의 '목소리' — 글을 소리로 바꿔 재생하고, 시작과 끝을 알려 줌.
// 어떤 목소리를 쓸지는 tts 제공자(providers/tts-*.js)가 정함 → 제공자만 바꾸면 목소리가 바뀜.
//
//  tts 제공자 약속:
//    provider.speak(text, { onStart, signal }) → Promise<void>   (소리가 다 나오면 풀림. 실패하면 거부)
//    provider.stop()                                             (하던 말을 바로 멈춤)
//    provider.isAvailable?.() → boolean                          (이 환경에서 쓸 수 있는지)
//    provider.name                                               (기록용 이름)

export function createSpeech({ tts, emit }) {
  let provider = tts || null;
  let current = null;        // 지금 하는 말 { id, text, stop }
  let counter = 0;

  function stop(reason = "stopped") {
    if (!current) return;
    const cur = current;
    current = null;
    cur.stop(reason);
  }

  return {
    setProvider(next) { stop("replaced"); provider = next || null; },
    get provider() { return provider; },
    get available() { return !!provider && (provider.isAvailable ? !!provider.isAvailable() : true); },
    get speaking() { return !!current; },
    get currentText() { return current ? current.text : null; },

    /**
     * 말하기. lineId를 주면 그 번호로 이벤트를 냄. 끝나면 { id, text, reason }으로 풀림 — reason: completed | stopped | replaced | error | no-tts
     * 소리를 낼 수 없어도 거부하지 않음(자막은 이미 나갔으므로 게임이 멈추지 않게).
     */
    speak(text, lineId, {emotion="none"}={}) {
      stop("replaced");
      const id = lineId ?? ++counter;        // 자막과 같은 번호를 쓰면 바깥에서 짝을 맞추기 쉬움
      if (!this.available) {
        emit("speechend", { id, text, reason: "no-tts" });
        return Promise.resolve({ id, text, reason: "no-tts" });
      }
      return new Promise((resolve) => {
        const controller = new AbortController();
        let started = false, finished = false;
        const end = (reason, error) => {
          if (finished) return;
          finished = true;
          if (current && current.id === id) current = null;
          if (error) emit("error", { code: "tts-failed", message: "목소리 재생 실패", detail: error });
          emit("speechend", { id, text, reason });
          resolve({ id, text, reason });
        };
        current = {
          id, text,
          stop: (reason) => {
            controller.abort();
            try { provider.stop(); } catch (e) { /* 이미 멈춘 경우 */ }
            end(reason);
          }
        };
        const onStart = () => {
          if (started || finished) return;
          started = true;
          emit("speechstart", { id, text });
        };
        Promise.resolve()
          .then(() => controller.signal.aborted ? undefined : provider.speak(text, { onStart, signal: controller.signal, emotion }))
          .then(() => { end(controller.signal.aborted ? "stopped" : "completed"); },
                (e) => { if (controller.signal.aborted) end("stopped"); else end("error", e); });
      });
    },
    stop
  };
}
