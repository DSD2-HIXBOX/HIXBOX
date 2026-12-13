import {
  Color, Frustum, Matrix4, Sphere, PerspectiveCamera, DepthTexture, DoubleSide, InstancedMesh, Mesh, MeshBasicMaterial, MeshDepthMaterial, SkinnedMesh,
  NearestFilter, NoBlending, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial,
  Vector2, Vector3, Vector4, WebGLRenderTarget,
} from 'three';
import { timing } from './config.js';

export const outlineLimits = Object.freeze({
  thickness: Object.freeze({ min: .5, max: 2.5 }),
  glow: Object.freeze({ min: 0, max: 2 }),
});
export const outlineDefaults = Object.freeze({
  thickness: outlineLimits.thickness.max,
  glow: outlineLimits.glow.max,
});

function outlineSetting(name, value) {
  const { min, max } = outlineLimits[name];
  return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : outlineDefaults[name];
}
const levels = { idle: .68, aimed: .87, ready: 1 };

function makeTarget() {
  return new WebGLRenderTarget(1, 1, {
    minFilter: NearestFilter, magFilter: NearestFilter,
    depthTexture: new DepthTexture(),
  });
}

function isVisible(mesh, camera) {
  if (!mesh.layers.test(camera.layers)) return false;
  for (let node = mesh; node; node = node.parent) if (!node.visible) return false;
  return true;
}

const fragmentShader = `
  uniform sampler2D mask;
  uniform sampler2D maskDepth;
  uniform sampler2D sceneDepth;
  uniform vec2 pixel;
  uniform vec3 tint;
  uniform float thickness;
  uniform float glow;
  uniform float nearPlane;
  uniform float farPlane;
  uniform float sceneFarPlane;
  uniform float orthographic;
  varying vec2 uvAtPixel;

  float viewDepth(float depth, float farAt) {
    if (orthographic > .5) return mix(nearPlane, farAt, depth);
    return (nearPlane * farAt) / (farAt - depth * (farAt - nearPlane));
  }

  void main() {
    vec2 uv = uvAtPixel;
    if (texture2D(mask, uv).a > .01) discard;
    // Close subpixel joints across adjacent meshes, without outlining the joint.
    vec2 seam = pixel * 2.;
    if ((texture2D(mask, uv + vec2(seam.x, 0.)).a > .01 &&
         texture2D(mask, uv - vec2(seam.x, 0.)).a > .01) ||
        (texture2D(mask, uv + vec2(0., seam.y)).a > .01 &&
         texture2D(mask, uv - vec2(0., seam.y)).a > .01)) discard;

    float wall = viewDepth(texture2D(sceneDepth, uv).x, sceneFarPlane);
    float core = 0.;
    float nearGlow = 0.;
    float farGlow = 0.;
    for (int i = 0; i < 8; i++) {
      float angle = float(i) * .78539816;
      vec2 dir = vec2(cos(angle), sin(angle));
      for (int band = 0; band < 3; band++) {
        float radius = thickness * 2.4 + float(band) * 2.;
        vec2 tap = uv + dir * radius * pixel;
        vec4 sampleMask = texture2D(mask, tap);
        if (sampleMask.a < .01) continue;
        float source = viewDepth(texture2D(maskDepth, tap).x, farPlane);
        // Small world-space tolerance avoids hiding the rim against its own mesh.
        if (source > wall + .025) continue;
        float emphasis = sampleMask.r;
        float opacity = sampleMask.a;
        if (band == 0) core = max(core, opacity * mix(.55, 1., emphasis));
        float intensity = opacity * emphasis * emphasis;
        if (band == 1) nearGlow += intensity;
        if (band == 2) farGlow += intensity;
      }
    }
    // Averaging directional coverage softens the halo without widening the core.
    float halo = min(.56, (nearGlow * .095 + farGlow * .039) * glow);
    float alpha = core + (1. - core) * halo;
    if (alpha < .008) discard;
    vec3 outlineColor = mix(tint, vec3(1., .96, .88), .27);
    vec3 color = mix(tint, outlineColor, core / alpha);
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

export function createOutlines(color, resolveMesh = target => target) {
  const entries = new Map();
  const maskScene = new Scene();const frustum=new Frustum(),projection=new Matrix4(),sphere=new Sphere(),depthCamera=new PerspectiveCamera();
  const overlay = new Scene();
  const screen = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mask = makeTarget();
  const depth = makeTarget();
  const depthMaterial = new MeshDepthMaterial({ colorWrite: false, side: DoubleSide, blending: NoBlending });
  const clear = new Color();
  const viewport = new Vector4(),scissor = new Vector4();
  const cameraPoint=new Vector3(),corner=new Vector3();
  const blend = new ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: {
      mask: { value: mask.texture }, maskDepth: { value: mask.depthTexture },
      sceneDepth: { value: depth.depthTexture }, pixel: { value: new Vector2(1, 1) },
      tint: { value: new Color(color) }, thickness: { value: outlineDefaults.thickness }, glow: { value: outlineDefaults.glow },
      nearPlane: { value: .1 }, farPlane: { value: 100 }, sceneFarPlane: { value: 100 }, orthographic: { value: 0 },
    },
    vertexShader: `
      varying vec2 uvAtPixel;
      void main() {
        uvAtPixel = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), blend);
  quad.frustumCulled = false;
  overlay.add(quad);

  function add(roots) {
    const sources = new Set();
    for (const root of roots) root.traverse(mesh => {
      if ((mesh.isMesh || mesh.isInstancedMesh) && mesh.geometry && mesh.material) sources.add(mesh);
    });
    const material = new MeshBasicMaterial({
      side: DoubleSide, color: 0xffffff, blending: NoBlending, toneMapped: false, transparent: true,
    });
    const proxies = Array.from(sources, source => {
      // Share geometry, skeleton, morph targets and instance transforms with the authored mesh.
      const proxy = source.isSkinnedMesh ? new SkinnedMesh()
        : source.isInstancedMesh ? new InstancedMesh(source.geometry, material, 0) : new Mesh();
      proxy.copy(source, false);
      proxy.material = material;
      proxy.matrixAutoUpdate = false;
      proxy.matrixWorldAutoUpdate = false;
      if (source.isSkinnedMesh) proxy.bind(source.skeleton, source.bindMatrix);
      maskScene.add(proxy);
      return { source, proxy };
    });
    return { roots, material, proxies, opacity: 0, emphasis: levels.idle };
  }

  function remove(entry) {
    for (const { proxy } of entry.proxies) proxy.removeFromParent();
    entry.material.dispose();
  }

  function update(selectable, aimed, ms, inRange, groups = new Map()) {
    const active = new Map();
    for (const target of selectable) {
      const root = resolveMesh(target);
      if (!root) continue;
      const group = groups.get(target) ?? root;
      if (!active.has(group)) active.set(group, { roots: new Set(), level: levels.idle });
      const item = active.get(group);
      item.roots.add(root);
      if (target === inRange) item.level = levels.ready;
      else if (target === aimed) item.level = Math.max(item.level, levels.aimed);
    }
    const step = Math.max(0, ms) / timing.outline;
    for (const [key, item] of active) {
      const previous = entries.get(key);
      if (previous && item.roots.size === previous.roots.size && [...item.roots].every(root => previous.roots.has(root))) continue;
      if (previous) remove(previous);
      const entry = add(item.roots);
      entry.opacity = previous?.opacity ?? 0;
      entries.set(key, entry);
    }
    const approach = (value, goal) => value + Math.sign(goal - value) * Math.min(step, Math.abs(goal - value));
    for (const [key, entry] of entries) {
      const item = active.get(key);
      entry.opacity = approach(entry.opacity, item ? 1 : 0);
      entry.emphasis = approach(entry.emphasis, item?.level ?? entry.emphasis);
      if (!item && !entry.opacity) {
        remove(entry);
        entries.delete(key);
      }
    }
  }

  function render(renderer, scene, camera) {
    if (!entries.size || renderer.xr?.isPresenting) return;
    camera.updateWorldMatrix(true,false);frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));let visibleCount=0,depthLimit=camera.near+1,minX=1,minY=1,maxX=-1,maxY=-1,fullDepth=false;camera.getWorldPosition(cameraPoint);
    for (const { material, proxies, opacity, emphasis } of entries.values()) {
      material.opacity = opacity;
      material.color.setRGB(emphasis, 0, 0);
      for (const { source, proxy } of proxies) {
        proxy.visible = opacity > 0 && isVisible(source, camera);if(proxy.visible){if(!source.geometry.boundingSphere)source.geometry.computeBoundingSphere();sphere.copy(source.geometry.boundingSphere).applyMatrix4(source.matrixWorld);proxy.visible=frustum.intersectsSphere(sphere);if(proxy.visible){visibleCount++;depthLimit=Math.max(depthLimit,sphere.center.distanceTo(cameraPoint)+sphere.radius+.1);
          if(sphere.center.distanceTo(cameraPoint)<=sphere.radius+camera.near)fullDepth=true;
          else for(let i=0;i<8;i++){
            corner.set(sphere.center.x+(i&1?1:-1)*sphere.radius,sphere.center.y+(i&2?1:-1)*sphere.radius,sphere.center.z+(i&4?1:-1)*sphere.radius).project(camera);
            if(corner.z< -1)fullDepth=true;
            minX=Math.min(minX,corner.x);maxX=Math.max(maxX,corner.x);minY=Math.min(minY,corner.y);maxY=Math.max(maxY,corner.y);
          }
}}
        proxy.matrixWorld.copy(source.matrixWorld);
        if (source.isSkinnedMesh) proxy.bindMatrixInverse.copy(source.bindMatrixInverse);
      }
    }
    if(!visibleCount)return;
    depthCamera.copy(camera,false);depthCamera.far=Math.min(camera.far,depthLimit);depthCamera.updateProjectionMatrix();blend.uniforms.sceneFarPlane.value=depthCamera.far;
    renderer.getViewport(viewport);
    const { z: width, w: height } = viewport;
    if (width < 1 || height < 1) return;
    if (mask.width !== width || mask.height !== height) {
      mask.setSize(width, height);
      depth.setSize(width, height);
    }
    blend.uniforms.pixel.value.set(1 / width, 1 / height);
    // Conservative crop: identical depth UVs, original outline thickness/glow.
    let crop=null;
    if(renderer.setViewport&&camera.isPerspectiveCamera&&!camera.view?.enabled&&!fullDepth){
      const x=Math.max(0,Math.floor((minX+1)*width/2)-14),y=Math.max(0,Math.floor((1-maxY)*height/2)-14);
      const right=Math.min(width,Math.ceil((maxX+1)*width/2)+14),bottom=Math.min(height,Math.ceil((1-minY)*height/2)+14);
      if(right>x&&bottom>y){crop={x,y,w:right-x,h:bottom-y};depthCamera.setViewOffset(width,height,x,y,crop.w,crop.h);}
    }

    blend.uniforms.nearPlane.value = camera.near;
    blend.uniforms.farPlane.value = camera.far;
    blend.uniforms.orthographic.value = Number(Boolean(camera.isOrthographicCamera));
    const originalTarget = renderer.getRenderTarget();
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    const { autoClear } = renderer;
    const { overrideMaterial, background } = scene;
    try {
      renderer.autoClear = false;
      renderer.setClearColor(0, 0);
      renderer.setRenderTarget(mask);
      renderer.clear();
      renderer.render(maskScene, camera);

      scene.background = null;
      scene.overrideMaterial = depthMaterial;
      renderer.setRenderTarget(depth);
      renderer.clear();
      if(crop){const ratio=renderer.getPixelRatio?.()??1;renderer.setViewport(crop.x/ratio,(height-crop.y-crop.h)/ratio,crop.w/ratio,crop.h/ratio);}
      renderer.render(scene, camera.isPerspectiveCamera?depthCamera:camera);
    } finally {
      scene.background = background;
      scene.overrideMaterial = overrideMaterial;
      renderer.setRenderTarget(originalTarget);
      renderer.setViewport?.(viewport);
      renderer.setClearColor(clear, alpha);
      renderer.autoClear = autoClear;
    }
    const clipped=crop&&originalTarget===null&&renderer.setScissor&&renderer.getScissor&&renderer.getScissorTest&&!renderer.getScissorTest();
    if(clipped)renderer.getScissor(scissor);
    try {
      renderer.autoClear = false;
      // Outside this conservative rim the shader is transparent. Skip its 24 taps.
      if(clipped){renderer.setScissor(crop.x,height-crop.y-crop.h,crop.w,crop.h);renderer.setScissorTest(true);}
      renderer.render(overlay, screen);
    } finally {
      if(clipped){renderer.setScissor(scissor);renderer.setScissorTest(false);}
      renderer.autoClear = autoClear;
    }
  }

  return {
    update, render,
    setColor(value) { blend.uniforms.tint.value.set(value); },
    setStyle(style = outlineDefaults) {
      blend.uniforms.thickness.value = outlineSetting('thickness', style.thickness);
      blend.uniforms.glow.value = outlineSetting('glow', style.glow);
    },
    dispose() {
      for (const entry of entries.values()) remove(entry);
      entries.clear();
      mask.dispose();
      depth.dispose();
      depthMaterial.dispose();
      quad.geometry.dispose();
      blend.dispose();
    },
  };
}
