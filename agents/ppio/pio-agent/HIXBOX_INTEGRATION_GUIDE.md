# 삐오 → HIXBOX 연결 가이드

삐오를 HIXBOX 지진 재난안전 체험(Three.js 기반 3D 학교)에 연결하는 방법입니다. 이 문서를 읽는 쪽이 HIXBOX의 코드는 알지만 삐오의 코드는 처음 본다고 가정하고 썼습니다.

먼저 알아 둘 세 가지입니다.

1. **삐오는 3D 물체가 아닙니다.** 2D 그림을 HTML 요소로 조립해 3D 캔버스 위에 얹는 투명한 층입니다. Three.js 장면에는 아무것도 추가하지 않습니다.
2. **삐오는 대화창을 그리지 않습니다.** 삐오가 하는 말은 이벤트로 내보내고, HIXBOX의 공통 대화창이 받아서 표시합니다.
3. **삐오는 스토리를 진행하지 않습니다.** 단계와 정답 판정은 HIXBOX가 정해서 알려 주고, 삐오는 그 상황에 맞는 말만 합니다.

## 목차

1. [기술 구조](#1-기술-구조)
2. [설치와 실행](#2-설치와-실행)
3. [파일별 역할](#3-파일별-역할)
4. [Three.js 프로젝트에 연결하기](#4-threejs-프로젝트에-연결하기)
5. [스토리에서 상황 정보 전달하기](#5-스토리에서-상황-정보-전달하기)
6. [지정된 대사 말하게 하기](#6-지정된-대사-말하게-하기)
7. [마이크로 실시간 대화하기](#7-마이크로-실시간-대화하기)
8. [공통 UI에 자막과 음성 상태 연결하기](#8-공통-ui에-자막과-음성-상태-연결하기)
9. [목소리 바꾸기](#9-목소리-바꾸기)
10. [AI 모델, 음성 방식, 필요한 API와 환경변수](#10-ai-모델-음성-방식-필요한-api와-환경변수)
11. [Claude 안에서만 되던 기능과 바깥에서의 대체](#11-claude-안에서만-되던-기능과-바깥에서의-대체)
12. [오류 처리](#12-오류-처리)
13. [기능 목록(API 참조)](#13-기능-목록api-참조)
14. [구현된 기능과 구현되지 않은 기능](#14-구현된-기능과-구현되지-않은-기능)
15. [확인하지 못한 것](#15-확인하지-못한-것)

---

## 1. 기술 구조

```text
┌─ 브라우저 ─────────────────────────────────────────────────────────┐
│                                                                    │
│  HIXBOX (Three.js 캔버스, 공통 UI, 스토리)                          │
│     │  setStage / reportAction / say / mic.enable …                │
│     ▼                                    ▲ subtitle / speechstart … │
│  createPio()  ── src/pio/index.js ───────┘                         │
│     ├─ PioCharacter   그림 9장을 조립한 HTML 층, 움직임             │
│     ├─ PioBrain       상황 + 대화 기록 → AI 대답                   │
│     │     └─ ai 제공자 ───────────────► POST /api/pio/chat ─┐       │
│     ├─ PioSpeech      글 → 목소리                           │       │
│     │     └─ tts 제공자 (브라우저 내장 / 서버 경유)         │       │
│     └─ PioListener    마이크 → 글                           │       │
│           └─ stt 제공자 (브라우저 내장)                     │       │
└─────────────────────────────────────────────────────────────┼───────┘
                                                              ▼
┌─ 서버 (server/) ─────────────────────────────────────────────────────┐
│  API 키 보관. 시스템 프롬프트를 붙여 Claude API(Messages API) 호출   │
└──────────────────────────────────────────────────────────────────────┘
```

- **캐릭터**: 제자리에 서 있을 때는 고해상도 정면 그림과 분리된 팔을 쓰고, 달릴 때는 16방향 그림 시트로 바꿉니다. 움직임은 Web Animations API와 `requestAnimationFrame`으로 만듭니다. 외부 라이브러리는 쓰지 않습니다.
- **제공자(provider)**: AI, 목소리, 음성 인식을 각각 갈아 끼울 수 있는 부품으로 나눴습니다. 목소리를 바꿀 때 삐오 본체를 고치지 않고 제공자만 바꿉니다.
- **서버**: API 키를 브라우저에 두면 누구나 볼 수 있으므로, 키가 필요한 요청은 서버가 대신 보냅니다. 시스템 프롬프트도 서버가 붙입니다.

## 2. 설치와 실행

필요한 것은 Node 18 이상과 크롬 계열 브라우저입니다. 설치할 패키지는 없습니다.

```bash
cp .env.example .env     # .env를 열어 ANTHROPIC_API_KEY 입력
npm run check            # 파일과 로직 확인
npm start                # http://localhost:8787 → 연결 데모
```

`npm start`로 여는 데모(`demo/`)는 HIXBOX를 흉내 낸 페이지입니다. 오른쪽 패널의 버튼이 이 가이드에 나오는 기능을 하나씩 부르므로, 연결 전에 동작을 눈으로 확인할 수 있습니다. `demo/demo.js`가 가장 짧은 사용 예입니다.

API 키 없이 흐름만 보려면 주소 끝에 `?mock=1`을 붙입니다.

### HIXBOX에 넣을 때 가져갈 것

| 가져갈 것 | 넣을 곳 |
|---|---|
| `src/pio/` 폴더 전체 | HIXBOX의 소스 폴더(예: `src/pio/`) |
| `assets/pio/`의 PNG 9장 | 브라우저가 주소로 읽을 수 있는 공개 폴더(예: `public/assets/pio/`) |
| `server/pio-api.mjs`와 `src/pio/prompt.js` | API를 처리하는 서버 |

`assets/pio/source/`, `demo/`, `legacy/`, `examples/`는 실행에 필요하지 않습니다.

번들러(Vite 등)를 쓰는 경우 `createPio()`의 `assetBase`에 그림 폴더의 실제 주소를 직접 넣으세요. 기본값은 `src/pio/index.js` 기준 상대 경로라서, 묶은 뒤에는 맞지 않을 수 있습니다. `pio.css`는 모듈이 `<link>`로 자동 삽입합니다. 직접 불러오려면 `cssHref: false`를 주고 CSS를 따로 넣으면 됩니다.

### 배포

정적 파일만 올리는 호스팅(GitHub Pages 등)에는 서버 코드를 올릴 수 없습니다. `/api/pio/chat`을 처리할 서버를 따로 두어야 합니다.

- `server/server.mjs`는 로컬 확인용입니다. 실제 배포에서는 `server/pio-api.mjs`의 `chat()` 함수를 쓰는 서버리스 함수 하나를 만들면 됩니다. `chat(messages, env)`는 `{ status, body }`를 돌려주는 순수 함수입니다.
- 게임과 서버의 주소가 다르면 `aiProxy({ endpoint })`에 서버의 전체 주소를 넣고, 서버의 `PIO_ALLOWED_ORIGINS`에 게임 주소를 넣습니다.

## 3. 파일별 역할

### `src/pio/` — 브라우저에서 도는 삐오 본체

| 파일 | 역할 |
|---|---|
| `index.js` | 진입 파일. `createPio()`가 아래 부품을 묶어 바깥에서 쓰는 기능과 이벤트를 제공 |
| `PioCharacter.js` | 그림을 HTML 요소로 조립하고 모든 움직임을 담당. 말하기와 AI는 모름 |
| `PioBrain.js` | 대화 기록과 지금 단계를 기억하고, AI 제공자에게 물어 `{ say, motion, nudges }`를 받음 |
| `PioSpeech.js` | 목소리 제공자를 감싸 말하기의 시작과 끝을 알림 |
| `PioListener.js` | 음성 인식 제공자를 감싸 계속 듣기, 한 마디 듣기, 삐오가 말하는 동안 멈추기를 처리 |
| `prompt.js` | 시스템 프롬프트, 지진 행동 수칙, 스토리 7단계 설명, AI에게 보내는 글 만들기, 대답 읽기. 서버도 이 파일을 읽음 |
| `motion-config.js` | 움직임 수치(높이, 각도, 시간, 속도) |
| `sprite-manifest.js` | 그림 파일 이름, 16방향별 어깨 위치, 미리 불러오기 |
| `three-helpers.js` | `worldToScreen()` — 3D 좌표를 화면 좌표로 바꿈 |
| `events.js` | 이벤트 전달기 |
| `pio.css` | 캐릭터 스타일. 모든 클래스가 `pio-`로 시작하고 UI 요소는 없음 |

### `src/pio/providers/` — 갈아 끼우는 부품

| 파일 | 종류 | 쓰는 곳 |
|---|---|---|
| `ai-proxy.js` | AI | **HIXBOX용.** 우리 서버(`/api/pio/chat`)를 거쳐 Claude API 호출 |
| `tts-browser.js` | 목소리 | **HIXBOX 기본값.** 브라우저 내장 읽어주기 |
| `tts-http.js` | 목소리 | 삐오 전용 목소리를 붙일 자리. 서버(`/api/pio/tts`)가 돌려준 소리를 재생 |
| `stt-browser.js` | 음성 인식 | **HIXBOX용.** 브라우저 내장 음성 인식 |
| `ai-claude-artifact.js` | AI | claude.ai 게시 페이지 안에서만 동작(기존 방식) |
| `tts-claude-artifact.js` | 목소리 | 〃 — 기존 테스트 페이지의 '기본 AI 목소리' |
| `stt-claude-artifact.js` | 음성 인식 | 〃 |

### `server/` — API 키가 필요한 일

| 파일 | 역할 |
|---|---|
| `pio-api.mjs` | `chat()`: 대화 기록 검사 → 시스템 프롬프트를 붙여 Claude API 호출. `synthesizeSpeech()`: 전용 목소리 자리(구현되지 않음). `health()`: 상태 |
| `server.mjs` | 의존성 없는 로컬 서버. `/api/pio/*` 처리, 호출 횟수 제한, 데모 파일 제공 |

### 그 밖

| 경로 | 역할 |
|---|---|
| `assets/pio/` | 캐릭터 그림 9장. `source/`는 가공 전 원본 |
| `demo/` | 연결 데모. `mock-ai.js`는 키 없이 흐름을 보는 시험용 가짜 AI |
| `examples/hixbox-bridge.example.js` | HIXBOX 쪽에 둘 연결 파일의 본보기 |
| `docs/SYSTEM_PROMPT.md` | 시스템 프롬프트 전문 |
| `legacy/character-motion-test.source.html` | 기존 테스트 페이지의 소스(참고용, 실행되지 않음) |
| `scripts/check.mjs` | `npm run check` |

## 4. Three.js 프로젝트에 연결하기

### 4-1. 만들기

```js
import { createPio, aiProxy, ttsBrowser, sttBrowser } from "./pio/index.js";

const pio = createPio({
  container: renderer.domElement.parentElement,  // 삐오 층을 넣을 요소. 기본값은 document.body
  assetBase: "/assets/pio/",                     // PNG 9장이 있는 폴더 주소
  home: { x: "82%", y: "90%" },                  // 제자리(발바닥) 위치. 화면 기준
  size: 220,                                     // 제자리에 서 있을 때의 너비(px). 키는 약 1.17배
  interactive: false,                            // 캐릭터 클릭(통통 튀기) 끄기
  mouseFollow: false,                            // 빈 곳 클릭으로 달려가기 끄기
  ai: aiProxy({ endpoint: "/api/pio/chat" }),
  tts: ttsBrowser({ lang: "ko-KR" }),
  stt: sttBrowser({ lang: "ko-KR" })
});

await pio.ready;      // 그림과 스타일을 다 불러옴
await pio.enter();    // 등장
```

삐오 층(`.pio-layer`)은 `position: fixed`로 화면 전체를 덮고, 층 자체는 클릭을 통과시킵니다. 캔버스보다 위에 오도록 `zIndex` 옵션(기본 20)을 맞추세요.

**전체 화면**을 쓴다면 `container`에 전체 화면이 되는 요소를 넣어야 합니다. 그 요소 밖에 있는 층은 전체 화면에서 보이지 않습니다.

### 4-2. 시점 조작과 겹치지 않게 하기

HIXBOX는 마우스로 시점을 조작하므로 아래 세 가지를 확인하세요.

| 상황 | 삐오의 동작 | 조절 방법 |
|---|---|---|
| 캐릭터 위를 클릭 | 통통 튐. 이때 그 클릭은 캔버스에 전달되지 않음 | `interactive: false` 또는 `pio.setInteractive(false)` |
| 빈 곳을 클릭 | 그곳으로 달려감(기존 '마우스를 클릭한 방향으로 움직이기') | `mouseFollow: false`(기본값) 또는 `pio.setMouseFollow(false)` |
| 포인터 잠금 중 클릭 | 반응하지 않음 | 자동 |

달려가기를 켠 상태에서도 다음 클릭에는 반응하지 않습니다.

- 누른 채 6px 넘게 끌었다 놓은 클릭(시점을 돌리는 드래그)
- 버튼, 링크, 입력 칸, 그리고 `data-pio-ignore` 속성이 붙은 요소 안에서의 클릭

메뉴처럼 커서가 보이는 화면에서만 달려가기를 켜려면 화면이 바뀔 때 `pio.setMouseFollow(true/false)`를 부르면 됩니다.

### 4-3. 3D 공간의 한 점 앞에 세우기

삐오는 화면 좌표로만 움직입니다. 3D 공간의 특정 위치(예: 책상 옆)에 세우고 싶으면 그 점을 화면 좌표로 바꿔서 넘깁니다.

```js
import { worldToScreen } from "./pio/index.js";

const p = worldToScreen(deskPosition, camera, renderer.domElement);   // deskPosition: THREE.Vector3
if (p.visible) pio.moveTo(p.x, p.y);                                    // 발바닥이 그 점에 오도록 달려감
```

카메라가 움직이면 화면 좌표도 바뀌므로, 삐오를 3D의 한 점에 계속 붙여 두려면 매 프레임 다시 계산해야 합니다. 그 용도로는 만들지 않았습니다. 삐오를 화면 한쪽에 고정된 안내 캐릭터로 쓰는 것이 지금 구조에 맞습니다.

달릴 때 삐오는 화면 위쪽으로 갈수록 작게(제자리 크기의 24%), 아래쪽일수록 크게(40%) 그려집니다. 달릴 수 있는 세로 범위는 `getFloor: () => ({ top, bottom })` 옵션으로 정합니다.

### 4-4. 정리

장면을 떠날 때 `pio.destroy()`를 부르면 타이머, 이벤트, HTML 요소를 모두 지웁니다.

## 5. 스토리에서 상황 정보 전달하기

삐오는 화면을 보고 상황을 아는 것이 아닙니다. HIXBOX가 일이 생길 때마다 알려 주면, 삐오가 그 정보로 무슨 말을 할지 스스로 정합니다.

### 5-1. 단계가 바뀔 때 — `setStage`

```js
pio.setStage("quake");                       // 2단계: 지진 발생 → 삐오가 상황에 맞춰 한마디 함
pio.setStage("stopped", { speak: false });   // 알리기만 하고 말은 하지 않음
```

기본으로 들어 있는 단계는 다음과 같습니다(`src/pio/prompt.js`의 `DEFAULT_STAGES`).

| 순서 | id | 이름 | 갈림길 id |
|---|---|---|---|
| 1 | `before` | 훈련 시작 전 | |
| 2 | `quake` | 지진 발생 | |
| 3 | `shaking` | 흔들릴 때 | `window`(오답), `runout`(오답), `under`(정답) |
| 4 | `stopped` | 흔들림이 멈춤 | |
| 5 | `leaving` | 교실에서 복도로 나감 | `stairs`(정답), `elevator`(오답) |
| 6 | `outside` | 건물 밖으로 나옴 | |
| 7 | `field` | 운동장 도착(엔딩) | |

HIXBOX의 단계가 이와 다르면 `DEFAULT_STAGES`를 고치거나, 설명을 직접 넘깁니다.

```js
pio.setStage({
  id: "corridor",
  order: 5,
  label: "복도",
  detail: "흔들림이 멈춘 뒤, 어린이가 2층 복도에 서 있다. 왼쪽에 계단, 오른쪽에 엘리베이터가 있다.",
  idleMs: 30000,          // 이만큼 아무 행동이 없으면 삐오가 먼저 말을 검
  stayStillOk: false      // true면 가만히 있어도 재촉하지 않고 격려만 함
});
```

`detail`은 AI에게 그대로 전해지는 문장입니다. "누가 어디에 있고 무슨 일이 일어나는 중인지"를 한두 문장으로 적으세요.

### 5-2. 플레이어가 행동했을 때 — `reportAction`

```js
pio.reportAction("window");                                      // 지금 단계의 갈림길 id만 넘김(설명·판정은 단계 정보에서 채움)
pio.reportAction({ id: "open-door", label: "교실 문을 엶", result: "correct" });
pio.reportAction({ id: "elevator", result: "wrong" }, { speak: false });
```

- `result`는 `"correct"`, `"wrong"`, `"neutral"` 중 하나입니다. 삐오는 이 판정을 그대로 따릅니다.
- 판정은 HIXBOX가 내립니다. 삐오는 정답인지 스스로 판단하지 않습니다.
- 오답이면 AI가 보통 경고 모션(`warn`)을 고르고, 경고등이 깜빡입니다.

### 5-3. 그 밖의 일 — `notifyEvent`

```js
pio.notifyEvent("천장의 전등이 크게 흔들리고 있다.");
```

### 5-4. 먼저 말 걸기와 `notifyActivity`

단계마다 정해진 시간(`idleMs`, 기본 30초·급한 단계 12초) 동안 아무 행동이 없으면 삐오가 먼저 말을 겁니다. 한 번 조용해진 동안 최대 2번까지이고, 두 번째는 1.5배 더 기다립니다.

"아무 행동이 없다"는 것을 삐오가 알 수 있도록, 플레이어가 이동하거나 조작할 때마다 불러 주세요.

```js
controls.addEventListener("change", () => pio.notifyActivity());
```

`setStage`, `reportAction`, 마이크로 들어온 말, `ask`는 자동으로 행동으로 칩니다.

컷신처럼 삐오가 끼어들면 안 되는 구간에서는 `pio.setIdleEnabled(false)`로 끄고, 끝나면 다시 켭니다. 처음부터 쓰지 않으려면 `createPio({ idle: { enabled: false } })`를 씁니다.

### 5-5. 삐오가 스토리를 바꾸지 못하게 한 장치

- 삐오에게는 단계를 바꾸거나 미션을 만드는 기능이 없습니다. AI의 대답에서 꺼내 쓰는 것은 할 말(`say`), 모션(`motion`), 먼저 건넬 말(`nudges`)뿐입니다.
- 시스템 프롬프트에 "스토리 진행과 미션은 게임이 정한다. 단계를 넘기거나 미션을 바꾸거나 새로 만들지 마라. 게임이 내린 판정을 뒤집지 마라"는 규칙을 넣었습니다(`PIO_RULES_GAME`).
- 다만 AI가 말로 "이제 밖으로 나가자"처럼 앞서가는 표현을 쓸 가능성은 남습니다. 규칙으로 막았지만 실제 대답을 여러 번 받아 보고 확인해야 합니다.

## 6. 지정된 대사 말하게 하기

```js
await pio.say("이제 훈련을 시작할게.");                       // 끝나면 { id, text, source, reason }
pio.say("거긴 위험해!", { motion: "warn" });                  // 경고 모션과 함께
pio.say("효과음 안내입니다.", { remember: false });            // AI의 대화 기록에 남기지 않음
```

- AI를 거치지 않고 넘긴 글을 그대로 말합니다. 자막과 음성 이벤트는 AI가 한 말과 똑같이 나갑니다(`source`가 `"script"`).
- 기본적으로 대화 기록에 남겨서, 이후 AI의 대답이 방금 한 말을 알고 이어 가게 합니다.
- 새로 말하면 하던 말은 끊깁니다.

## 7. 마이크로 실시간 대화하기

```js
startButton.addEventListener("click", () => {
  pio.mic.enable();                  // 계속 듣기. 말이 끝나면 자동으로 AI가 대답
});

pio.mic.listenOnce();                // 한 마디만 듣기(버튼을 눌러 말하는 방식)
pio.mic.disable();                   // 끄기
```

- **처음 켤 때는 사용자의 클릭이나 키 입력 안에서 부르세요.** 브라우저가 마이크 권한을 묻습니다.
- 계속 듣기에서는 삐오가 생각하거나 말하는 동안 듣기를 자동으로 멈췄다가 끝나면 다시 듣습니다. 삐오가 자기 목소리를 질문으로 듣지 않게 하기 위해서입니다.
- 들은 말은 `transcript` 이벤트로 나옵니다(`final: false`는 말하는 중의 임시 글).
- 마이크 없이 글로 묻게 하려면 `pio.ask("왜 창문은 위험해?")`를 씁니다.

교실처럼 시끄러운 곳에서는 계속 듣기가 옆 사람 말에 반응할 수 있습니다. 그런 환경에서는 `listenOnce()`를 버튼에 연결하는 쪽이 안정적입니다.

## 8. 공통 UI에 자막과 음성 상태 연결하기

삐오 모듈에는 대화창이 없습니다. 아래 이벤트를 HIXBOX의 공통 대화창에 연결하세요.

```js
let shownId = 0;

pio.on("thinking", ({ active }) => {            // AI 대답을 기다리는 중
  if (active) ui.showThinking("삐오");
});
pio.on("subtitle", ({ id, text, source }) => {  // 삐오가 말을 시작함 → 자막 표시
  shownId = id;
  ui.showDialogue("삐오", text);
});
pio.on("subtitleend", ({ id }) => {             // 그 말이 끝남 → 자막 닫기
  if (id === shownId) ui.hideDialogue();        // 이미 다음 말이 떠 있으면 건드리지 않음
});
pio.on("speechstart", ({ text }) => ui.setVoicePlaying(true));    // 소리가 실제로 나기 시작
pio.on("speechend", ({ reason }) => ui.setVoicePlaying(false));   // 소리가 끝남
```

| 이벤트 | 시점 | 내용 |
|---|---|---|
| `thinking` | AI에 물어보는 동안 | `{ active }` |
| `subtitle` | 삐오가 한 줄을 말하기 시작할 때 | `{ id, text, source }` — source: `ai`, `script`, `nudge` |
| `speechstart` | 소리가 실제로 나기 시작할 때 | `{ id, text }` |
| `speechend` | 소리가 끝났을 때 | `{ id, text, reason }` |
| `subtitleend` | 그 줄이 완전히 끝났을 때 | `{ id, text, source, reason }` |
| `statechange` | 대화 상태가 바뀔 때 | `{ phase, previous }` |

- 한 줄에서 나오는 네 이벤트(`subtitle`, `speechstart`, `speechend`, `subtitleend`)는 같은 `id`를 씁니다. 새 말이 하던 말을 끊으면 **새 `subtitle`이 먼저 오고 옛 `subtitleend`가 나중에** 옵니다. 그래서 위 예처럼 `id`를 비교해야 새 자막이 지워지지 않습니다.
- `reason`은 `completed`(끝까지 말함), `stopped`(중단), `replaced`(새 말에 밀림), `error`, `no-tts`(소리를 낼 수 없음) 중 하나입니다.
- 소리를 낼 수 없는 환경에서도 `subtitle`은 나가고, 읽을 시간만큼 지난 뒤 `subtitleend`가 옵니다. 게임이 멈추지 않습니다.
- 받은 글은 `textContent`로 넣으세요. AI가 만든 글이므로 HTML로 넣으면 안 됩니다.
- **브라우저는 사용자가 페이지를 한 번이라도 클릭하거나 키를 누르기 전에는 소리를 내지 못하게 막습니다.** 시작 버튼을 누른 뒤에 삐오가 말하게 하세요. 그 전에 말을 시키면 자막만 나가고 `error`(`tts-failed`)가 납니다.

### 지금 대화 상태 확인

```js
const s = pio.getState();
// s.phase: "idle" | "listening" | "thinking" | "speaking"
// s.visible, s.speaking, s.thinking, s.listening, s.micEnabled, s.mouseFollow
// s.stage(지금 단계), s.currentLine(지금 떠 있어야 할 말), s.character("idle" | "greet" | "warn" | "roam")
```

삐오가 말하는 동안 스토리를 잠깐 멈추고 싶으면 `await pio.say(...)`, `await pio.setStage(...)`처럼 돌아오는 약속을 기다리거나 `speechend`를 들으면 됩니다.

## 9. 목소리 바꾸기

목소리는 `tts` 제공자가 정합니다. 바꾸는 방법은 세 단계로 나뉩니다.

### 9-1. 지금 목소리의 설정만 바꾸기

```js
pio.setVoice({ rate: 1.1, pitch: 1.3 });                 // 빠르기, 높낮이
pio.setVoice({ voiceName: "Google 한국의" });            // 기기에 설치된 다른 목소리
```

브라우저 내장 목소리는 기기와 브라우저에 설치된 것 중에서만 고를 수 있습니다. 목록은 `ttsBrowser()`가 돌려준 객체의 `listVoices()`로 봅니다(`demo/demo.js` 참고).

### 9-2. 삐오 전용 목소리 붙이기

음성 합성 서비스가 정해지면 아래 순서로 붙입니다. 삐오 본체는 고치지 않습니다.

1. `.env`에 `PIO_TTS_API_KEY`와 `PIO_TTS_VOICE_ID`를 넣습니다.
2. `server/pio-api.mjs`의 `synthesizeSpeech(text, options, env)`를 구현합니다. 그 서비스의 API를 불러 소리를 받고 `{ status: 200, audio: <Buffer>, contentType: "audio/mpeg" }`를 돌려주면 됩니다. 지금은 501(구현되지 않음)을 돌려줍니다.
3. 브라우저에서 제공자를 바꿉니다.

```js
import { ttsHttp } from "./pio/index.js";
pio.setTTS(ttsHttp({ endpoint: "/api/pio/tts" }));       // 실행 중에도 바꿀 수 있음
```

`ttsHttp`는 서버가 돌려준 소리를 재생하고 시작과 끝을 알립니다. 자막과 음성 이벤트는 그대로 동작합니다.

### 9-3. 직접 만든 제공자 쓰기

아래 모양만 지키면 어떤 방식이든 붙일 수 있습니다.

```js
const myVoice = {
  name: "my-voice",
  isAvailable: () => true,
  speak(text, { onStart, signal }) { /* 소리가 나기 시작하면 onStart(), 다 나오면 풀리는 Promise를 돌려줌 */ },
  stop() { /* 바로 멈춤 */ }
};
pio.setTTS(myVoice);
```

## 10. AI 모델, 음성 방식, 필요한 API와 환경변수

### 기존 테스트 페이지(claude.ai 안)에서 쓰던 방식

| 기능 | 방식 |
|---|---|
| AI 대화 | 게시 페이지에 연결된 Claude에게 묻는 기능(`sample`), 가장 빠른 등급(`modelTier: "quick"`). 정확한 모델은 claude.ai가 정하며 페이지가 지정하지 않음 |
| 음성 인식 | claude.ai의 받아쓰기 기능(`dictation`) |
| 음성 출력 | claude.ai의 내장 목소리(`tts`). 목소리 이름은 buttery(기본)·airy·glassy·rounded, 빠르기 1.05 |

API 키는 쓰지 않았습니다. 대답을 만들 때마다 페이지를 연 사람의 Claude 사용량이 쓰였습니다.

### HIXBOX에서 쓸 방식

| 기능 | 방식 | 외부 API | 키 |
|---|---|---|---|
| AI 대화 | Claude API(Anthropic Messages API), 모델 `claude-haiku-5-5` | 사용 | `ANTHROPIC_API_KEY`(서버) |
| 음성 인식 | 브라우저 내장 Web Speech API(`SpeechRecognition`) | 브라우저가 처리 | 없음 |
| 음성 출력 | 브라우저 내장 Web Speech API(`speechSynthesis`) | 없음 | 없음 |
| 전용 목소리(예정) | 음성 합성 서비스 API(서버 경유) | 사용 예정 | `PIO_TTS_API_KEY`(서버) |

- 모델 이름은 `PIO_MODEL`로 바꿀 수 있습니다. 최신 모델 이름은 [Claude 모델 개요](https://platform.claude.com/docs/en/about-claude/models/overview)에서 확인하세요.
- 서버는 `POST https://api.anthropic.com/v1/messages`에 `x-api-key`, `anthropic-version: 2023-06-01` 헤더와 `{ model, max_tokens, system, messages }`를 보냅니다.
- 크롬의 음성 인식은 기본적으로 소리를 구글 서버로 보내 글로 바꿉니다. 어린이의 목소리가 외부로 전송될 수 있다는 점을 운영 전에 검토하세요.
- AI와 전용 목소리는 쓴 만큼 요금이 나갑니다.

### 환경변수

`.env.example`을 `.env`로 복사해 채웁니다. `.env`는 저장소에 올리지 마세요.

| 이름 | 필수 | 기본값 | 설명 |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | 예 | | Claude API 키 |
| `PIO_MODEL` | | `claude-haiku-5-5` | 대답을 만드는 모델 |
| `PIO_MAX_TOKENS` | | `1024` | 대답 한 번의 최대 토큰 |
| `PIO_AI_TIMEOUT_MS` | | `20000` | AI 응답을 기다리는 최대 시간 |
| `PORT` | | `8787` | 로컬 서버 포트 |
| `PIO_ALLOWED_ORIGINS` | | 비어 있음 | 이 서버를 불러도 되는 다른 주소(쉼표로 구분) |
| `PIO_RATE_LIMIT_PER_MIN` | | `30` | 한 주소가 1분에 부를 수 있는 횟수 |
| `PIO_TTS_API_KEY`, `PIO_TTS_VOICE_ID` | | | 전용 목소리용(아직 쓰이지 않음) |

### 서버 주소

| 주소 | 내용 |
|---|---|
| `POST /api/pio/chat` | 요청 `{ messages: [{ role, content }] }` → 응답 `{ text }`. 대화는 `user`로 시작해 `user`로 끝나야 하고, 최대 40개·각 2000자 |
| `POST /api/pio/tts` | 요청 `{ text, voice }` → 소리 파일. 지금은 501 |
| `GET /api/pio/health` | `{ ok, ai, model, tts }`. 키 값은 내보내지 않음 |

브라우저는 대화 내용만 보내고, 시스템 프롬프트는 서버가 붙입니다. 이 창구를 다른 용도의 AI로 쓰기 어렵게 하기 위해서입니다.

## 11. Claude 안에서만 되던 기능과 바깥에서의 대체

기존 테스트 페이지는 claude.ai의 게시 페이지 기능 세 가지에 기대고 있었습니다. 이 기능들은 `window.claude`를 통해서만 쓸 수 있고, claude.ai 밖에서는 존재하지 않습니다.

| 기존 기능 | 바깥에서의 대체 | 달라지는 점 |
|---|---|---|
| Claude에게 묻기(`sample`) | `aiProxy` + 서버 + Claude API | API 키와 서버가 필요. 요금이 운영자에게 나감 |
| 받아쓰기(`dictation`) | `sttBrowser` | 누르지 않고 계속 듣기가 가능해짐. 크롬·엣지에서 동작하고 파이어폭스는 안 됨 |
| 내장 목소리(`tts`) | `ttsBrowser` | **목소리가 달라짐.** 기존 '기본 AI 목소리'는 claude.ai가 직접 재생하는 것이라 밖으로 가져올 수 없음 |

요청하신 "현재 사용 중인 기본 AI 목소리 유지"는 claude.ai 밖에서는 지킬 수 없습니다. HIXBOX에서는 브라우저 내장 목소리가 기본이 되고, 이후 삐오 전용 목소리로 바꾸는 순서입니다.

기존 방식의 제공자 세 개(`*-claude-artifact.js`)도 묶음에 넣어 두었습니다. claude.ai 게시 페이지 안에서 같은 삐오 모듈을 쓸 때를 위한 것이고, HIXBOX에서는 쓰지 않습니다.

## 12. 오류 처리

문제가 생기면 삐오는 `error` 이벤트를 내고 조용해집니다. 게임은 멈추지 않습니다.

```js
pio.on("error", ({ code, message }) => { /* 안내 표시 */ });
```

| code | 상황 | 삐오의 동작 | HIXBOX에서 할 일 |
|---|---|---|---|
| `mic-denied` | 마이크 권한 거부 | 마이크를 끔. 다시 묻지 않음 | 글자 입력으로 안내(`pio.ask`) |
| `mic-unavailable` | 음성 인식을 못 쓰는 브라우저, 마이크 없음 | 마이크를 끔 | 〃. 마이크 버튼 숨기기(`pio.mic.available`로 미리 확인 가능) |
| `stt-failed` | 음성 인식 중 오류 | 계속 듣기라면 다시 시도 | 필요하면 안내 |
| `network` | 서버에 연결 못 함, AI 응답 시간 초과(20초) | 말하지 않고 대기 상태로 | 재시도 안내. 스토리는 계속 진행 |
| `ai-failed` | 서버나 Claude API가 오류를 돌려줌(키 없음·요금·모델 이름 등) | 〃 | 서버 기록 확인 |
| `ai-bad-reply` | AI 대답을 읽지 못함 | 〃 | 반복되면 프롬프트 확인 |
| `no-ai` | AI 제공자가 설정되지 않음 | `say()`만 동작 | |
| `tts-failed` | 목소리 재생 실패. 사용자가 아직 화면을 누르지 않은 경우 포함 | 자막은 이미 나갔음. `speechend`가 `error`로 끝남 | 자막만으로 진행 |
| `asset-failed` | 그림을 불러오지 못함 | `pio.ready`가 거부됨 | `assetBase` 확인 |

- `pio.ask()`, `pio.setStage()`, `pio.reportAction()`은 실패해도 거부하지 않고 `{ ok: false, error }`로 풀립니다. `await`해도 스토리가 멈추지 않습니다.
- 삐오는 인터넷과 유료 API에 기대므로, 연결이 끊겨도 체험을 끝까지 진행할 수 있게 화살표나 안내 글자 같은 최소한의 표시를 HIXBOX 쪽에 따로 두기를 권합니다.
- 서버는 키가 없으면 503(`no-api-key`), Claude API 오류면 502, 연결 실패면 504, 호출이 너무 잦으면 429를 돌려줍니다.

## 13. 기능 목록(API 참조)

### `createPio(options)`의 옵션

| 옵션 | 기본값 | 설명 |
|---|---|---|
| `container` | `document.body` | 삐오 층을 넣을 요소 |
| `assetBase` | 모듈 기준 `../../assets/pio/` | 그림 폴더 주소 |
| `cssHref` | 모듈 옆의 `pio.css` | `false`면 자동 삽입하지 않음 |
| `home` | `{ x: "50%", y: "92%" }` | 제자리 위치. 숫자는 px, 문자열은 CSS 길이 |
| `size` | `240` | 제자리에서의 너비 |
| `zIndex` | `20` | 층의 쌓임 순서 |
| `interactive` | `true` | 캐릭터 클릭으로 통통 튀기 |
| `mouseFollow` | `false` | 빈 곳 클릭으로 달려가기 |
| `mouseFollowIgnore` | 버튼·링크·입력 칸·`[data-pio-ignore]` | 눌러도 달려가지 않을 요소 |
| `getFloor` | 화면 전체 | 달릴 수 있는 세로 범위 |
| `shadow` | `true` | 발밑 그림자 |
| `ai`, `tts`, `stt` | 없음 | 제공자. 없으면 그 기능만 빠짐 |
| `autoMotion` | `true` | AI가 고른 모션을 자동 실행 |
| `idle` | `{ enabled: true, defaultMs: 30000, maxNudges: 2 }` | 먼저 말 걸기 |
| `stages` | `DEFAULT_STAGES` | 스토리 단계 설명 |
| `motion` | `MOTION` | 움직임 수치 |
| `systemPrompt` | `PIO_SYSTEM_PROMPT` | 브라우저에서 프롬프트를 붙이는 제공자(`aiClaudeArtifact`)에만 쓰임. `aiProxy`에서는 서버가 붙임 |

### 기능

| 요청하신 기능 | 부르는 방법 |
|---|---|
| 삐오 등장 | `pio.enter()` / `pio.enter({ from: { x, y } })` — 그 점에 나타나 제자리로 달려옴 |
| 삐오 퇴장 | `pio.exit()` |
| 지정된 대사 말하기 | `pio.say(text, { motion, remember })` |
| 마이크 활성화·비활성화 | `pio.mic.enable({ mode })`, `pio.mic.disable()`, `pio.mic.listenOnce()` |
| 사용자 음성 인식 | `transcript` 이벤트. 확정된 말은 자동으로 AI에 전달 |
| 상황별 AI 답변 | `pio.setStage()`, `pio.reportAction()`, `pio.notifyEvent()`, `pio.ask()` |
| 표정 변경 | `pio.setExpression(name)` — **구현되지 않음.** 항상 `false` |
| 애니메이션 실행 | `pio.playAnimation("idle" \| "greet" \| "warn" \| "bounce")` — 끝나면 `{ name, completed }` |
| 음성 재생 시작·종료 감지 | `speechstart`, `speechend` 이벤트 |
| 현재 대화 상태 확인 | `pio.getState()`, `statechange` 이벤트 |
| 스토리 진행 단계 전달 | `pio.setStage(stage, { speak })` |
| 플레이어 행동·정답·오답 전달 | `pio.reportAction({ id, label, result, detail }, { speak })` |
| 대화 중단 | `pio.stop()` — 하던 말과 생각을 멈춤. 마이크와 대화 기록은 그대로 |
| 대화 초기화 | `pio.reset({ keepStage, keepPosition })` — 멈추고 대화 기록을 지움 |
| 마우스 반응 켜고 끄기 | `pio.setMouseFollow(bool)`, `pio.setInteractive(bool)` |
| 이동 | `pio.moveTo(x, y)`, `pio.goHome()`, `pio.setHome({ x, y, size })` |
| 목소리 교체 | `pio.setVoice(settings)`, `pio.setTTS(provider)` |
| 먼저 말 걸기 제어 | `pio.notifyActivity()`, `pio.setIdleEnabled(bool)` |
| 그 밖 | `pio.setAI()`, `pio.setSTT()`, `pio.on()`, `pio.off()`, `pio.destroy()` |

할 수 있는 모션과 표정 목록은 `pio.capabilities`에 있습니다(`{ animations: [...], expressions: [] }`).

### 이벤트

| 이벤트 | 내용 |
|---|---|
| `ready` | 그림과 스타일을 다 불러옴 |
| `enter`, `exit` | 등장, 퇴장이 끝남 |
| `statechange` | `{ phase, previous }` |
| `thinking`, `listening` | `{ active }` |
| `transcript` | `{ text, final }` |
| `reply` | `{ kind, say, motion, nudges }` — AI의 대답 원본 |
| `subtitle`, `subtitleend`, `speechstart`, `speechend` | 8장 참고 |
| `stagechange`, `action` | 전달받은 단계와 행동 |
| `idle` | `{ count, stage }` — 먼저 말을 걸기 직전 |
| `animationstart`, `animationend` | `{ name, completed }` |
| `movestart`, `arrive` | `{ home }` |
| `characterstate` | `{ state }` — `idle`, `greet`, `warn`, `roam` |
| `poke` | 캐릭터를 직접 누름 |
| `stopped`, `reset` | 중단, 초기화 |
| `error` | `{ code, message, detail }` |

## 14. 구현된 기능과 구현되지 않은 기능

### 구현됨

| 분류 | 기능 |
|---|---|
| 외형 | 기존 삐오 그림 그대로(색·비율 변경 없음) |
| 움직임 | 둥둥 떠 있기, 가끔 기울기, 인사(몸 흔들기와 손 흔들기), 경고(떨림과 경고등 깜빡임), 통통 튀기 |
| 이동 | 화면의 한 점으로 달려가기, 16방향 돌아서기, 발·팔 움직임, 멀고 가까움에 따른 크기 변화 |
| 등장·퇴장 | 제자리에서 나타나기, 화면의 한 점에서 달려와 등장, 사라지기(새로 추가) |
| AI 대화 | 단계·행동·질문에 맞춘 실시간 대답, 대화 기록 유지(최근 12회), 먼저 말 걸기 |
| 음성 인식 | 계속 듣기, 한 마디 듣기, 삐오가 말하는 동안 자동 멈춤 |
| 음성 출력 | 실시간 음성 생성과 재생, 시작·끝 알림, 제공자 교체 |
| 연결 | 자막 이벤트, 상태 확인, 중단·초기화, 마우스 반응 제어, 스토리 통제 규칙 |

### 구현되지 않음

| 기능 | 이유 | 구현하려면 |
|---|---|---|
| 표정 변경 | 표정 그림이 없습니다. 기존 삐오에도 표정은 없었습니다 | 표정별 얼굴 그림이 필요. 받으면 `PioCharacter.js`에 겹쳐 그리는 층을 추가 |
| 삐오 전용 목소리 | 음성 합성 서비스가 정해지지 않았습니다 | 9-2 참고 |
| 기존 '기본 AI 목소리' | claude.ai 안에서만 재생됩니다 | 밖에서는 불가 |
| 3D 장면 안의 삐오 | 3D 모델이 없습니다 | 삐오의 3D 모델(GLB)이 필요. 지금은 캔버스 위의 2D 층 |
| 플레이어를 앞서가며 이끌기, 일정 거리 유지 | 3D 위치와 경로 정보가 필요합니다 | HIXBOX가 경로와 플레이어 위치를 주면 `moveTo`로 일부 흉내 낼 수 있으나, 제대로 하려면 3D 모델이 필요 |
| 녹음된 대사 재생 | 요청에 따라 넣지 않았습니다 | |
| 급한 경고를 미리 준비해 지연 줄이기 | 만들지 않았습니다 | 단계 시작 때 경고 문장을 미리 받아 두는 방식으로 추가 가능 |

## 15. 확인하지 못한 것

연결 작업에서 먼저 확인해야 할 항목입니다.

- **실제 Claude API 호출**: API 키 없이 만들었습니다. 요청 형식은 Claude API를 흉내 낸 시험 서버로 확인했지만, 실제 키로 대답이 오는지와 대답 품질은 확인하지 못했습니다. 특히 `claude-haiku-5-5`가 대답 전에 생각하는 데 토큰을 얼마나 쓰는지 몰라 `PIO_MAX_TOKENS`를 넉넉히(1024) 두었습니다.
- **실제 마이크와 스피커**: 자동 점검에서는 가짜 음성 인식과 읽어주기를 끼워 흐름만 확인했습니다. 한국어 인식 정확도, 내장 한국어 목소리의 품질, 삐오 목소리를 마이크가 다시 듣는 문제는 실제 기기에서 봐야 합니다.
- **브라우저별 동작**: 자동 점검은 크롬 계열에서만 했습니다. 사파리와 모바일은 확인하지 못했습니다.
- **HIXBOX와의 연결**: HIXBOX 코드를 보지 못했습니다. `examples/hixbox-bridge.example.js`의 `ui.*`, `story.*` 함수 이름은 가정입니다.
- **말이 나오기까지의 지연**: AI 응답 시간과 목소리 준비 시간이 더해집니다. 급한 경고가 늦게 나올 수 있습니다.
- **claude.ai 전용 제공자 3개**: 기존 코드를 옮긴 것이고 이 묶음 형태로는 실행해 보지 못했습니다.
- **AI가 스토리를 앞서가는 표현**: 프롬프트 규칙으로 막았지만 실제 대답으로 확인하지 못했습니다.
