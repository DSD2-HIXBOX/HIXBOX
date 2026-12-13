// 삐오 에이전트 진입 파일 — createPio(options)가 돌려주는 객체 하나로 삐오의 모든 것을 다룸.
//
//   캐릭터(PioCharacter) : 그림과 움직임
//   생각(PioBrain)       : 상황 + 대화 기록 → AI 대답
//   목소리(PioSpeech)    : 글 → 소리, 시작·끝 알림
//   귀(PioListener)      : 마이크 → 글
//
// 삐오는 화면에 직접 대화창을 그리지 않음. 삐오가 하는 말은 "subtitle" 이벤트로 내보내므로
// 바깥 프로젝트의 대화창이 받아서 표시하면 됨.
// 삐오는 스토리를 스스로 넘기지 않음. 단계·정답 판정은 바깥에서 setStage / reportAction 으로 알려 줌.

import { createEmitter } from "./events.js";
import { MOTION } from "./motion-config.js";
import { resolveSprites, preloadSprites } from "./sprite-manifest.js";
import { createPioCharacter } from "./PioCharacter.js";
import { createBrain } from "./PioBrain.js";
import { createSpeech } from "./PioSpeech.js";
import { createListener } from "./PioListener.js";
import { DEFAULT_STAGES, PIO_SYSTEM_PROMPT } from "./prompt.js";

export { MOTION } from "./motion-config.js";
export { DEFAULT_STAGES, PIO_SYSTEM_PROMPT, PIO_RULES_BASE, PIO_RULES_GAME, buildTurn, parseReply } from "./prompt.js";
export { aiProxy } from "./providers/ai-proxy.js";
export { aiClaudeArtifact } from "./providers/ai-claude-artifact.js";
export { ttsBrowser } from "./providers/tts-browser.js";
export { ttsHttp } from "./providers/tts-http.js";
export { ttsClaudeArtifact } from "./providers/tts-claude-artifact.js";
export { sttBrowser } from "./providers/stt-browser.js";
export { sttClaudeArtifact } from "./providers/stt-claude-artifact.js";
export { worldToScreen } from "./three-helpers.js";

/** 삐오가 할 수 있는 것. 표정은 그림이 없어 아직 구현되지 않았음 */
export const PIO_CAPABILITIES = Object.freeze({
  animations: Object.freeze(["idle", "greet", "warn", "bounce"]),
  expressions: Object.freeze([])
});

const cleanLine = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const DEFAULT_IGNORE = "button, a, input, select, textarea, label, [contenteditable], [data-pio-ignore]";

function ensureCss(href) {
  if (!href || document.querySelector("link[data-pio-css]")) return Promise.resolve();
  return new Promise((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.pioCss = "true";
    link.onload = () => resolve();
    link.onerror = () => { console.error("[pio] pio.css를 불러오지 못함:", href); resolve(); };
    document.head.append(link);
  });
}

/**
 * @param {object}  [options]
 * @param {Element} [options.container=document.body]  삐오 층을 넣을 곳
 * @param {string}  [options.assetBase]   그림 폴더 주소(끝에 / ). 기본: 이 파일 기준 ../../assets/pio/
 * @param {string|false} [options.cssHref] pio.css 주소. false면 직접 넣은 것으로 보고 건너뜀
 * @param {{x,y}}   [options.home]        제자리(발바닥) 위치. 화면 기준, 숫자는 px · "50%"도 됨. 기본 { x:"50%", y:"92%" }
 * @param {number|string} [options.size=240]  제자리에 서 있을 때의 너비(px 또는 CSS 길이). 키는 너비의 약 1.17배
 * @param {number}  [options.zIndex=20]
 * @param {boolean} [options.interactive=true]  캐릭터를 눌러 통통 튀게 할지
 * @param {boolean} [options.mouseFollow=false] 빈 곳을 누르면 그곳으로 달려가게 할지
 * @param {string}  [options.mouseFollowIgnore] 눌러도 달려가지 않을 요소의 선택자
 * @param {Function} [options.getFloor]  () => ({ top, bottom }) 달릴 수 있는 세로 범위(화면 px)
 * @param {boolean} [options.shadow=true]  발밑 그림자
 * @param {object}  [options.ai]   AI 제공자(예: aiProxy()). 없으면 AI 대답 없이 say()만 쓸 수 있음
 * @param {object}  [options.tts]  목소리 제공자(예: ttsBrowser()). 없으면 자막만 나감
 * @param {object}  [options.stt]  음성 인식 제공자(예: sttBrowser())
 * @param {boolean} [options.autoMotion=true]  AI가 고른 모션(인사·경고)을 자동으로 실행할지
 * @param {object}  [options.idle] 먼저 말 걸기 { enabled=true, defaultMs=30000, maxNudges=2 }
 * @param {Array}   [options.stages=DEFAULT_STAGES]  스토리 단계 설명
 * @param {string}  [options.systemPrompt]  (ai-claude-artifact처럼 브라우저에서 프롬프트를 붙이는 제공자용)
 * @param {object}  [options.motion=MOTION]
 */
export function createPio(options = {}) {
  const o = {
    container: document.body,
    assetBase: new URL("agents/ppio/", document.baseURI).href,
    cssHref: new URL("./pio.css", import.meta.url).href,
    home: { x: "50%", y: "92%" },
    size: 240,
    zIndex: 20,
    interactive: true,
    mouseFollow: false,
    mouseFollowIgnore: DEFAULT_IGNORE,
    getFloor: null,
    shadow: true,
    ai: null, tts: null, stt: null,
    autoMotion: true,
    stages: DEFAULT_STAGES,
    systemPrompt: PIO_SYSTEM_PROMPT,
    motion: MOTION,
    ...options,
    idle: { enabled: true, defaultMs: 30000, maxNudges: 2, ...(options.idle || {}) }
  };

  const emitter = createEmitter();
  const emit = (type, detail) => emitter.emit(type, detail);

  /* ── 화면 ─────────────────────────────────────────────── */
  // HIXBOX can supply a world-space renderer; AI/voice/listener stay unchanged.
  const layer = o.characterFactory ? null : document.createElement("div");
  if (layer) { layer.className = "pio-layer"; layer.dataset.shadow = String(!!o.shadow);
    layer.style.setProperty("--pio-z", String(o.zIndex)); o.container.append(layer); }
  const sprites = resolveSprites(o.assetBase);
  const character = o.characterFactory
    ? o.characterFactory({ sprites, motion: o.motion, emit })
    : createPioCharacter({ layer, sprites, motion: o.motion, emit, getFloor: o.getFloor });
  character.setHome({ x: o.home.x, y: o.home.y, size: o.size });
  character.setInteractive(o.interactive);

  /* ── 생각·목소리·귀 ───────────────────────────────────── */
  const brain = createBrain({ ai: o.ai, systemPrompt: o.systemPrompt, maxNudges: o.idle.maxNudges });
  const speech = createSpeech({ tts: o.tts, emit });
  const listener = createListener({ stt: o.stt, emit, releaseDelay:650, onUtterance: (text) => { touch(); think("child", { text }); } });

  let destroyed = false;
  let isReady = false;
  let visible = false;
  let phase = "idle";            // idle | listening | thinking | speaking
  let thinking = false;
  let thinkToken = 0;            // 늦게 도착한 이전 대답을 버리기 위한 번호
  let lineToken = 0;             // 자막 한 줄마다 붙는 번호
  let currentLine = null;        // 지금 화면에 떠 있어야 할 말 { id, text, source }
  let mouseFollow = !!o.mouseFollow;
  let lastActivity = Date.now();
  let nudgeCount = 0;
  let warnedExpression = false;
  let aiName = o.ai ? o.ai.name || "custom" : null;

  function touch() { lastActivity = Date.now(); nudgeCount = 0; }

  function refreshPhase() {
    const next = speech.speaking ? "speaking" : thinking ? "thinking" : listener.active ? "listening" : "idle";
    // 삐오가 생각하거나 말하는 동안은 듣기를 멈춰 둠(자기 목소리를 질문으로 듣지 않게)
    if (next === "speaking" || next === "thinking") listener.hold(); else listener.release();
    const settled = speech.speaking ? "speaking" : thinking ? "thinking" : listener.active ? "listening" : "idle";
    if (settled === phase) return;
    const previous = phase;
    phase = settled;
    emit("statechange", { phase, previous });
  }
  emitter.on("listening", refreshPhase);

  function setThinking(next) {
    if (thinking === next) return;
    thinking = next;
    emit("thinking", { active: thinking });
    refreshPhase();
  }

  // 한 줄 말하기: 자막 이벤트 → (모션) → 목소리 → 자막 끝 이벤트
  async function deliver(text, { source, motion = "none" }) {
    if(o.beforeSpeak?.({text,source})?.blocked)return {reason:"duplicate"};
    const id = ++lineToken;
    currentLine = { id, text, source };
    emit("subtitle", { id, text, source });
    if (o.autoMotion && visible && (motion === "greet" || motion === "warn")) character.play(motion).catch(() => {});
    const pending = speech.speak(text, id, {emotion:motion});
    refreshPhase();
    let result = await pending;
    if (["no-tts", "error"].includes(result.reason) && id === lineToken) {
      // 소리를 낼 수 없으면 읽을 시간만큼 자막을 유지함
      await new Promise((resolve) => setTimeout(resolve, Math.max(1500, text.length * 90)));
      if (id !== lineToken) result = { ...result, reason: "replaced" };
    }
    if (currentLine && currentLine.id === id) currentLine = null;
    emit("subtitleend", { id, text, source, reason: result.reason });
    lastActivity = Date.now();
    refreshPhase();
    return { id, text, source, reason: result.reason };
  }

  // AI에게 물어 대답을 말하게 함
  async function think(kind, payload = {}) {
    const decisionContext=o.beforeThink?.({kind,payload});if(decisionContext?.blocked)return {ok:false,error:'guidance-priority'};
    if(kind==='child'&&o.beforeAsk){const gate=o.beforeAsk(payload.text);if(gate?.blocked)return {ok:false,error:'guidance-priority'};if(gate?.reply){await api.say(gate.reply);return {ok:true,scripted:true};}}
    if (destroyed) return { ok: false, error: "destroyed" };
    if(kind==="child"&&thinking)return {ok:false,error:"busy"};
    const my = ++thinkToken;
    speech.stop("replaced");
    setThinking(true);
    try {
      let reply = await brain.respond({ kind, ...payload });
      if (my !== thinkToken) return { ok: false, error: "cancelled" };
      if(o.onDecision){const decision=await o.onDecision(reply,{kind,payload,context:decisionContext});if(my!==thinkToken||decision?.blocked){if(my===thinkToken)setThinking(false);return {ok:false,error:'stale-decision'};}if(decision?.say)reply={...reply,say:decision.say};}
      emit("reply", { kind, ...reply });
      thinking = false;
      emit("thinking", { active: false });
      const spoken = await deliver(reply.say, { source: "ai", motion: reply.motion });
      return { ok: true, ...reply, speech: spoken };
    } catch (e) {
      if (my === thinkToken) setThinking(false);
      const code = (e && e.code) || "ai-failed";
      if (code === "cancelled") return { ok: false, error: "cancelled" };
      emit("error", { code, message: (e && e.message) || "AI 대답을 받지 못함", detail: e && e.detail });
      return { ok: false, error: code };
    }
  }

  /* ── 스토리 단계 찾기 ─────────────────────────────────── */
  // "shaking" · "shaking.window" · { id, branch } · 직접 만든 { id, label, detail, ... } 모두 받음
  function resolveStage(input, branchId) {
    if (!input) return null;
    let id = typeof input === "string" ? input : input.id;
    let branch = branchId || (typeof input === "object" ? input.branch : undefined);
    if (typeof id === "string" && id.includes(".") && !branch) [id, branch] = id.split(".");
    const base = o.stages.find((s) => s.id === id) || {};
    const custom = typeof input === "object" ? input : {};
    const stage = { id, ...base, ...custom };
    delete stage.branch;
    const b = branch && stage.branches ? stage.branches[branch] : null;
    if (b) {
      return { ...stage, _base: stage, branch, branchResult: b.result, detail: b.detail || stage.detail,
               label: `${stage.label || id} — ${b.label || branch}`,
               stayStillOk: b.stayStillOk ?? stage.stayStillOk, idleMs: b.idleMs ?? stage.idleMs };
    }
    return stage;
  }

  // 바깥에 보여 줄 때는 내부용 값(_base)을 뺌
  function publicStage(stage) {
    if (!stage) return null;
    const { _base, ...rest } = stage;
    return rest;
  }

  /* ── 먼저 말 걸기 ─────────────────────────────────────── */
  const idleTimer = setInterval(() => {
    if (destroyed || !o.idle.enabled || !visible || phase !== "idle" || document.hidden) return;
    const stage = brain.stage;
    if (!stage || nudgeCount >= o.idle.maxNudges) return;
    const base = stage.idleMs ?? o.idle.defaultMs;
    if (Date.now() - lastActivity < base * (1 + nudgeCount * 0.5)) return;   // 두 번째부터는 조금 더 기다림
    nudgeCount++;
    lastActivity = Date.now();
    emit("idle", { count: nudgeCount, stage: publicStage(stage) });
    const line = brain.takeNudge();
    if (line) {
      brain.note("어린이가 한동안 가만히 있어서 삐오가 먼저 말을 걸었어.", line);
      deliver(line, { source: "nudge" });
    } else if (brain.hasProvider) {
      think("idle");
    }
  }, 1000);

  /* ── 빈 곳을 누르면 달려가기 ──────────────────────────── */
  let pressAt = null;
  const onPointerDown = (e) => { pressAt = { x: e.clientX, y: e.clientY }; };
  const onDocumentClick = (e) => {
    if (!mouseFollow || !visible || destroyed) return;
    if (document.pointerLockElement) return;                 // 시점 조작(포인터 잠금) 중에는 반응하지 않음
    // 누른 채 끌었다 놓은 것(시점 돌리기 같은 드래그)은 클릭으로 치지 않음
    if (pressAt && Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) > 6) return;
    const target = e.target;
    if (target && target.closest && (character.contains(target) || target.closest(o.mouseFollowIgnore))) return;
    character.runTo(e.clientX, e.clientY);
  };
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("click", onDocumentClick);

  /* ── 준비 ─────────────────────────────────────────────── */
  const ready = Promise.all([
    preloadSprites(sprites),
    o.cssHref === false ? null : ensureCss(o.cssHref),
    o.tts && o.tts.ready, o.stt && o.stt.ready
  ]).then(() => { isReady = true; emit("ready", {}); }, (err) => {
    emit("error", { code: "asset-failed", message: err.message, detail: err });
    throw err;
  });
  ready.catch(() => {});   // 기다리지 않는 쪽에서 '처리 안 된 거부' 경고가 뜨지 않게

  /* ── 바깥에서 쓰는 기능 ───────────────────────────────── */
  const api = {
    ready,

    // 이벤트 --------------------------------------------------------------
    on: (type, fn) => emitter.on(type, fn),
    off: (type, fn) => emitter.off(type, fn),

    // 등장·퇴장 ------------------------------------------------------------
    /** 등장. from: { x, y }(화면 좌표)을 주면 그 자리에 나타나 제자리로 달려옴 */
    async enter({ from, animate = true, bounce = true } = {}) {
      await ready;
      if (visible) return;
      if (from) character.placeAt(from.x, from.y); else character.resetToHome();
      visible = true;
      touch();
      await character.show({ animate });
      emit("enter", {});
      if (from) await character.goHome(); else if (bounce) character.bounce();
    },
    /** 퇴장. 하던 말과 생각을 멈추고 사라짐 */
    async exit({ animate = true } = {}) {
      if (!visible) return;
      api.stop();
      visible = false;
      await character.hide({ animate });
      emit("exit", {});
    },
    get visible() { return visible; },

    // 말하기 ---------------------------------------------------------------
    /**
     * 지정된 대사 말하기(AI를 거치지 않음). 끝나면 { id, text, reason }
     * motion: "greet" | "warn" | "none",  remember: 이 말을 대화 기록에 남겨 AI가 흐름을 알게 할지
     */
    say(text, { motion = "none", remember = true } = {}) {
      const line = cleanLine(text);
      if (!line) return Promise.resolve({ reason: "empty" });
      thinkToken++;
      brain.abort();
      if (thinking) setThinking(false);
      if (remember) brain.note("게임이 삐오에게 이 말을 하게 했어.", line);
      return deliver(line, { source: "script", motion });
    },
    /** 글로 받은 사용자 질문에 AI가 대답(마이크 없이 테스트하거나 채팅창에서 쓸 때) */
    ask(text) {
      const said = cleanLine(text);
      if (!said) return Promise.resolve({ ok: false, error: "empty" });
      touch();
      return think("child", { text: said });
    },

    prepareEvent:(text,options)=>brain.prepareEvent(text,options),
    // 스토리 연결 ----------------------------------------------------------
    /**
     * 스토리 단계 알리기. stage: "shaking" · "shaking.window" · { id, branch } · { id, label, detail, idleMs, stayStillOk }
     * speak=true면 삐오가 바뀐 상황에 맞춰 한마디 함. 삐오는 단계를 스스로 바꾸지 않음.
     */
    setStage(stage, { speak = true, branch } = {}) {
      const resolved = resolveStage(stage, branch);
      brain.setStage(resolved);
      touch();
      emit("stagechange", { stage: publicStage(resolved) });
      if (speak && visible && resolved) return think("stage");
      return Promise.resolve({ ok: true, spoken: false });
    },
    /**
     * 플레이어 행동과 판정 알리기. action: { id, label, result: "correct" | "wrong" | "neutral", detail }
     * 지금 단계의 갈림길 id(예: "window")만 넘기면 설명·판정은 단계 정보에서 채움.
     */
    reportAction(action, { speak = true } = {}) {
      const a = typeof action === "string" ? { id: action } : { ...(action || {}) };
      const stage = brain.stage;
      const b = stage && stage.branches && a.id ? stage.branches[a.id] : null;
      if (b) {
        a.label = a.label || b.label; a.detail = a.detail || b.detail; a.result = a.result || b.result;
        brain.setStage(resolveStage({ ...(stage._base || stage), branch: a.id }));   // 이후 대화가 이 갈림길 상황을 알게 함
      }
      touch();
      emit("action", { action: a });
      if (speak && visible) return think("action", { action: a });
      return Promise.resolve({ ok: true, spoken: false });
    },
    /** 그 밖에 일어난 일을 글로 알리기(예: "교실 문이 열렸다") */
    notifyEvent(text, { speak = true } = {}) {
      touch();
      if (speak && visible) return think("event", { text: cleanLine(text) });
      brain.note(cleanLine(text), "(삐오는 말하지 않음)");
      return Promise.resolve({ ok: true, spoken: false });
    },
    /** 플레이어가 움직이거나 조작했을 때 불러 주면 '먼저 말 걸기' 시간이 다시 0부터 셈 */
    notifyActivity() { touch(); },
    /** '먼저 말 걸기'를 켜고 끔(컷신처럼 삐오가 끼어들면 안 되는 구간에서 끌 것) */
    setIdleEnabled(on) { o.idle.enabled = !!on; touch(); },
    get stage() { return publicStage(brain.stage); },

    // 마이크 ---------------------------------------------------------------
    mic: {
      /** 켜기. mode: "continuous"(계속 듣기, 기본) | "once"(한 마디만). 처음에는 클릭·키 입력 안에서 부를 것 */
      enable(opts) { const ok = listener.enable(opts); refreshPhase(); return ok; },
      disable() { listener.disable(); refreshPhase(); },
      listenOnce() { return api.mic.enable({ mode: "once" }); },
      get enabled() { return listener.enabled; },
      get listening() { return listener.active; },
      get available() { return listener.available; }
    },

    // 캐릭터 ---------------------------------------------------------------
    /** 모션 실행: "idle" | "greet" | "warn" | "bounce". 끝나면 { name, completed } */
    playAnimation(name) { return character.play(name); },
    /** 표정 바꾸기 — 표정 그림이 없어 아직 구현되지 않음. 항상 false */
    setExpression(name) {
      if (!warnedExpression) { console.warn("[pio] 표정은 아직 구현되지 않음(표정 그림 없음). 받은 값:", name); warnedExpression = true; }
      return false;
    },
    /** 화면의 한 점(clientX, clientY)으로 달려감. 도착하면 { arrived, home } */
    moveTo(x, y) { return character.runTo(x, y); },
    goHome() { return character.goHome(); },
    setHome(home) { character.setHome(home); },
    setMouseFollow(on) { mouseFollow = !!on; emit("mousefollow", { enabled: mouseFollow }); },
    setInteractive(on) { character.setInteractive(on); },
    get position() { return character.position; },

    // 제공자 바꾸기 --------------------------------------------------------
    setAI(provider) { brain.setProvider(provider); aiName = provider ? provider.name || "custom" : null; },
    /** 목소리 통째로 바꾸기(예: 나중에 삐오 전용 목소리 제공자로 교체) */
    setTTS(provider) { speech.setProvider(provider); refreshPhase(); },
    setSTT(provider) { listener.setProvider(provider); refreshPhase(); },
    /** 지금 목소리 제공자의 설정만 바꾸기(예: { voiceName, rate, pitch }) */
    setVoice(settings) {
      const p = speech.provider;
      if (p && typeof p.configure === "function") { p.configure(settings); return true; }
      return false;
    },

    // 중단·초기화 ----------------------------------------------------------
    /** 하던 말과 생각을 바로 멈춤(마이크 켜짐 상태와 대화 기록은 그대로) */
    stop() {
      thinkToken++;
      lineToken++;
      brain.abort();
      speech.stop("stopped");
      if (thinking) { thinking = false; emit("thinking", { active: false }); }
      refreshPhase();
      emit("stopped", {});
    },
    /** 대화 초기화: 멈추고, 대화 기록을 지우고, 캐릭터를 제자리로 */
    reset({ keepStage = false, keepPosition = false } = {}) {
      api.stop();
      brain.reset({ keepStage });
      touch();
      if (visible && !keepPosition) character.resetToHome();
      emit("reset", { keepStage });
    },

    // 상태 확인 ------------------------------------------------------------
    getState() {
      return {
        ready: isReady,
        visible,
        phase,                                   // idle | listening | thinking | speaking
        speaking: speech.speaking,
        thinking,
        listening: listener.active,
        micEnabled: listener.enabled,
        micMode: listener.mode,
        mouseFollow,
        stage: publicStage(brain.stage),
        currentLine: currentLine ? { ...currentLine } : null,
        character: character.state,              // idle | greet | warn | roam
        moving: character.moving,
        turns: brain.historyLength,
        contextRevision: brain.revision,
        pendingNudges: brain.pendingNudges,
        providers: {
          ai: aiName,
          tts: speech.provider ? speech.provider.name || "custom" : null,
          ttsAvailable: speech.available,
          sttAvailable: listener.available
        }
      };
    },
    capabilities: PIO_CAPABILITIES,

    destroy() {
      if (destroyed) return;
      api.stop();
      destroyed = true;
      clearInterval(idleTimer);
      listener.disable();
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("click", onDocumentClick);
      character.destroy();
      layer?.remove();
      emitter.clear();
    }
  };

  return api;
}
