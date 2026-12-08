// 삐오 연결 데모 — 바깥 프로젝트(HIXBOX)가 삐오를 다루는 방식을 그대로 보여 줌.
// 삐오 모듈은 캐릭터만 그리고, 자막 칸·버튼·상태 표시는 모두 이 파일(바깥 쪽)이 맡음.
import { createPio, aiProxy, ttsBrowser, sttBrowser, DEFAULT_STAGES } from "../src/pio/index.js";
import { mockAI } from "./mock-ai.js";

const $ = (id) => document.getElementById(id);
const useMock = new URLSearchParams(location.search).has("mock");
const voice = ttsBrowser({ lang: "ko-KR", rate: 1.05, pitch: 1.15 });

const pio = createPio({
  assetBase: "../assets/pio/",
  home: { x: "calc((100vw - 320px) / 2)", y: "84%" },     // 제자리: 3D 화면 영역의 가운데 아래
  size: 250,
  ai: useMock ? mockAI() : aiProxy({ endpoint: "/api/pio/chat" }),
  tts: voice,
  stt: sttBrowser({ lang: "ko-KR" }),
  getFloor: () => ({ top: 60, bottom: window.innerHeight - 110 })   // 자막 칸 위까지만 달림
});
window.pio = pio;                      // 브라우저 콘솔에서 pio.say("...") 처럼 직접 써 볼 수 있음

/* ── 자막: 삐오가 내보내는 이벤트를 받아 바깥 대화창에 표시 ───────────── */
let shownId = 0;
pio.on("thinking", ({ active }) => {
  if (!active) return;
  $("subtitle").hidden = false;
  $("subtitle").classList.add("waiting");
  $("subtitleText").textContent = "···";
});
pio.on("subtitle", ({ id, text }) => {
  shownId = id;
  $("subtitle").hidden = false;
  $("subtitle").classList.remove("waiting");
  $("subtitleText").textContent = text;          // 받은 글은 textContent로만 넣음
});
pio.on("subtitleend", ({ id }) => {
  if (id !== shownId) return;                    // 이미 다음 말이 떠 있으면 건드리지 않음
  setTimeout(() => { if (id === shownId && pio.getState().phase !== "thinking") $("subtitle").hidden = true; }, 1200);
});

/* ── 상태 표시 ────────────────────────────────────────────────────────── */
function refresh() {
  const s = pio.getState();
  $("stPhase").textContent = `상태: ${s.visible ? s.phase : "숨김"}`;
  $("stStage").textContent = `단계: ${s.stage ? s.stage.label : "없음"}`;
  $("stMic").textContent = `마이크: ${s.micEnabled ? (s.listening ? "듣는 중" : "켜짐") : "꺼짐"}`;
  $("btnMic").setAttribute("aria-pressed", String(s.micEnabled && s.micMode === "continuous"));
  $("btnMic").textContent = s.micEnabled && s.micMode === "continuous" ? "마이크 끄기" : "마이크 켜기(계속 듣기)";
}
["statechange", "enter", "exit", "stagechange", "listening", "reset", "error"].forEach((type) => pio.on(type, refresh));

function log(type, detail) {
  const li = document.createElement("li");
  const time = new Date().toLocaleTimeString("ko-KR", { hour12: false });
  li.textContent = `${time} ${type} ${detail ? JSON.stringify(detail) : ""}`;
  $("log").prepend(li);
  while ($("log").children.length > 14) $("log").lastChild.remove();
}
["ready", "enter", "exit", "statechange", "subtitle", "speechstart", "speechend", "listening", "reply",
 "animationstart", "animationend", "arrive", "idle", "stopped", "reset"].forEach((type) => {
  pio.on(type, (d) => log(type, d && (d.text ? { text: d.text, reason: d.reason } : d.phase ? { phase: d.phase } : d.name ? { name: d.name } : d.say ? { say: d.say, motion: d.motion } : d.active !== undefined ? { active: d.active } : null)));
});
pio.on("transcript", ({ text, final }) => { $("heard").textContent = `${final ? "들은 말" : "듣는 중"}: ${text}`; });
pio.on("error", ({ code, message }) => {
  log("error", { code, message });
  $("heard").textContent = {
    "mic-denied": "마이크 권한이 거부됐어요. 글자로 입력해 주세요.",
    "mic-unavailable": "이 브라우저에서는 마이크 인식을 쓸 수 없어요. 글자로 입력해 주세요.",
    "network": "연결이 끊겼어요. 잠시 뒤에 다시 해 주세요."
  }[code] || `삐오가 대답하지 못했어요 (${code})`;
});

/* ── AI 키 확인 ───────────────────────────────────────────────────────── */
if (useMock) {
  $("stAI").textContent = "AI: 시험용 가짜 대답";
} else {
  fetch("/api/pio/health").then((r) => r.json()).then(
    (h) => { $("stAI").textContent = h.ai ? `AI: ${h.model}` : "AI: 키 없음(.env 확인)"; },
    () => { $("stAI").textContent = "AI: 서버 없음(npm start로 열어야 함)"; });
}

/* ── 버튼 연결 ────────────────────────────────────────────────────────── */
$("btnEnter").onclick = () => pio.enter();
$("btnEnterRun").onclick = () => pio.enter({ from: { x: 40, y: window.innerHeight * 0.45 } });
$("btnExit").onclick = () => pio.exit();

// 스토리 단계: 게임이 단계가 바뀔 때마다 pio.setStage(...)를 부르는 것을 흉내 냄
const stageSelect = $("selStage");
stageSelect.append(new Option("단계를 고르세요", ""));
DEFAULT_STAGES.forEach((s) => stageSelect.append(new Option(`${s.order}. ${s.label}`, s.id)));
stageSelect.onchange = () => {
  const stage = DEFAULT_STAGES.find((s) => s.id === stageSelect.value);
  $("rowActions").replaceChildren();
  if (!stage) return;
  pio.setStage(stage.id);
  // 이 단계의 갈림길: 게임이 플레이어 행동과 판정을 pio.reportAction(...)으로 알리는 것을 흉내 냄
  Object.entries(stage.branches || {}).forEach(([id, b]) => {
    const btn = document.createElement("button");
    btn.textContent = `${b.label} (${b.result === "correct" ? "정답" : "오답"})`;
    btn.onclick = () => pio.reportAction(id);
    $("rowActions").append(btn);
  });
};

$("btnSay").onclick = () => pio.say($("inSay").value);
const sendAsk = () => { const v = $("inAsk").value.trim(); if (v) { $("inAsk").value = ""; pio.ask(v); } };
$("btnAsk").onclick = sendAsk;
$("inAsk").onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing) sendAsk(); };

$("btnMic").onclick = () => {
  const s = pio.getState();
  if (s.micEnabled && s.micMode === "continuous") pio.mic.disable(); else pio.mic.enable({ mode: "continuous" });
  refresh();
};
$("btnMicOnce").onclick = () => { pio.mic.listenOnce(); refresh(); };

document.querySelectorAll("[data-anim]").forEach((btn) => { btn.onclick = () => pio.playAnimation(btn.dataset.anim); });
$("btnHome").onclick = () => pio.goHome();
$("chkFollow").onchange = (e) => pio.setMouseFollow(e.target.checked);

$("btnStop").onclick = () => pio.stop();
$("btnReset").onclick = () => { pio.reset(); stageSelect.value = ""; $("rowActions").replaceChildren(); refresh(); };

// 목소리: 기기에 설치된 한국어 목소리 목록(늦게 채워질 수 있어 다시 읽음)
function fillVoices() {
  const list = voice.listVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith("ko"));
  $("selVoice").replaceChildren(new Option("기기 기본 한국어 목소리", ""));
  list.forEach((v) => $("selVoice").append(new Option(v.name, v.name)));
}
fillVoices();
if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = fillVoices;
$("selVoice").onchange = (e) => pio.setVoice({ voiceName: e.target.value });
$("rngRate").oninput = (e) => pio.setVoice({ rate: Number(e.target.value) });
$("rngPitch").oninput = (e) => pio.setVoice({ pitch: Number(e.target.value) });

pio.ready.then(() => { refresh(); pio.enter(); });
