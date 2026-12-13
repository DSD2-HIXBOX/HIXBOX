// AI 제공자: 우리 서버를 거쳐 Gemini API를 부름.
// API 키는 서버(server/server.mjs)의 환경변수에만 있고, 브라우저에는 오지 않음.
// 시스템 프롬프트도 서버가 붙이므로, 여기서는 대화 내용(messages)만 보냄.

export function aiProxy({ endpoint = "/api/pio/chat", timeoutMs = 20000, headers = {} } = {}) {
  return {
    name: "gemini-api-proxy",
    async complete({ messages, signal }) {
      const timer = new AbortController();
      const timeout = setTimeout(() => timer.abort(), timeoutMs);
      const abort=()=>timer.abort();
      if(signal?.aborted)abort();else signal?.addEventListener("abort",abort,{once:true});
      let res;
      try {
        res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify({ messages }),
          signal: timer.signal
        });
      } catch (e) {
        if (signal && signal.aborted) throw { code: "cancelled", message: "요청이 중단됨" };
        throw { code: "network", message: timer.signal.aborted ? "AI 응답 시간이 초과됨" : "서버에 연결하지 못함", detail: e };
      } finally {
        clearTimeout(timeout);
        signal?.removeEventListener("abort",abort);
      }
      let data = null;
      try { data = await res.json(); } catch (e) { /* 본문이 JSON이 아님 */ }
      if (!res.ok) {
        throw { code: "ai-failed", status: res.status, message: (data && data.error) || `AI 서버 오류(${res.status})`, detail: data };
      }
      return data && data.text;
    }
  };
}
