// 음성 인식 제공자: 브라우저에 내장된 받아쓰기(Web Speech API, SpeechRecognition).
// 키가 필요 없음. 크롬·엣지에서 동작하고, 파이어폭스에서는 쓸 수 없음(없으면 isAvailable()이 false).
// 크롬은 소리를 구글 서버로 보내 글로 바꾸므로 인터넷 연결이 필요함.
// 한 번 시작하면 한 마디를 듣고 끝남 — 계속 듣기는 PioListener가 다시 시작해 주는 방식으로 함.

export function sttBrowser({ lang = "ko-KR" } = {}) {
  const Recognition = typeof window !== "undefined"
    ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
  let rec = null;

  const ERROR_CODE = {
    "not-allowed": "mic-denied",          // 마이크 권한 거부
    "service-not-allowed": "mic-denied",
    "audio-capture": "mic-unavailable",   // 마이크 장치 없음
    "network": "network"
  };

  return {
    name: "browser-speech-recognition",
    isAvailable: () => !!Recognition,

    start({ onPartial, onFinal, onEnd, onError }) {
      const current = new Recognition();
      rec = current;
      rec.lang = lang;
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        let interim = "", final = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const text = e.results[i][0].transcript;
          if (e.results[i].isFinal) final += text; else interim += text;
        }
        if (interim && onPartial) onPartial(interim.trim());
        if (final && onFinal) onFinal(final.trim());
      };
      rec.onerror = (e) => {
        if (e.error === "no-speech" || e.error === "aborted") return;   // 조용했거나 우리가 멈춘 경우
        if (onError) onError({ code: ERROR_CODE[e.error] || "stt-failed", message: `음성 인식 오류: ${e.error}` });
      };
      rec.onend = () => { if(rec===current)rec = null; if (onEnd) onEnd(); };
      rec.start();
    },
    stop() { if (rec) rec.stop(); },      // 지금까지 들은 말을 확정
    abort() { if (rec) rec.abort(); }     // 듣던 말을 버림
  };
}
