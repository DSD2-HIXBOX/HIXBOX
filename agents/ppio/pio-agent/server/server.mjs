// 삐오 로컬 서버 — 의존성 없이 Node만으로 동작(Node 18 이상).
//   1) /api/pio/* : API 키가 필요한 요청을 대신 처리(키는 .env 또는 환경변수에서 읽음)
//   2) 그 밖의 주소: 이 폴더의 파일을 그대로 내줌(데모 페이지를 열어 보기 위한 용도)
// 실행: npm start  →  http://localhost:8787
// 실제 배포에서는 정적 파일은 원래 호스팅(예: GitHub Pages)에 두고, /api/pio/* 만 서버(서버리스 함수 등)에 올리면 됨.

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chat, synthesizeSpeech, health } from "./pio-api.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// .env 읽기(이미 설정된 환경변수는 덮어쓰지 않음)
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith("#")) continue;
    const value = m[2].replace(/^(['"])(.*)\1$/, "$2");
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}
loadEnvFile(path.join(ROOT, ".env"));

const PORT = Number(process.env.PORT) || 8787;
const ALLOWED_ORIGINS = (process.env.PIO_ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
const RATE_PER_MIN = Number(process.env.PIO_RATE_LIMIT_PER_MIN) || 30;

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".md": "text/markdown; charset=utf-8",
  ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon"
};

// 같은 주소에서 너무 자주 부르지 못하게 함(1분 단위)
const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > RATE_PER_MIN;
}

function corsHeaders(req) {
  const origin = req.headers.origin;
  if (!origin || !(ALLOWED_ORIGINS.includes("*") || ALLOWED_ORIGINS.includes(origin))) return {};
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes("*") ? "*" : origin,
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}
function sendJson(req, res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...corsHeaders(req) });
  res.end(JSON.stringify(body));
}
function readJson(req, limit = 100000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > limit) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch (e) { reject(e); } });
    req.on("error", reject);
  });
}

async function handleApi(req, res, pathname) {
  if (req.method === "OPTIONS") { res.writeHead(204, corsHeaders(req)); res.end(); return; }
  if (pathname === "/api/pio/health" && req.method === "GET") { sendJson(req, res, 200, health()); return; }
  if (req.method !== "POST") { sendJson(req, res, 405, { error: "POST만 받음" }); return; }
  if (tooMany(req.socket.remoteAddress || "?")) { sendJson(req, res, 429, { error: "요청이 너무 많음. 잠시 뒤에 다시 시도", code: "rate-limited" }); return; }

  let body;
  try { body = await readJson(req); } catch (e) { sendJson(req, res, 400, { error: "요청 본문을 읽지 못함", code: "bad-request" }); return; }

  if (pathname === "/api/pio/chat") {
    const out = await chat(body.messages);
    sendJson(req, res, out.status, out.body);
    return;
  }
  if (pathname === "/api/pio/tts") {
    const text = typeof body.text === "string" ? body.text.trim().slice(0, 300) : "";
    if (!text) { sendJson(req, res, 400, { error: "text가 필요함", code: "bad-request" }); return; }
    const out = await synthesizeSpeech(text, { voice: body.voice });
    if (out.audio) {
      res.writeHead(200, { "Content-Type": out.contentType || "audio/mpeg", "Cache-Control": "no-store", ...corsHeaders(req) });
      res.end(Buffer.from(out.audio));
    } else {
      sendJson(req, res, out.status, out.body);
    }
    return;
  }
  sendJson(req, res, 404, { error: "없는 주소" });
}

function serveStatic(req, res, pathname) {
  const rel = pathname === "/" ? "/demo/index.html" : decodeURIComponent(pathname);
  const file = path.normalize(path.join(ROOT, rel));
  const blocked = !file.startsWith(ROOT + path.sep)          // 폴더 밖으로 나가는 주소
    || path.basename(file).startsWith(".")                   // .env 같은 숨김 파일
    || file.includes(`${path.sep}node_modules${path.sep}`);
  if (blocked || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("찾을 수 없음");
    return;
  }
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
  fs.createReadStream(file).pipe(res);
}

http.createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname.startsWith("/api/pio/")) {
    handleApi(req, res, pathname).catch((e) => { console.error("[pio] 서버 오류", e); sendJson(req, res, 500, { error: "서버 오류" }); });
  } else if (req.method === "GET" || req.method === "HEAD") {
    serveStatic(req, res, pathname);
  } else {
    res.writeHead(405); res.end();
  }
}).listen(PORT, () => {
  const h = health();
  console.log(`삐오 서버: http://localhost:${PORT}`);
  console.log(`  AI(Claude API): ${h.ai ? `사용 가능 (모델 ${h.model})` : "키 없음 — .env에 ANTHROPIC_API_KEY를 넣어야 AI 대화가 됨"}`);
  console.log("  전용 목소리(TTS API): 아직 연결되지 않음 — 브라우저 내장 목소리를 씀");
});
