// 삐오 캐릭터 — 그림을 조립하고 움직임을 담당함(말하기·듣기·AI는 여기 없음).
// 테스트 페이지의 캐릭터 코드를 그대로 옮기고, 밖에서 다루기 쉽게 약속(Promise)과 이벤트를 붙였음.
//
//  제자리(rig)   : 고해상도 정면 몸통 + 분리된 팔. 둥둥 떠다니기 / 인사 / 경고 / 통통 튀기
//  달릴 때(sprite): 16방향 그림 시트. 가는 방향으로 돌아서고, 발과 팔이 박자에 맞춰 움직임
//
//  방향 각도: 0° 정면(아래로) · 90° 화면 왼쪽 · 180° 뒷모습(위로) · 270° 화면 오른쪽

const el = (tag, className, parent) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (parent) parent.append(node);
  return node;
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const cssLength = (v) => (typeof v === "number" ? `${v}px` : String(v));

/**
 * @param {object}   o
 * @param {Element}  o.layer      캐릭터를 넣을 층(.pio-layer)
 * @param {object}   o.sprites    resolveSprites() 결과
 * @param {object}   o.motion     MOTION 수치
 * @param {Function} o.emit       (type, detail) 이벤트 내보내기
 * @param {Function} [o.getFloor] () => ({ top, bottom }) 달릴 수 있는 세로 범위(화면 px). 없으면 화면 전체
 */
export function createPioCharacter({ layer, sprites, motion: M, emit, getFloor }) {
  /* ── 그림 조립 ─────────────────────────────────────────── */
  const root = el("div", "pio-home", layer);
  root.dataset.visible = "false";
  root.dataset.interactive = "false";
  const mover = el("div", "pio-mover", root);
  mover.dataset.mode = "rig";
  mover.setAttribute("aria-label", "삐오");
  const shadowHop = el("span", "pio-shadow-hop", mover);
  const shadow = el("span", "pio-shadow", shadowHop);
  const rig = el("span", "pio-rig", mover);
  const lean = el("span", "pio-lean", rig);
  const hop = el("span", "pio-hop", lean);
  const stride = el("span", "pio-stride", hop);

  const img = (className, src) => {
    const node = el("img", className, stride);
    node.alt = "";
    node.draggable = false;
    node.src = src;
    return node;
  };
  const armL = img("pio-arm pio-arm-l", sprites.armL);
  const armR = img("pio-arm pio-arm-r", sprites.armR);
  img("pio-view", sprites.front);
  const halo = el("span", "pio-halo", stride);
  const flash = img("pio-flash", sprites.front);     // 같은 그림의 경고등 부분만 밝게 겹침

  const spin = el("span", "pio-spin", stride);
  const layerOf = (name, src) => {
    const node = el("span", `pio-spin-layer pio-spin-${name}`, spin);
    node.style.backgroundImage = `url("${src}")`;
    return node;
  };
  const spinLegB = layerOf("leg-b", sprites.spinLegB);
  const spinLegA = layerOf("leg-a", sprites.spinLegA);
  const spinArms = { l: layerOf("arm-l", sprites.spinArmL), r: layerOf("arm-r", sprites.spinArmR) };
  const spinBody = layerOf("body", sprites.spinBody);
  spinArms.o = layerOf("arm-o", sprites.spinArmO);

  /* ── 공통 상태 ─────────────────────────────────────────── */
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const k = calm ? 0.4 : 1;              // 움직임 줄이기 설정이면 폭을 줄임

  let state = "idle";                    // idle | greet | warn | roam(제자리를 떠나 있음)
  let ticket = 0;                        // 늦게 끝난 이전 모션이 상태를 바꾸지 못하게 하는 번호
  let tiltTimer = null;
  let actionAnims = [];
  let bounceAnims = [];
  let endMotion = null;                  // 진행 중인 모션(인사·경고)의 끝을 알리는 함수
  let destroyed = false;

  // 둥둥 떠다니기: 항상 돌아가는 바탕 모션
  const floatOpts = { duration: M.float.halfPeriod, direction: "alternate", iterations: Infinity, easing: "ease-in-out" };
  const floatAnims = [
    rig.animate(
      [{ transform: `translateY(${M.float.low * k}%)` }, { transform: `translateY(${M.float.high * k}%)` }],
      floatOpts),
    shadow.animate(
      [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(0.86)", opacity: 0.6 }],
      floatOpts)
  ];

  function setState(next) {
    if (state === next) return;
    state = next;
    emit("characterstate", { state });
  }
  function stopAction() {
    clearTimeout(tiltTimer);
    actionAnims.forEach((a) => a.cancel());
    actionAnims = [];
  }
  // 모션 하나를 시작하면서, 끝났을 때 풀리는 약속을 돌려줌
  function beginMotion(name) {
    finishMotion(false);
    emit("animationstart", { name });
    return new Promise((resolve) => {
      endMotion = (completed) => {
        endMotion = null;
        emit("animationend", { name, completed });
        resolve({ name, completed });
      };
    });
  }
  function finishMotion(completed) { if (endMotion) endMotion(completed); }

  /* ── 제자리 모션 ───────────────────────────────────────── */
  // 가끔 좌우로 살짝 기울기 (기본 모션일 때만)
  function scheduleTilt() {
    if (calm || destroyed) return;
    const gap = M.tilt.gapMin + Math.random() * (M.tilt.gapMax - M.tilt.gapMin);
    tiltTimer = setTimeout(() => {
      if (state !== "idle") return;
      const a = M.tilt.angle * (Math.random() < 0.5 ? -1 : 1);
      const anim = lean.animate([
        { transform: "rotate(0deg)", easing: "ease-in-out" },
        { transform: `rotate(${a}deg)`, offset: 0.35, easing: "ease-in-out" },
        { transform: `rotate(${a}deg)`, offset: 0.6, easing: "ease-in-out" },
        { transform: "rotate(0deg)" }
      ], { duration: M.tilt.duration });
      actionAnims = [anim];
      anim.finished.then(scheduleTilt, () => {});
    }, gap);
  }

  function idle() {
    ticket++;
    finishMotion(false);
    stopAction();
    floatAnims.forEach((a) => a.play());
    setState("idle");
    scheduleTilt();
    return Promise.resolve({ name: "idle", completed: true });
  }

  // 인사하기: 몸을 좌우로 흔들면서 오른손을 흔들고 기본 모션으로 복귀
  function greet() {
    const my = ++ticket;
    const done = beginMotion("greet");
    stopAction();
    floatAnims.forEach((a) => a.play());
    setState("greet");
    const n = M.greet.angles.length;
    const frames = [{ transform: "translateX(0%) rotate(0deg)", easing: "ease-in-out" }];
    M.greet.angles.forEach((deg, i) => {
      const dx = (deg / Math.abs(deg)) * M.greet.shift;
      frames.push({ transform: `translateX(${dx}%) rotate(${deg}deg)`, offset: (i + 1) / (n + 1), easing: "ease-in-out" });
    });
    frames.push({ transform: "translateX(0%) rotate(0deg)" });
    const anim = lean.animate(frames, { duration: M.greet.duration });

    // 손 흔들기: 팔을 들고(raise) → 위아래 각도를 오가며 흔들고 → 내림(lower)
    const W = M.wave;
    const rot = (deg) => `rotate(${deg}deg)`;
    const armFrames = [{ transform: rot(W.rest), easing: "cubic-bezier(0.3, 0, 0.3, 1.25)" }];
    const stops = W.swings * 2;                    // up, down, up, down … 마지막은 up
    for (let i = 0; i <= stops; i++) {
      armFrames.push({
        transform: rot(i % 2 === 0 ? W.up : W.down),
        offset: W.raise + (1 - W.raise - W.lower) * (i / stops),
        easing: "ease-in-out"
      });
    }
    armFrames.push({ transform: rot(W.rest) });
    const arm = armR.animate(armFrames, { duration: M.greet.duration });

    actionAnims.push(anim, arm);
    anim.finished.then(() => { if (my === ticket) { finishMotion(true); idle(); } }, () => {});
    return done;
  }

  // 경고하기: 몸이 짧게 떨리고 경고등이 깜빡인 뒤 기본 모션으로 복귀
  function warn() {
    const my = ++ticket;
    const done = beginMotion("warn");
    stopAction();
    floatAnims.forEach((a) => a.pause());          // 경고 중에는 제자리에 멈춤
    setState("warn");
    const s = M.warn.shake;
    const shake = lean.animate(
      [0, -s, s, -s * 0.85, s * 0.85, -s * 0.55, s * 0.55, 0].map((x) => ({ transform: `translateX(${x}%)` })),
      { duration: M.warn.shakeDuration, easing: "linear" });
    const blinkFrames = [
      { opacity: 0, easing: "ease-out" },
      { opacity: 1, offset: 0.18 },
      { opacity: 1, offset: 0.5, easing: "ease-in" },
      { opacity: 0, offset: 0.72 },
      { opacity: 0 }
    ];
    const blinkOpts = { duration: M.warn.blinkPeriod, iterations: M.warn.blinks };
    const blink = flash.animate(blinkFrames, blinkOpts);
    const glow = halo.animate(blinkFrames, blinkOpts);
    actionAnims.push(shake, blink, glow);
    blink.finished.then(() => { if (my === ticket) { finishMotion(true); idle(); } }, () => {});
    return done;
  }

  // 통통 튀기 (어떤 모션 중이든 겹쳐서 실행)
  function bounce() {
    bounceAnims.forEach((a) => a.cancel());
    const q = M.bounce.squash * (calm ? 0.5 : 1);
    const h = M.bounce.height * k, h2 = M.bounce.secondHeight * k;
    const up = "cubic-bezier(0.2, 0.7, 0.4, 1)", down = "cubic-bezier(0.6, 0, 0.85, 0.4)";
    const body = hop.animate([
      { transform: "translateY(0%) scale(1, 1)", easing: "ease-out" },
      { transform: `translateY(0%) scale(${1 + q}, ${1 - q})`, offset: 0.12, easing: up },
      { transform: `translateY(${-h}%) scale(${1 - q * 0.6}, ${1 + q * 0.7})`, offset: 0.38, easing: down },
      { transform: `translateY(0%) scale(${1 + q * 0.85}, ${1 - q * 0.85})`, offset: 0.58, easing: up },
      { transform: `translateY(${-h2}%) scale(${1 - q * 0.25}, ${1 + q * 0.3})`, offset: 0.74, easing: down },
      { transform: `translateY(0%) scale(${1 + q * 0.3}, ${1 - q * 0.3})`, offset: 0.88, easing: "ease-out" },
      { transform: "translateY(0%) scale(1, 1)" }
    ], { duration: M.bounce.duration });
    const ground = shadowHop.animate([
      { transform: "scale(1)", opacity: 1, easing: "ease-out" },
      { transform: "scale(1.08)", opacity: 1, offset: 0.12, easing: up },
      { transform: "scale(0.62)", opacity: 0.55, offset: 0.38, easing: down },
      { transform: "scale(1.07)", opacity: 1, offset: 0.58, easing: up },
      { transform: "scale(0.85)", opacity: 0.8, offset: 0.74, easing: down },
      { transform: "scale(1.02)", opacity: 1, offset: 0.88, easing: "ease-out" },
      { transform: "scale(1)", opacity: 1 }
    ], { duration: M.bounce.duration });
    bounceAnims = [body, ground];
    emit("animationstart", { name: "bounce" });
    return body.finished.then(
      () => { emit("animationend", { name: "bounce", completed: true }); return { name: "bounce", completed: true }; },
      () => { emit("animationend", { name: "bounce", completed: false }); return { name: "bounce", completed: false }; });
  }

  /* ── 달려가기 ──────────────────────────────────────────────
     위치는 '제자리의 발바닥'에서 얼마나 떨어졌는지(px)로 기억함.
     화면 위쪽일수록 멀리 있는 것처럼 작게, 아래쪽일수록 크게 그림.          */
  const R = M.run;
  const STEP = 360 / 16;                 // 그림 한 장이 맡는 각도(22.5°)
  const pos = { x: 0, y: 0 };            // 현재 위치(제자리 기준)
  let dest = { x: 0, y: 0, home: true }; // 목적지
  let speed = 0, scale = 1, phase = 0;
  let heading = 0, wantHeading = 0;      // 지금 보는 방향, 봐야 할 방향
  let mode = "rig";
  let moving = false, rafId = 0, lastT = 0;
  let afterHome = null;                  // 제자리에 돌아온 뒤 할 일 { run, cancel }
  let arrival = null;                    // 도착을 기다리는 약속을 푸는 함수

  function setMode(next) {
    mode = next;
    mover.dataset.mode = next;
  }
  function showHeading() {
    const index = Math.round(heading / STEP) % 16;
    const x = `${(index / 15) * 100}%`;
    spinBody.style.backgroundPositionX = x;
    spinLegA.style.backgroundPositionX = x;
    spinLegB.style.backgroundPositionX = x;
    for (const key of ["o", "l", "r"]) {
      const pivot = sprites.armPivot[index][key];           // 이 방향 그림에서의 어깨 위치
      spinArms[key].style.backgroundPositionX = x;
      if (pivot) spinArms[key].style.transformOrigin = `${pivot[0]}% ${pivot[1]}%`;
    }
  }

  function geometry() {
    const r = root.getBoundingClientRect();
    const H = r.height, W = r.width;
    const home = { x: r.left + W / 2, y: r.top + H * 0.984 };
    const floor = (getFloor && getFloor()) || {};
    const yMin = Math.max(R.farScale * H + 10, floor.top ?? 0);   // 머리가 화면 위로 나가지 않는 한계
    const yMax = Math.max(yMin + 1, Math.min(floor.bottom ?? Infinity, window.innerHeight - 8));
    return { H, W, home, yMin, yMax };
  }
  function depthScale(g, feetY) {
    const t = clamp((feetY - g.yMin) / (g.yMax - g.yMin), 0, 1);
    return R.farScale + (R.nearScale - R.farScale) * t;
  }
  function settleArrival(arrived) {
    if (!arrival) return;
    const done = arrival;
    arrival = null;
    done(arrived);
  }

  function travel(next, then) {
    ticket++;
    finishMotion(false);
    stopAction();
    if (afterHome) afterHome.cancel();
    settleArrival(false);                          // 가던 길을 바꾸면 이전 약속은 '도착 못 함'으로 끝냄
    floatAnims.forEach((a) => a.pause());
    dest = next;
    afterHome = then || null;
    moving = true;
    setState("roam");
    const dx = dest.x - pos.x, dy = dest.y - pos.y;
    if (Math.hypot(dx, dy) >= 12) wantHeading = (Math.atan2(-dx, dy) * 180 / Math.PI + 360) % 360;
    emit("movestart", { home: !!dest.home });
    const promise = new Promise((resolve) => { arrival = (arrived) => resolve({ arrived, home: !!next.home }); });
    if (!rafId) { lastT = performance.now(); rafId = requestAnimationFrame(frame); }
    return promise;
  }

  function clampTarget(clientX, clientY) {
    const g = geometry();
    const y = clamp(clientY, g.yMin, g.yMax);
    const half = depthScale(g, y) * g.W * 0.42;
    const x = clamp(clientX, half + 6, window.innerWidth - half - 6);
    return { g, x, y };
  }
  // 화면의 (clientX, clientY)로 달려감. 발바닥이 그 점에 오도록 감
  function runTo(clientX, clientY) {
    const { g, x, y } = clampTarget(clientX, clientY);
    return travel({ x: x - g.home.x, y: y - g.home.y, home: false });
  }
  function goHome(then) {
    return travel({ x: 0, y: 0, home: true }, then);
  }

  function frame(now) {
    if (destroyed) return;
    const dt = clamp((now - lastT) / 1000, 0, 0.05);   // 첫 프레임에서 음수가 되지 않게
    lastT = now;
    const g = geometry();
    const dx = dest.x - pos.x, dy = dest.y - pos.y;
    const dist = Math.hypot(dx, dy);
    const depth = depthScale(g, g.home.y + pos.y);
    const vmax = R.speed * g.H * depth;

    // 이동: 부드럽게 출발하고 목적지 앞에서 줄임
    if (moving) {
      const acc = vmax / R.accelTime;
      const want = Math.min(vmax, Math.sqrt(2 * acc * dist));
      speed += clamp(want - speed, -acc * 2 * dt, acc * dt);
      const step = Math.min(dist, speed * dt);
      if (dist > 0.5) {
        pos.x += (dx / dist) * step;
        pos.y += (dy / dist) * step;
        phase += (step / (R.stepLength * g.H * depth)) * Math.PI;
      } else {
        pos.x = dest.x; pos.y = dest.y; speed = 0;
        moving = false;
        wantHeading = 0;                               // 도착하면 정면으로 돌아섬
      }
    }

    // 그림 바꾸기: 충분히 작아지면 16방향 그림으로
    if (mode === "rig" && moving && scale < R.swapScale) { heading = 0; setMode("sprite"); }

    // 방향 돌리기: 16방향 그림을 차례로 넘김(가까운 쪽으로 돌고, 다 돌아갈수록 천천히)
    let turning = false;
    if (mode === "sprite") {
      const diff = ((wantHeading - heading + 540) % 360) - 180;
      if (Math.abs(diff) > 0.5) {
        const rate = clamp(Math.abs(diff) * 9, R.turnSlow, R.turnFast);
        heading = (heading + clamp(diff, -rate * dt, rate * dt) + 360) % 360;
        turning = true;
      } else {
        heading = wantHeading;
      }
      showHeading();
      // 제자리에 도착해 정면을 봤으면 고해상도 그림으로 되돌림
      if (!moving && !turning && dest.home) setMode("rig");
    }

    // 크기: 달릴 때는 멀고 가까움에 맞추고, 제자리에 돌아와 선 뒤에 원래 크기로 커짐
    const atHome = dest.home && !moving && mode === "rig";
    const targetScale = atHome ? 1 : depth;
    scale += (targetScale - scale) * (1 - Math.exp(-dt / (atHome ? 0.11 : 0.14)));

    // 걸음: 두 발을 번갈아 들고, 든 발은 가는 쪽으로 내딛음. 멈추면 자연스럽게 제자리로
    const power = vmax > 0 ? clamp(speed / vmax, 0, 1) : 0;
    const side = mode === "sprite" ? -Math.sin(heading * Math.PI / 180) : 0;   // 왼쪽 -1 ~ 오른쪽 +1
    const beat = Math.sin(phase);                           // +면 A발, -면 B발을 드는 구간
    const liftA = Math.max(0, beat) * R.legLift * k * power;
    const liftB = Math.max(0, -beat) * R.legLift * k * power;
    const reach = side * R.legReach * k * power * Math.cos(phase);

    mover.style.transform = `translate(${pos.x.toFixed(2)}px, ${pos.y.toFixed(2)}px) scale(${scale.toFixed(4)})`;
    stride.style.transform = `rotate(${(side * R.lean * power).toFixed(2)}deg)`;
    spinLegA.style.transform = `translate(${(-reach).toFixed(2)}%, ${(-liftA).toFixed(2)}%)`;
    spinLegB.style.transform = `translate(${reach.toFixed(2)}%, ${(-liftB).toFixed(2)}%)`;
    const bob = `translateY(${(-R.bob * k * power * Math.abs(beat)).toFixed(2)}%)`;
    // 팔: 옆으로 달릴 때는 발과 반대 박자로 앞뒤로, 정면·뒷모습일 때는 좌우로 살짝
    const armAngle = (-Math.cos(phase) * side * R.armSwing + beat * (1 - Math.abs(side)) * R.armFlap) * k * power;
    spinBody.style.transform = bob;
    for (const key of ["o", "l", "r"]) spinArms[key].style.transform = `${bob} rotate(${armAngle.toFixed(2)}deg)`;

    const settled = !moving && !turning && Math.abs(targetScale - scale) < 0.003 && (!dest.home || mode === "rig");
    if (!settled) { rafId = requestAnimationFrame(frame); return; }

    // 도착
    rafId = 0;
    phase = 0;
    scale = targetScale;
    [stride, spinBody, spinLegA, spinLegB, spinArms.o, spinArms.l, spinArms.r].forEach((node) => { node.style.transform = ""; });
    emit("arrive", { home: !!dest.home });
    settleArrival(true);
    if (dest.home) {
      mover.style.transform = "";
      const then = afterHome;
      afterHome = null;
      if (then) then.run(); else idle();
    } else {
      mover.style.transform = `translate(${pos.x.toFixed(2)}px, ${pos.y.toFixed(2)}px) scale(${scale.toFixed(4)})`;
      floatAnims.forEach((a) => a.play());                 // 도착한 자리에서 둥둥
    }
  }

  // 제자리·기본 자세로 즉시 되돌림(움직임 없이)
  function resetToHome() {
    ticket++;
    finishMotion(false);
    stopAction();
    if (afterHome) { afterHome.cancel(); afterHome = null; }
    settleArrival(false);
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    pos.x = 0; pos.y = 0;
    dest = { x: 0, y: 0, home: true };
    speed = 0; scale = 1; phase = 0; heading = 0; wantHeading = 0; moving = false;
    setMode("rig");
    [mover, stride, spinBody, spinLegA, spinLegB, spinArms.o, spinArms.l, spinArms.r].forEach((node) => { node.style.transform = ""; });
    floatAnims.forEach((a) => a.play());
    setState("idle");
    scheduleTilt();
  }

  // 화면의 한 점에 작은 모습으로 바로 세움(그 자리에서 등장시키고 싶을 때)
  function placeAt(clientX, clientY) {
    resetToHome();
    clearTimeout(tiltTimer);
    const { g, x, y } = clampTarget(clientX, clientY);
    pos.x = x - g.home.x; pos.y = y - g.home.y;
    dest = { x: pos.x, y: pos.y, home: false };
    scale = depthScale(g, y);
    setMode("sprite");
    showHeading();
    mover.style.transform = `translate(${pos.x.toFixed(2)}px, ${pos.y.toFixed(2)}px) scale(${scale.toFixed(4)})`;
    setState("roam");
  }

  // 창 크기가 바뀌면 화면 밖으로 나가지 않게 다시 자리 잡음
  const onResize = () => {
    if (state !== "roam" || dest.home) return;
    const g = geometry();
    runTo(g.home.x + dest.x, g.home.y + dest.y);
  };
  window.addEventListener("resize", onResize);

  /* ── 나타나기·사라지기 ─────────────────────────────────── */
  let showAnim = null;
  function show({ animate = true } = {}) {
    if (showAnim) showAnim.cancel();
    root.dataset.visible = "true";
    if (!animate || calm) return Promise.resolve();
    showAnim = root.animate(
      [{ opacity: 0, scale: M.enter.fromScale }, { opacity: 1, scale: 1 }],
      { duration: M.enter.duration, easing: "cubic-bezier(0.2, 0.9, 0.3, 1.2)" });
    return showAnim.finished.catch(() => {});
  }
  function hide({ animate = true } = {}) {
    if (showAnim) showAnim.cancel();
    const finish = () => { root.dataset.visible = "false"; resetToHome(); };
    if (!animate || calm || root.dataset.visible !== "true") { finish(); return Promise.resolve(); }
    showAnim = root.animate(
      [{ opacity: 1, scale: 1 }, { opacity: 0, scale: M.exit.toScale }],
      { duration: M.exit.duration, easing: "ease-in" });
    return showAnim.finished.then(finish, () => {});
  }

  /* ── 캐릭터를 직접 눌렀을 때 ───────────────────────────── */
  const onPoke = () => { emit("poke", {}); bounce(); };
  const onKey = (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPoke(); }
  };
  mover.addEventListener("click", onPoke);
  mover.addEventListener("keydown", onKey);
  function setInteractive(on) {
    root.dataset.interactive = String(!!on);
    if (on) { mover.setAttribute("role", "button"); mover.tabIndex = 0; }
    else { mover.removeAttribute("role"); mover.removeAttribute("tabindex"); }
  }

  const motions = { idle, greet, warn };
  scheduleTilt();

  return {
    root,
    mover,
    /** 모션 실행. 제자리를 떠나 있으면 먼저 달려서 돌아온 뒤 실행함. 끝나면 { name, completed } */
    play(name) {
      if (name === "bounce") return bounce();
      if (!motions[name]) return Promise.reject(new Error(`없는 모션: ${name}`));
      if (state !== "roam") return motions[name]();
      return new Promise((resolve) => {
        goHome({
          run: () => resolve(motions[name]()),
          cancel: () => resolve({ name, completed: false })
        });
      });
    },
    bounce,
    runTo,
    goHome: () => goHome(),
    placeAt,
    resetToHome,
    show,
    hide,
    setInteractive,
    /** 제자리 위치·크기 바꾸기. x·y는 화면 기준(숫자는 px, "50%" 같은 문자열도 됨) */
    setHome({ x, y, size } = {}) {
      if (x !== undefined) layer.style.setProperty("--pio-x", cssLength(x));
      if (y !== undefined) layer.style.setProperty("--pio-y", cssLength(y));
      if (size !== undefined) layer.style.setProperty("--pio-size", cssLength(size));
    },
    get state() { return state; },
    get visible() { return root.dataset.visible === "true"; },
    get moving() { return moving; },
    /** 지금 발바닥이 있는 화면 좌표 */
    get position() {
      const g = geometry();
      return { x: g.home.x + pos.x, y: g.home.y + pos.y };
    },
    contains: (node) => mover.contains(node),
    destroy() {
      destroyed = true;
      clearTimeout(tiltTimer);
      if (rafId) cancelAnimationFrame(rafId);
      finishMotion(false);
      settleArrival(false);
      [...floatAnims, ...actionAnims, ...bounceAnims].forEach((a) => a.cancel());
      if (showAnim) showAnim.cancel();
      window.removeEventListener("resize", onResize);
      mover.removeEventListener("click", onPoke);
      mover.removeEventListener("keydown", onKey);
      root.remove();
    }
  };
}
