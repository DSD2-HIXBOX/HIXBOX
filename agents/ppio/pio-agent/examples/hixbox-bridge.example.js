// 연결 예시 — HIXBOX 쪽에 두는 '다리' 파일의 본보기.
// HIXBOX의 실제 함수 이름을 모르는 상태에서 쓴 것이라 그대로는 동작하지 않음.
// "HIXBOX:" 로 표시한 곳을 프로젝트의 실제 코드로 바꿔 쓰면 됨.

import { createPio, aiProxy, ttsBrowser, sttBrowser, worldToScreen } from "../src/pio/index.js";

export function connectPio({ renderer, camera, ui, story }) {
  const pio = createPio({
    container: renderer.domElement.parentElement,   // 전체 화면을 쓴다면 전체 화면이 되는 요소를 넣을 것
    assetBase: "/assets/pio/",                      // 그림 폴더를 프로젝트의 공개 폴더에 복사한 위치
    home: { x: "82%", y: "90%" },                   // 화면 오른쪽 아래에 서 있게 함
    size: 220,
    interactive: false,                             // 캐릭터가 캔버스 클릭(시점 조작)을 가로채지 않게 함
    mouseFollow: false,                             // 빈 곳 클릭으로 달려가기는 꺼 둠(시점 조작과 겹치므로)
    ai: aiProxy({ endpoint: "/api/pio/chat" }),     // 다른 주소의 서버라면 전체 주소를 적고 서버의 PIO_ALLOWED_ORIGINS에 게임 주소를 넣을 것
    tts: ttsBrowser({ lang: "ko-KR" }),
    stt: sttBrowser({ lang: "ko-KR" })
  });

  /* 1) 자막·음성 상태 → 공통 UI ------------------------------------------- */
  let shownId = 0;
  pio.on("thinking", ({ active }) => { if (active) ui.showSpeakerThinking("삐오"); });      // HIXBOX: '생각 중' 표시
  pio.on("subtitle", ({ id, text }) => { shownId = id; ui.showDialogue("삐오", text); });   // HIXBOX: 대화창에 글 표시
  pio.on("subtitleend", ({ id }) => { if (id === shownId) ui.hideDialogue(); });            // HIXBOX: 대화창 닫기
  pio.on("speechstart", () => ui.setVoicePlaying(true));                                    // HIXBOX: 음성 재생 중 표시
  pio.on("speechend", () => ui.setVoicePlaying(false));
  pio.on("transcript", ({ text, final }) => ui.showPlayerSpeech(text, final));              // HIXBOX: 플레이어가 한 말 표시
  pio.on("error", ({ code }) => {
    if (code === "mic-denied" || code === "mic-unavailable") ui.showNotice("마이크를 쓸 수 없어요. 글자로 입력해 주세요.");
    else if (code === "network") ui.showNotice("연결이 끊겼어요. 잠시 뒤에 다시 해 주세요.");
    // AI·목소리 오류는 삐오가 조용해질 뿐이므로, 게임은 화살표·안내 글자 등으로 계속 진행되게 할 것
  });

  /* 2) 스토리 → 삐오 ------------------------------------------------------- */
  // 삐오는 단계를 스스로 넘기지 않음. 스토리가 바뀔 때마다 게임이 알려 줌.
  story.onStageChange((stageId) => pio.setStage(stageId));                 // HIXBOX: 단계가 바뀔 때. 예: "shaking"
  story.onPlayerAction((actionId, isCorrect) => {                           // HIXBOX: 플레이어가 선택·행동했을 때
    pio.reportAction({ id: actionId, result: isCorrect ? "correct" : "wrong" });
  });
  story.onPlayerMoved(() => pio.notifyActivity());                          // HIXBOX: 이동·조작이 있을 때마다(먼저 말 걸기 시간 초기화)
  story.onScriptedLine((text) => pio.say(text));                            // HIXBOX: 정해진 대사를 시킬 때

  /* 3) 시점 조작과 겹치지 않게 --------------------------------------------- */
  // 포인터 잠금(마우스로 시점 돌리기) 중에는 삐오가 클릭에 반응하지 않음(모듈이 자동으로 무시).
  // 메뉴처럼 커서가 보이는 화면에서만 달려가기를 켜고 싶다면:
  //   pio.setMouseFollow(true) / pio.setMouseFollow(false)

  /* 4) 3D 공간의 한 점 앞에 삐오 세우기(선택) ------------------------------- */
  function standAt(worldPosition) {
    const p = worldToScreen(worldPosition, camera, renderer.domElement);
    if (p.visible) pio.moveTo(p.x, p.y);
  }

  return { pio, standAt };
}

// 쓰는 쪽 예:
//   const { pio } = connectPio({ renderer, camera, ui, story });
//   await pio.ready;
//   await pio.enter();
//   startButton.addEventListener("click", () => pio.mic.enable());   // 마이크는 사용자의 클릭 안에서 켤 것
