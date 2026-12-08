// 시험용 가짜 AI — API 키 없이 연결 흐름(자막·목소리·모션·먼저 말 걸기)만 확인할 때 씀.
// 주소 끝에 ?mock=1 을 붙이면 데모가 이걸 씀. 실제 게임에는 넣지 말 것(삐오는 정해진 말을 하지 않는 캐릭터).
export function mockAI({ delayMs = 400 } = {}) {
  let n = 0;
  return {
    name: "mock",
    async complete({ messages, signal }) {
      await new Promise((resolve, reject) => {
        const t = setTimeout(resolve, delayMs);
        if (signal) signal.addEventListener("abort", () => { clearTimeout(t); reject({ code: "cancelled" }); }, { once: true });
      });
      n++;
      const last = messages[messages.length - 1].content;
      const wrong = last.includes("판정: 오답");
      const right = last.includes("판정: 정답");
      const child = last.includes("[어린이가 한 말]");
      const say = wrong ? `시험 대답 ${n}: 잠깐, 그쪽은 위험해.`
        : right ? `시험 대답 ${n}: 잘했어, 바로 그거야.`
        : child ? `시험 대답 ${n}: 네 말 잘 들었어.`
        : `시험 대답 ${n}: 지금 상황에 맞는 한마디야.`;
      return JSON.stringify({
        say,
        motion: wrong ? "warn" : n === 1 ? "greet" : "none",
        nudges: [`시험 먼저 말 걸기 ${n}-1`, `시험 먼저 말 걸기 ${n}-2`]
      });
    }
  };
}
