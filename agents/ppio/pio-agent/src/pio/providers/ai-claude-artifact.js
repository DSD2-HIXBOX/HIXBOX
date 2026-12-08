// AI 제공자: Claude 게시 페이지(아티팩트) 안에서만 동작하는 방식 — 지금 테스트 페이지가 쓰는 그대로.
// 페이지에 연결된 Claude에게 묻는 기능(sample)을 쓰며, API 키가 필요 없고 보는 사람의 Claude 사용량이 쓰임.
// claude.ai 밖(HIXBOX, GitHub Pages 등)에서는 window.claude가 없어 쓸 수 없음 → ai-proxy.js를 쓸 것.

export function aiClaudeArtifact({ modelTier = "quick" } = {}) {
  let samplePromise = null;
  const getSample = () => {
    if (!samplePromise) {
      samplePromise = (window.claude && typeof window.claude.use === "function")
        ? window.claude.use("sample").catch(() => null)
        : Promise.resolve(null);
    }
    return samplePromise;
  };
  return {
    name: "claude-artifact-sample",
    async complete({ system, messages, signal }) {
      const sample = await getSample();
      if (!sample) throw { code: "no-ai", message: "이 화면에서는 Claude 연결 기능을 쓸 수 없음" };
      try {
        // 이 방식에는 시스템 프롬프트 칸이 없어서, 맨 앞 user 차례로 넣음
        return await sample.json(
          [{ role: "user", content: system }, ...messages],
          { modelTier, cache: false, signal });
      } catch (e) {
        const code = e && e.code;
        if (code === "cancelled") throw { code: "cancelled", message: "요청이 중단됨" };
        if (code === "invalid_json") return (e && e.text) || "";      // 읽기는 PioBrain이 다시 시도함
        throw { code: "ai-failed", message: `Claude 연결 오류(${code || "알 수 없음"})`, detail: e };
      }
    }
  };
}
