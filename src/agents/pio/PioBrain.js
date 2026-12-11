// 삐오의 '생각' — 지금 상황과 대화 기록을 AI에게 보내고 대답을 받아 옴.
// 화면·소리는 다루지 않음. AI를 어디로 부를지는 ai 제공자(providers/ai-*.js)가 정함.
//
//  ai 제공자 약속:  ai.complete({ system, messages, signal }) → Promise<string | object>
//    system   시스템 프롬프트(문자열)
//    messages [{ role: "user" | "assistant", content }] — user로 시작하고 user로 끝남
//    돌려주는 값은 AI가 쓴 글(JSON이 들어 있는 문자열) 또는 이미 읽어 낸 객체

import { PIO_SYSTEM_PROMPT, buildTurn, parseReply } from "./prompt.js";

export function createBrain({ ai, systemPrompt = PIO_SYSTEM_PROMPT, keepTurns = 12, maxNudges = 2 } = {}) {
  let provider = ai || null;
  let revision = 0, pendingTurn = null;
  let history = [];          // AI에게 보여 줄 지난 주고받기
  let stage = null;          // 지금 스토리 단계(게임이 알려 준 것)
  let nudges = [];           // 조용할 때 먼저 건넬 말(대답과 함께 미리 받아 둠)
  let controller = null;     // 진행 중인 요청을 끊는 손잡이

  function remember(userTurn, assistantLine) {
    revision++;
    history.push({ role: "user", content: userTurn }, { role: "assistant", content: assistantLine });
    if (history.length > keepTurns * 2) history = history.slice(-keepTurns * 2);
  }

  return {
    setProvider(next) { provider = next || null; },
    get hasProvider() { return !!provider; },
    get revision(){return revision;},
    // Prepare a short reaction independently; never speak, advance story or mutate history.
    async prepareEvent(text,{stage:context=stage,signal}={}){
      if(!provider)throw {code:'no-ai'};
      const messages=[...history];
      if(pendingTurn)messages.push({role:'user',content:pendingTurn},{role:'assistant',content:'(답변을 준비하는 중)'});
      messages.push({role:'user',content:buildTurn({stage:context,kind:'event',text})});
      const raw=await provider.complete({system:systemPrompt,messages,signal});
      if(signal?.aborted)throw {code:'cancelled'};
      const reply=parseReply(raw);if(!reply)throw {code:'ai-bad-reply'};return reply;
    },

    setStage(next) { stage = next || null; nudges = []; },
    get stage() { return stage; },

    /**
     * AI에게 묻고 { say, motion, nudges }를 받음.
     * 실패하면 { code, message } 모양으로 거부함 — code: no-ai | cancelled | network | ai-failed | ai-bad-reply
     */
    async respond({ kind, text, action }) {
      if (!provider) throw { code: "no-ai", message: "AI 제공자가 설정되지 않음" };
      if (controller) controller.abort();
      const my = controller = new AbortController();
      const turn = buildTurn({ stage, kind, text, action });
      revision++;pendingTurn=turn;
      let raw;
      try {
        raw = await provider.complete({
          system: systemPrompt,
          messages: [...history, { role: "user", content: turn }],
          signal: my.signal
        });
      } catch (e) {
        if (my.signal.aborted) throw { code: "cancelled", message: "요청이 중단됨" };
        throw { code: (e && e.code) || "ai-failed", message: (e && e.message) || "AI 응답 실패", detail: e };
      } finally {
        if (controller === my) {controller = null;pendingTurn=null;}
      }
      if (my.signal.aborted) throw { code: "cancelled", message: "요청이 중단됨" };
      const reply = parseReply(raw);
      if (!reply) throw { code: "ai-bad-reply", message: "AI 대답을 읽지 못함", detail: raw };
      remember(turn, reply.say);
      nudges = reply.nudges.slice(0, maxNudges);
      return reply;
    },

    /** 게임이 시킨 말·먼저 건 말처럼 AI를 거치지 않은 말도 기록해 두어, 다음 대답이 흐름을 알게 함 */
    note(eventText, line) { remember(buildTurn({ stage, kind: "event", text: eventText }), line); },

    /** 받아 둔 '먼저 건넬 말'을 하나 꺼냄. 없으면 null */
    takeNudge() { return nudges.length ? nudges.shift() : null; },
    get pendingNudges() { return nudges.length; },

    abort() { if (controller) controller.abort(); },
    get busy() { return !!controller; },

    /** 대화 기록과 받아 둔 말을 지움. keepStage가 아니면 단계 정보도 지움 */
    reset({ keepStage = false } = {}) {
      if (controller) controller.abort();
      revision++;pendingTurn=null;
      history = [];
      nudges = [];
      if (!keepStage) stage = null;
    },
    get historyLength() { return history.length / 2; }
  };
}
