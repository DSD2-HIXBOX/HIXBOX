// 설치 확인용 스크립트: npm run check
// 그림 파일이 다 있는지, 프롬프트가 읽히는지, 서버 로직이 약속대로 동작하는지 봄(외부 API는 부르지 않음).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SPRITE_FILES, ARM_PIVOT } from "../src/pio/sprite-manifest.js";
import { PIO_SYSTEM_PROMPT, DEFAULT_STAGES, buildTurn, parseReply } from "../src/pio/prompt.js";
import { validateMessages, chat, health } from "../server/pio-api.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "  통과" : "  실패"}  ${name}${extra ? ` — ${extra}` : ""}`); if (!ok) failed++; };

console.log("그림 파일");
for (const file of Object.values(SPRITE_FILES)) check(file, fs.existsSync(path.join(root, "assets/pio", file)));
check("어깨 위치 표 16개", ARM_PIVOT.length === 16);

console.log("프롬프트");
check("시스템 프롬프트", PIO_SYSTEM_PROMPT.includes("삐오") && PIO_SYSTEM_PROMPT.includes("[지진 행동 수칙]") && PIO_SYSTEM_PROMPT.includes("[게임 연결 규칙]"));
check("스토리 7단계", DEFAULT_STAGES.length === 7);
check("차례 글 만들기", buildTurn({ stage: DEFAULT_STAGES[1], kind: "child", text: "무서워" }).includes("[어린이가 한 말]"));
check("대답 읽기", parseReply('{"say":"괜찮아","motion":"none","nudges":[]}').say === "괜찮아");

console.log("서버 로직");
check("잘못된 대화 기록 거부", validateMessages([{ role: "assistant", content: "x" }]) !== null);
check("올바른 대화 기록 통과", validateMessages([{ role: "user", content: "안녕" }]) === null);
const noKey = await chat([{ role: "user", content: "안녕" }], {});
check("키가 없으면 503", noKey.status === 503 && noKey.body.code === "no-api-key");
check("상태 응답에 키 값이 없음", !JSON.stringify(health({ ANTHROPIC_API_KEY: "secret-value" })).includes("secret-value"));

console.log(failed ? `\n${failed}개 실패` : "\n모두 통과");
process.exit(failed ? 1 : 0);
