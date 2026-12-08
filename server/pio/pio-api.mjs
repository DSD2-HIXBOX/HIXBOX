// 삐오 서버 쪽 로직 — API 키가 필요한 일을 브라우저 대신 해 줌.
// 웹 서버 종류와 상관없는 순수 함수라서, 다른 서버(Express, 서버리스 함수 등)로 옮길 때 이 파일만 가져가면 됨.
//
//   chat(messages, env)            : 대화 기록을 받아 Claude API(Anthropic Messages API)에 물어보고 글을 돌려줌
//   synthesizeSpeech(text, o, env) : 글 → 음성. 삐오 전용 목소리를 붙일 자리(아직 구현되지 않음)

import { PIO_SYSTEM_PROMPT } from "../../src/agents/pio/prompt.js";

const LIMITS = { maxMessages: 40, maxChars: 2000 };

/** 브라우저가 보낸 대화 기록이 약속한 모양인지 확인. 문제가 있으면 이유(문자열), 없으면 null */
export function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return "messages는 비어 있지 않은 배열이어야 함";
  if (messages.length > LIMITS.maxMessages) return `messages가 너무 많음(최대 ${LIMITS.maxMessages})`;
  for (const m of messages) {
    if (!m || (m.role !== "user" && m.role !== "assistant")) return "role은 user 또는 assistant여야 함";
    if (typeof m.content !== "string" || !m.content.trim()) return "content는 비어 있지 않은 문자열이어야 함";
    if (m.content.length > LIMITS.maxChars) return `content가 너무 김(최대 ${LIMITS.maxChars}자)`;
  }
  if (messages[0].role !== "user" || messages[messages.length - 1].role !== "user") return "대화는 user로 시작하고 user로 끝나야 함";
  return null;
}

/**
 * Claude에게 묻기. 시스템 프롬프트는 서버가 붙임(브라우저가 바꿀 수 없음 → 이 창구를 다른 용도로 쓰기 어렵게 함).
 * @returns {{ status:number, body:object }}
 */
export async function chat(messages, env = process.env) {
  const problem = validateMessages(messages);
  if (problem) return { status: 400, body: { error: problem, code: "bad-request" } };

  const apiKey = env.ANTHROPIC_API_KEY;
  if (!apiKey) return { status: 503, body: { error: "서버에 ANTHROPIC_API_KEY가 설정되지 않음", code: "no-api-key" } };

  const baseUrl = (env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "");
  let res;
  try {
    res = await fetch(`${baseUrl}/v1/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: env.PIO_MODEL || "claude-haiku-5-5",
        max_tokens: Number(env.PIO_MAX_TOKENS) || 1024,
        system: PIO_SYSTEM_PROMPT,
        messages: messages.map((m) => ({ role: m.role, content: m.content }))
      }),
      signal: AbortSignal.timeout(Number(env.PIO_AI_TIMEOUT_MS) || 20000)
    });
  } catch (e) {
    return { status: 504, body: { error: "Claude API에 연결하지 못함", code: "upstream-unreachable" } };
  }

  let data = null;
  try { data = await res.json(); } catch (e) { /* 본문이 JSON이 아님 */ }
  if (!res.ok) {
    // 키·요금·모델 이름 문제는 여기로 옴. 자세한 내용은 서버 기록에만 남기고 브라우저에는 요약만 보냄
    console.error("[pio] Claude API 오류", res.status, data && data.error);
    return { status: 502, body: { error: `Claude API 오류(${res.status})`, code: "upstream-error", upstreamStatus: res.status } };
  }
  const text = Array.isArray(data && data.content)
    ? data.content.filter((block) => block.type === "text").map((block) => block.text).join("")
    : "";
  if (!text.trim()) return { status: 502, body: { error: "Claude가 빈 대답을 돌려줌", code: "empty-reply" } };
  return { status: 200, body: { text } };
}

/**
 * 글 → 음성. 삐오 전용 목소리를 붙일 자리 — 아직 구현되지 않았음.
 * 쓰려는 음성 합성 서비스가 정해지면 여기에서 그 서비스의 API를 부르고
 *   return { status: 200, audio: <ArrayBuffer 또는 Buffer>, contentType: "audio/mpeg" };
 * 모양으로 돌려주면 됨. 키는 env.PIO_TTS_API_KEY, 목소리 번호는 env.PIO_TTS_VOICE_ID에서 읽을 것.
 */
export async function synthesizeSpeech(text, options = {}, env = process.env) {
  return {
    status: 501,
    body: { error: "음성 합성 서비스가 아직 연결되지 않음(server/pio-api.mjs의 synthesizeSpeech 구현 필요)", code: "tts-not-configured" }
  };
}

/** 서버 상태(브라우저가 키 유무를 알 수 있게). 키 값은 절대 내보내지 않음 */
export function health(env = process.env) {
  return { ok: true, ai: !!env.ANTHROPIC_API_KEY, model: env.PIO_MODEL || "claude-haiku-5-5", tts: false };
}
