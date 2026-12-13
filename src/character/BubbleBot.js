// BubbleBot character, ported from the standalone 버블봇 3D page (bubblebot.html).
// Only the character is kept: water body with waves, face screen with blink and glow,
// water-drop badge, glowing ears, glass bubble with rim and highlight, and
// the floating motion. The page's own renderer, scene background, camera, lights,
// OrbitControls and GLB export are intentionally left out; the host scene supplies those.
import * as T from 'three';
import { createBubbleBotNavigation } from './BubbleBotNavigation.js';

// Placement in metres, relative to the viewer when the bot appears.
export const BUBBLE_BOT = Object.freeze({
  scale: .22,       // model radius 1 → 22 cm bubble
  forward: 1.25,    // in front of the viewer
  right: .55,       // to the viewer's right
  aboveEye: .1,     // a little above eye height
  clearance: .35,   // keep this far in front of a wall that blocks the spot
  minDistance: .6,
  enterSeconds: .5, // pop-in when it appears
  followRate: 3,    // how quickly it glides to its spot while following
  turnRate: 6,      // how quickly it turns to face the viewer
  spotInterval: .15,
});

const R = 1.0;

// Projects a plane onto the sphere surface.
function sphericalPatch(w, h, yOff, radius, segX = 90, segY = 60) {
  const g = new T.PlaneGeometry(w, h, segX, segY);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + yOff;
    const z = Math.sqrt(Math.max(radius * radius - x * x - y * y, 0.0001));
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

// ---------- 1. Water (light-blue gradient + gentle waves) ----------
function buildWater(bot) {
  const WATER_R = R * 0.95;
  const geo = new T.SphereGeometry(WATER_R, 120, 80);
  const base = geo.attributes.position.array.slice();
  const level = -0.44;
  const waveH = (x, z, t) => level + 0.065 * Math.sin(x * 2.6 + t * 1.3) + 0.025 * Math.sin(z * 2.4 - t * 0.9);

  const cnt = geo.attributes.position.count;
  const col = new Float32Array(cnt * 3);
  const deep = new T.Color(0x1d9cff), mid = new T.Color(0x4cc6ff), top = new T.Color(0xd2f4ff);
  const c = new T.Color();
  for (let i = 0; i < cnt; i++) {
    const y = base[i * 3 + 1];
    if (y > level + 0.07) c.copy(top);
    else c.copy(deep).lerp(mid, T.MathUtils.clamp((y + WATER_R) / (WATER_R + level), 0, 1));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new T.BufferAttribute(col, 3));

  const water = new T.Mesh(geo, new T.MeshPhysicalMaterial({
    vertexColors: true, emissive: 0x2fb2ff, emissiveIntensity: 0.3,
    roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.7,
  }));
  water.name = 'Water';
  bot.add(water);

  return t => {
    const p = geo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const x = base[i], y = base[i + 1], z = base[i + 2];
      const h = waveH(x, z, t);
      if (y <= h) { p[i] = x; p[i + 1] = y; p[i + 2] = z; continue; }
      // Points pushed up to the surface stay inside the sphere's cross-section at that height.
      const maxR = Math.sqrt(Math.max(WATER_R * WATER_R - h * h, 0));
      const r = Math.hypot(x, z), k = r > maxR ? maxR / r : 1;
      p[i] = x * k; p[i + 1] = h; p[i + 2] = z * k;
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  };
}

// ---------- 2. Face (navy screen, thin white rim, drop tab, glowing eyes and mouth) ----------
function buildFace(bot) {
  const F_X0 = -0.86, F_X1 = 0.86, F_Y0 = -0.46, F_Y1 = 0.64;
  const F_W = F_X1 - F_X0, F_H = F_Y1 - F_Y0, F_YC = (F_Y0 + F_Y1) / 2;
  const PPU = 900;
  const TEX_W = Math.round(F_W * PPU), TEX_H = Math.round(F_H * PPU);
  const tx = x => (x - F_X0) * PPU, ty = y => (F_Y1 - y) * PPU, tl = v => v * PPU;

  const HALF = [
    [[0.05, 0.368], [0.09, 0.368], [0.125, 0.368]],
    [[0.165, 0.368], [0.17, 0.447], [0.23, 0.447]],
    [[0.36, 0.45], [0.44, 0.445], [0.52, 0.425]],
    [[0.71, 0.385], [0.785, 0.22], [0.785, 0.04]],
    [[0.785, -0.16], [0.71, -0.335], [0.48, -0.358]],
    [[0.30, -0.372], [0.14, -0.368], [0.0, -0.368]],
  ];
  const SCREEN_TOP = [0, 0.368];
  function screenPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(tx(SCREEN_TOP[0]), ty(SCREEN_TOP[1]));
    for (const [a, b, e] of HALF) ctx.bezierCurveTo(tx(a[0]), ty(a[1]), tx(b[0]), ty(b[1]), tx(e[0]), ty(e[1]));
    const pts = [SCREEN_TOP, ...HALF.map(h => h[2])];
    for (let i = HALF.length - 1; i >= 0; i--) {
      const [a, b] = HALF[i], e = pts[i];
      ctx.bezierCurveTo(tx(-b[0]), ty(b[1]), tx(-a[0]), ty(a[1]), tx(-e[0]), ty(e[1]));
    }
    ctx.closePath();
  }
  function tabPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(tx(-0.36), ty(0.44));
    ctx.lineTo(tx(-0.36), ty(0.505));
    ctx.bezierCurveTo(tx(-0.25), ty(0.508), tx(-0.23), ty(0.6), tx(0), ty(0.6));
    ctx.bezierCurveTo(tx(0.23), ty(0.6), tx(0.25), ty(0.508), tx(0.36), ty(0.505));
    ctx.lineTo(tx(0.36), ty(0.44));
    ctx.closePath();
  }
  const RIM = 0.06;

  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = TEX_W; faceCanvas.height = TEX_H;
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = TEX_W; glowCanvas.height = TEX_H;

  const EYE_X = 0.32, EYE_Y = 0.092, EYE_RX = 0.0814, EYE_RY = 0.1656;
  const MOUTH_Y = -0.0107, MOUTH_R = 0.1059, MOUTH_LW = 0.0271;
  // Talking mouth: the smile's lower edge drops and its upper edge flattens, so the same
  // smile curve opens into a filled mouth. mouth = 0 is exactly the original smile stroke.
  const MOUTH_A0 = Math.PI * 0.22, MOUTH_A1 = Math.PI * 0.78, MOUTH_DROP = 0.085, MOUTH_LIFT = 0.03;
  function mouthPath(ctx, mouth, concern) {
    const steps = 24, edge = Math.sin(MOUTH_A0), cx = tx(0), cy = ty(MOUTH_Y), r = tl(MOUTH_R);
    const point = (i, sign) => {
      const a = MOUTH_A0 + (MOUTH_A1 - MOUTH_A0) * i / steps;
      const depth = (Math.sin(a) - edge) / (1 - edge); // 0 at the corners, 1 in the middle
      // Raise the centre relative to both corners. In the worried pose most
      // speech opening comes from the upper lip so the lower lip stays downturned.
      const curve = r * Math.sin(a) - tl(0.072) * concern * depth;
      const lip = sign > 0 ? MOUTH_DROP - 0.068 * concern : -MOUTH_LIFT - 0.04 * concern;
      const y = cy + curve + tl(lip) * mouth * depth;
      return [cx + r * Math.cos(a), y];
    };
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) ctx.lineTo(...point(i, 1));
    for (let i = steps; i >= 0; i--) ctx.lineTo(...point(i, -1));
    ctx.closePath();
  }
  function drawFeatures(ctx, blink, glow, mouth, concern) {
    ctx.save();
    ctx.shadowColor = '#2fe0ff';
    ctx.shadowBlur = tl(glow ? 0.068 : 0.049);
    ctx.fillStyle = glow ? '#8ff7ff' : '#c8fbff';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(tx(s * EYE_X), ty(EYE_Y), tl(EYE_RX), Math.max(tl(EYE_RY * blink), 7), 0, 0, Math.PI * 2);
      ctx.fill(); ctx.fill();
    }
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = tl(MOUTH_LW);
    ctx.lineCap = 'round';
    if (concern > 0) {
      ctx.save();
      ctx.globalAlpha = concern;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(tx(s * (EYE_X - 0.078)), ty(0.295 + 0.027 * concern));
        ctx.quadraticCurveTo(tx(s * EYE_X), ty(0.315), tx(s * (EYE_X + 0.074)), ty(0.281));
        ctx.stroke();
      }
      ctx.restore();
    }
    if (mouth > 0.01 || concern > 0) {
      ctx.lineJoin = 'round';
      mouthPath(ctx, mouth, concern);
      ctx.fill(); ctx.stroke(); ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(tx(0), ty(MOUTH_Y), tl(MOUTH_R), MOUTH_A0, MOUTH_A1);
      ctx.stroke(); ctx.stroke();
    }
    ctx.restore();
  }
  function drawRim(c, glow) {
    c.save();
    c.lineJoin = 'round';
    const g = c.createLinearGradient(0, ty(0.6), 0, ty(-0.43));
    g.addColorStop(0, glow ? '#59636d' : '#ffffff');
    g.addColorStop(0.6, glow ? '#4a545e' : '#f4f9fd');
    g.addColorStop(1, glow ? '#3a444e' : '#dcebf6');
    c.fillStyle = g; c.strokeStyle = g;
    tabPath(c); c.fill();
    c.lineWidth = tl(RIM * 2);
    screenPath(c); c.stroke();
    c.restore();
    if (!glow) {
      c.save();
      c.shadowColor = 'rgba(90,130,170,0.6)';
      c.shadowBlur = tl(0.02);
      c.lineWidth = tl(0.022);
      c.strokeStyle = 'rgba(150,180,205,0.7)';
      screenPath(c); c.stroke();
      c.restore();
    }
  }
  function drawFace(blink = 1, mouth = 0, concern = 0) {
    let c = faceCanvas.getContext('2d');
    c.clearRect(0, 0, TEX_W, TEX_H);
    drawRim(c, false);
    screenPath(c);
    const scr = c.createLinearGradient(0, ty(0.45), 0, ty(-0.37));
    scr.addColorStop(0, '#13274a'); scr.addColorStop(1, '#0a1733');
    c.fillStyle = scr; c.fill();
    c.save(); screenPath(c); c.clip();
    const sh = c.createLinearGradient(0, ty(0.45), 0, ty(0.15));
    sh.addColorStop(0, 'rgba(120,170,230,0.08)'); sh.addColorStop(1, 'rgba(120,170,230,0)');
    c.fillStyle = sh; c.fillRect(0, 0, TEX_W, TEX_H);
    c.restore();
    drawFeatures(c, blink, false, mouth, concern);

    c = glowCanvas.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, TEX_W, TEX_H);
    drawRim(c, true);
    screenPath(c); c.fillStyle = '#000'; c.fill();
    drawFeatures(c, blink, true, mouth, concern);
  }
  drawFace(1);

  const faceTex = new T.CanvasTexture(faceCanvas);
  faceTex.colorSpace = T.SRGBColorSpace;
  faceTex.anisotropy = 8;
  const glowTex = new T.CanvasTexture(glowCanvas);
  glowTex.colorSpace = T.SRGBColorSpace;

  const face = new T.Mesh(
    sphericalPatch(F_W, F_H, F_YC, R * 0.958, 120, 80),
    new T.MeshPhysicalMaterial({
      map: faceTex, emissiveMap: glowTex, emissive: 0xffffff, emissiveIntensity: 1.9,
      alphaTest: 0.03, transparent: true, depthWrite: false, roughness: 0.85, envMapIntensity: 0.04,
    })
  );
  face.name = 'Face';
  face.renderOrder = 6;
  bot.add(face);

  return {
    face,
    // Redraws the face with the current eye openness and mouth openness.
    draw(blink, mouth, concern) { drawFace(blink, mouth, concern); faceTex.needsUpdate = true; glowTex.needsUpdate = true; },
  };
}

// ---------- 3. Water-drop badge ----------
function buildDrop(bot) {
  const dropGroup = new T.Group();
  dropGroup.name = 'DropGroup';
  const DW = 0.165, DH = 0.2;
  const outlinePts = [];
  for (let i = 0; i < 96; i++) {
    const t = (i / 96) * Math.PI * 2;
    outlinePts.push(new T.Vector2(Math.sin(t) * Math.pow(Math.abs(Math.sin(t / 2)), 1.15) * DW, Math.cos(t) * DH));
  }
  const shape = new T.Shape(outlinePts);
  const geo = new T.ExtrudeGeometry(shape, {
    depth: 0.03, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 5, curveSegments: 48,
  });
  geo.translate(0, 0, -0.015);

  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const m = 0.012;
  const X0 = -DW - m, Y0 = -DH - m, W = 2 * (DW + m), H = 2 * (DH + m);
  const px = x => (x - X0) / W * S, py = y => (1 - (y - Y0) / H) * S;
  const dropPath = (k, dy = 0) => {
    g.beginPath();
    outlinePts.forEach((p, i) => {
      const x = px(p.x * k), y = py(p.y * k + dy);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    });
    g.closePath();
  };
  g.fillStyle = '#7febff'; g.fillRect(0, 0, S, S);
  dropPath(1.0);
  const rim = g.createLinearGradient(0, 0, S, S);
  rim.addColorStop(0, '#e6feff'); rim.addColorStop(0.5, '#a8f4ff'); rim.addColorStop(1, '#5fe4ff');
  g.fillStyle = rim; g.fill();
  dropPath(0.7, -0.024);
  const inner = g.createLinearGradient(0, py(0.12), 0, py(-0.17));
  inner.addColorStop(0, '#12b9ec'); inner.addColorStop(1, '#3fd6ff');
  g.fillStyle = inner; g.fill();
  g.lineWidth = 7; g.strokeStyle = '#0794c9';
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.beginPath(); g.ellipse(px(-0.045), py(-0.035), 11, 34, 0.3, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(px(-0.02), py(0.045), 6, 6, 0, 0, Math.PI * 2); g.fill();

  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.repeat.set(1 / W, 1 / H);
  tex.offset.set(-X0 / W, -Y0 / H);

  const capMat = new T.MeshStandardMaterial({
    map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.25,
    roughness: 0.25, envMapIntensity: 0.25, transparent: true,
  });
  const sideMat = new T.MeshPhysicalMaterial({
    color: 0x6fecff, emissive: 0x18d0ff, emissiveIntensity: 0.8, roughness: 0.1, clearcoat: 1, transparent: true,
  });
  const drop = new T.Mesh(geo, [capMat, sideMat]);
  drop.name = 'Drop';
  drop.renderOrder = 8;
  dropGroup.add(drop);

  // Cyan glow spreading around the drop.
  const GS = 512, gc = document.createElement('canvas');
  gc.width = gc.height = GS;
  const gx = gc.getContext('2d');
  const GW = DW * 4.2, GH = DH * 3.4;
  gx.translate(GS / 2, GS / 2);
  gx.scale(GS / GW, GS / GH);
  gx.shadowColor = '#00ccff';
  gx.shadowBlur = 40;
  gx.fillStyle = '#29d6ff';
  gx.beginPath();
  outlinePts.forEach((pt, i) => i ? gx.lineTo(pt.x, -pt.y) : gx.moveTo(pt.x, -pt.y));
  gx.closePath();
  for (let k = 0; k < 4; k++) gx.fill();
  const gtex = new T.CanvasTexture(gc);
  gtex.colorSpace = T.SRGBColorSpace;
  const glow = new T.Mesh(new T.PlaneGeometry(GW, GH),
    new T.MeshBasicMaterial({ map: gtex, transparent: true, depthWrite: false, toneMapped: false }));
  glow.position.z = -0.035;
  glow.renderOrder = 7;
  dropGroup.add(glow);

  dropGroup.position.set(0, 0.625, 0.745);
  dropGroup.rotation.x = -0.5;
  bot.add(dropGroup);
  return dropGroup;
}

// ---------- 4. Ears (white domes with an inset glowing ring) ----------
function makeEar(side) {
  const ear = new T.Group();
  const er = 0.31, flat = 0.62;

  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const cx = S / 2, px = r => r * S / 2;
  const glowCv = document.createElement('canvas');
  glowCv.width = glowCv.height = S;
  const gg = glowCv.getContext('2d');
  gg.fillStyle = '#000'; gg.fillRect(0, 0, S, S);

  g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);
  for (const [ctx, isGlow] of [[g, false], [gg, true]]) {
    if (!isGlow) {
      ctx.strokeStyle = 'rgba(120,170,200,0.45)';
      ctx.lineWidth = px(0.2);
      ctx.beginPath(); ctx.arc(cx, cx, px(0.6), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.save();
    ctx.shadowColor = '#18d6ff';
    ctx.shadowBlur = isGlow ? 30 : 18;
    ctx.strokeStyle = isGlow ? '#4ff0ff' : '#2fe0ff';
    ctx.lineWidth = px(0.13);
    ctx.beginPath(); ctx.arc(cx, cx, px(0.6), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    const grd = ctx.createRadialGradient(cx, cx, 0, cx, cx, px(0.44));
    grd.addColorStop(0, isGlow ? '#cffaff' : '#f4feff');
    grd.addColorStop(0.6, isGlow ? '#5fe6ff' : '#a6f2ff');
    grd.addColorStop(1, isGlow ? '#1bc8f5' : '#5fdcff');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(cx, cx, px(0.44), 0, Math.PI * 2); ctx.fill();
  }
  const map = new T.CanvasTexture(cv); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  const emap = new T.CanvasTexture(glowCv); emap.colorSpace = T.SRGBColorSpace;

  const geo = new T.SphereGeometry(er, 96, 48, 0, Math.PI * 2, 0, Math.PI / 2);
  geo.scale(1, flat, 1);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * er) + 0.5, p.getZ(i) / (2 * er) + 0.5);

  const dome = new T.Mesh(geo, new T.MeshPhysicalMaterial({
    map, emissiveMap: emap, emissive: 0xffffff, emissiveIntensity: 1.0,
    roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12,
  }));
  dome.name = 'EarRing';
  dome.renderOrder = 5;
  ear.add(dome);

  ear.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  ear.position.set(side * R * 0.955, 0.02, 0.0);
  return { ear, material: dome.material };
}

// ---------- 5. Glass bubble + fresnel rim ----------
function buildGlass(bot) {
  const glass = new T.Mesh(
    new T.SphereGeometry(R, 128, 96),
    new T.MeshPhysicalMaterial({
      color: 0xa6d8ff, transparent: true, opacity: 0.24, depthWrite: false,
      roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.35,
    })
  );
  glass.name = 'Glass';
  glass.renderOrder = 2;
  bot.add(glass);

  const glassRim = new T.Mesh(
    new T.SphereGeometry(R * 1.002, 96, 64),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uColor: { value: new T.Color(0x9fd6ff) } },
      vertexShader: `
        varying vec3 vN; varying vec3 vV;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position,1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor; varying vec3 vN; varying vec3 vV;
        void main(){
          float f = 1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
          gl_FragColor = vec4(uColor, pow(f, 3.0) * 0.55);
        }`,
    })
  );
  glassRim.name = 'GlassRim';
  glassRim.renderOrder = 3;
  bot.add(glassRim);
}

// ---------- 6. Glass highlight (always upper-left as seen from the camera) ----------
function buildHighlight() {
  const hlGroup = new T.Group();
  hlGroup.name = 'GlassHighlight';
  const W = 1.8, H = 0.95, YO = 0.5;
  const cw = 1024, ch = Math.round(1024 * H / W), s = cw / W;
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d');
  const px = x => (x + W / 2) * s, py = y => (YO + H / 2 - y) * s;
  g.filter = 'blur(10px)';
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineCap = 'round';
  g.lineWidth = 0.12 * s;
  g.beginPath();
  g.arc(px(0), py(0), 0.82 * s, Math.PI * 1.15, Math.PI * 1.38);
  g.stroke();
  g.lineWidth = 0.08 * s;
  g.beginPath();
  g.arc(px(0), py(0), 0.86 * s, Math.PI * 1.43, Math.PI * 1.5);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath(); g.ellipse(px(0.5), py(0.66), 0.06 * s, 0.035 * s, -0.6, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(px(0.62), py(0.5), 0.03 * s, 0.02 * s, -0.9, 0, Math.PI * 2); g.fill();

  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  const hl = new T.Mesh(
    sphericalPatch(W, H, YO, R * 1.004),
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })
  );
  hl.renderOrder = 4;
  hlGroup.add(hl);
  return hlGroup;
}

/**
 * Builds the BubbleBot and adds it (hidden) to the host scene.
 * The host loop calls update(dt, camera) every frame. appear() places it
 * beside the viewer; follow() switches to movement-aware positioning.
 */
export function installBubbleBot(scene, options = {}) {
  const cfg = { ...BUBBLE_BOT, ...options };

  // root: world placement, facing the viewer. body: model units (radius 1). bot: animated.
  const root = new T.Group();
  root.name = 'BubbleBotRoot';
  root.visible = false;
  const body = new T.Group();
  body.scale.setScalar(cfg.scale);
  root.add(body);
  const bot = new T.Group();
  bot.name = 'BubbleBot';
  body.add(bot);

  const updateWater = buildWater(bot);
  const { face, draw: drawFaceState } = buildFace(bot);
  const dropGroup = buildDrop(bot);
  const left = makeEar(-1), right = makeEar(1);
  bot.add(left.ear, right.ear);
  buildGlass(bot);
  const hlGroup = buildHighlight();
  body.add(hlGroup);
  const faceParts = [face, dropGroup];

  // Decorative only: never a raycast hit for interaction, collision or doors.
  root.traverse(o => { o.raycast = () => {}; });
  scene.add(root);

  let t = 0, entered = 0, nextBlink = 2.5, blinkStart = -1;
  let following = false, blockers = [], spotTimer = 0;
  // Speaking: the mouth follows a syllable rhythm while BubbleBot's own voice is playing.
  let concern = 0, drawnConcern = 0;
  let speaking = false, mouth = 0, mouthGoal = 0, syllable = 0, drawnBlink = 1, drawnMouth = 0, redrawIn = 0;
  const camPos = new T.Vector3(), botPos = new T.Vector3(), fwd = new T.Vector3();
  const camQ = new T.Quaternion(), rootQ = new T.Quaternion(), botQ = new T.Quaternion();
  const spot = new T.Vector3(), eye = new T.Vector3(), dir = new T.Vector3(), side = new T.Vector3();
  const level = new T.Vector3(), toward = new T.Vector3(), ray = new T.Raycaster();

  const lastPlayerPosition = new T.Vector3(), travel = new T.Vector3(), offset = new T.Vector3();
  let tightSpace = false, wallLimit = Infinity, followAngle = 0;
  const navigation = createBubbleBotNavigation(cfg.isBlocked ?? (() => false));
  const followDistance = 1.5;

  function clearDistance(direction, distance) {
    ray.set(level, direction);
    ray.far = distance + cfg.clearance;
    const hit = blockers.length ? ray.intersectObjects(blockers, false)[0] : null;
    return hit ? Math.max(cfg.minDistance, hit.distance - cfg.clearance) : Infinity;
  }

  // Keep the original right-front placement for the introduction.
  function placeSpot(camera, out) {
    camera.getWorldPosition(eye);
    camera.getWorldDirection(dir).setY(0);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    dir.normalize();
    side.set(-dir.z, 0, dir.x); // viewer's right
    toward.copy(dir).multiplyScalar(cfg.forward).addScaledVector(side, cfg.right);
    const distance = toward.length();
    toward.normalize();
    level.set(eye.x, eye.y + cfg.aboveEye, eye.z);
    return out.copy(level).addScaledVector(toward, Math.min(distance, clearDistance(toward, distance)));
  }

  function faceViewer(camera, dt) {
    camera.getWorldPosition(eye);
    const goal = Math.atan2(eye.x - root.position.x, eye.z - root.position.z);
    const turn = Math.atan2(Math.sin(goal - root.rotation.y), Math.cos(goal - root.rotation.y));
    root.rotation.y += dt === undefined ? turn : turn * (1 - Math.exp(-dt * cfg.turnRate));
  }

  function appear({ camera, blockers: list = [] }) {
    blockers = list;
    following = false;
    root.position.copy(placeSpot(camera, spot));
    lastPlayerPosition.copy(eye);
    travel.copy(dir);
    offset.subVectors(spot, level);
    followAngle = Math.atan2(offset.x, offset.z);
    navigation.reset();
    wallLimit = Infinity;
    root.rotation.set(0, 0, 0);
    faceViewer(camera);
    t = 0; entered = 0; nextBlink = 2.5; blinkStart = -1;
    root.scale.setScalar(1e-3);
    root.visible = true;
  }

  function follow(playerPosition) {
    if (playerPosition) lastPlayerPosition.copy(playerPosition);
    following = true;
    spotTimer = 0;
  }

  function updateFollow(dt, camera, playerPosition) {
    camera.getWorldPosition(eye);
    level.set(eye.x, eye.y + cfg.aboveEye, eye.z);
    const body = playerPosition ?? eye;
    offset.subVectors(body, lastPlayerPosition);
    lastPlayerPosition.copy(body);
    if (offset.lengthSq() < 1e-8) {
      navigation.stop();
      return;
    }
    const verticalStep = offset.y;
    offset.setY(0);
    const step = offset.length();
    const relocated = step > followDistance * 2 || Math.abs(verticalStep) > 2;
    if (step > 0.0001 && !relocated) {
      travel.copy(offset).divideScalar(step);
      camera.getWorldDirection(dir).setY(0);
      if (dir.lengthSq() < 1e-6) dir.copy(travel);
      dir.normalize();
      side.set(-dir.z, 0, dir.x);
    }

    // A head turn alone never changes the heading used for an idle position.
    const checkSpace = (spotTimer -= dt) <= 0 || relocated;
    if (checkSpace) {
      spotTimer = cfg.spotInterval;
      tightSpace = cfg.isTightSpace?.(level, side) ?? false;
    }
    if (tightSpace) {
      offset.copy(travel).negate();
      // Backing down a passage must not put the bot directly in front of the viewer.
      if (offset.dot(dir) > 0.72) offset.copy(dir).negate().addScaledVector(side, 0.28);
    } else {
      offset.copy(side).multiplyScalar(0.8).addScaledVector(dir, -0.6);
      // A diagonal backward step can run straight into the usual rear-right spot.
      if (offset.dot(travel) > 0.85) {
        if (side.dot(travel) < -dir.dot(travel)) offset.copy(side);
        else offset.copy(dir).negate();
      }
    }

    // Glide around the player on an arc, so changing sides never cuts through them.
    const desired = Math.atan2(offset.x, offset.z);
    const turn = Math.atan2(Math.sin(desired - followAngle), Math.cos(desired - followAngle));
    const blend = 1 - Math.exp(-cfg.followRate * dt);
    followAngle += turn * blend;
    toward.set(Math.sin(followAngle), 0, Math.cos(followAngle));
    if (checkSpace) wallLimit = clearDistance(toward, followDistance);
    spot.copy(level).addScaledVector(toward, Math.max(0.72, Math.min(wallLimit, followDistance)));
    if (cfg.isBlocked?.(spot)) {
      // In a corner the rear-right slot itself can be inside a wall. Try the
      // space behind the player before asking the navigator to plan a detour.
      for (const back of [1.5, 1.0, 0.72]) {
        spot.copy(level).addScaledVector(travel, -back);
        if (!cfg.isBlocked(spot)) break;
      }
    }
    navigation.move(root.position, spot, level, dt);
  }

  function update(dt, camera, playerPosition, warningVisible = false) {
    if (!root.visible) return;
    t += dt;
    if (entered < 1) {
      entered = Math.min(1, entered + dt / cfg.enterSeconds);
      const e = 1 - Math.pow(1 - entered, 3);
      root.scale.setScalar(Math.max(e, 1e-3));
    }

    if (following) updateFollow(dt, camera, playerPosition);
    faceViewer(camera, dt);

    // Floating motion (model units, same as the source page).
    const target = warningVisible ? 1 : 0;
    concern = T.MathUtils.damp(concern, target, warningVisible ? 14 : 8, dt);
    if (Math.abs(target - concern) < 0.005) concern = target;
    const floatAmplitude = 1 - 0.7 * concern;
    const bob = Math.sin(t * 1.3) * 0.14 * floatAmplitude;
    bot.position.y = bob;
    bot.rotation.z = Math.sin(t * 0.9) * 0.05 * floatAmplitude;
    bot.rotation.x = Math.sin(t * 1.3 + 0.6) * 0.04 * floatAmplitude;
    bot.rotation.y = Math.sin(t * 0.45) * 0.32 * floatAmplitude;

    // From behind, the face doesn't show through the glass.
    root.updateMatrixWorld(true);
    camera.getWorldPosition(camPos);
    bot.getWorldPosition(botPos);
    fwd.set(0, 0, 1).applyQuaternion(bot.getWorldQuaternion(botQ));
    const showFace = fwd.dot(camPos.sub(botPos).normalize()) > -0.55;
    for (const o of faceParts) o.visible = showFace;

    // Highlight follows the bubble but always faces the camera.
    hlGroup.position.copy(bot.position);
    root.getWorldQuaternion(rootQ).invert();
    hlGroup.quaternion.copy(rootQ.multiply(camera.getWorldQuaternion(camQ)));

    updateWater(t);

    let blink = 1;
    if (t > nextBlink && blinkStart < 0) blinkStart = t;
    if (blinkStart >= 0) {
      const k = (t - blinkStart) / 0.18;
      if (k >= 1) { blinkStart = -1; nextBlink = t + 2.5 + Math.random() * 3; }
      else blink = Math.max(0.08, Math.abs(1 - 2 * k));
    }

    if (speaking && (syllable -= dt) <= 0) {
      syllable = 0.09 + Math.random() * 0.08;
      mouthGoal = Math.random() < 0.18 ? 0.12 : 0.4 + Math.random() * 0.6;
    }
    if (!speaking) mouthGoal = 0;
    mouth += (mouthGoal - mouth) * (1 - Math.exp(-dt * (speaking ? 22 : 16)));
    if (!speaking && mouth < 0.02) mouth = 0;

    // Redraw only when the face changed; mouth-only changes are capped at ~30 fps.
    redrawIn -= dt;
    const blinkChanged = blink !== drawnBlink;
    const mouthChanged = Math.abs(mouth - drawnMouth) > 0.03 || (mouth === 0 && drawnMouth !== 0);
    const concernChanged = Math.abs(concern - drawnConcern) > 0.02 || (concern === target && concern !== drawnConcern);
    if (blinkChanged || (mouthChanged && (redrawIn <= 0 || mouth === 0)) || (concernChanged && redrawIn <= 0)) {
      drawFaceState(blink, mouth, concern);
      drawnConcern = concern;
      drawnBlink = blink; drawnMouth = mouth; redrawIn = 1 / 30;
    }

    const pulse = 0.9 + Math.sin(t * 2.4) * 0.25;
    left.material.emissiveIntensity = pulse;
    right.material.emissiveIntensity = pulse;
  }

  return {
    object: root,
    get visible() { return root.visible; },
    get following() { return following; },
    get speaking() { return speaking; },
    get mouth() { return mouth; },
    appear,
    follow,
    update,
    // Turns to face the viewer at once (e.g. to warn them).
    lookAtViewer(camera) { if (root.visible) faceViewer(camera); },
    // Voice hooks: start when BubbleBot's voice starts, word at each spoken word,
    // stop when it ends or is interrupted (the mouth closes back to the smile).
    voice: Object.freeze({
      start() { speaking = true; syllable = 0; },
      word() { if (speaking) { mouthGoal = 1; syllable = 0.12; } },
      stop() { speaking = false; },
      // Paused: the host loop stops updating, so close to the smile right away.
      pause() { speaking = false; mouth = mouthGoal = 0; drawFaceState(drawnBlink, 0, concern); drawnMouth = 0; },
      resume() { speaking = true; syllable = 0; },
    }),
  };
}
