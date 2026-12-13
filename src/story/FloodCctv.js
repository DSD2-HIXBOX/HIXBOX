import {
  BufferGeometry, CanvasTexture, Float32BufferAttribute, Frustum, Matrix4, Mesh,
  PerspectiveCamera, ShaderMaterial, SRGBColorSpace, Vector3, WebGLRenderTarget,
} from 'three';
import { createFloodUnderwater } from './FloodUnderwater.js';

const width = 320;
const height = 180;
const frameInterval = 1 / 4;

function liveBadge() {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const label = 'LIVE · 실시간 침수 상황';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#111c25';
  ctx.fillRect(7, 7, Math.ceil(ctx.measureText(label).width) + 14, 21);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, 14, 18);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = false;
  return texture;
}

export function installFloodCctv(scene) {
  const underwater = createFloodUnderwater({ audio: false });
  const feed = new WebGLRenderTarget(width, height);
  const camera = new PerspectiveCamera(62, width / height, 0.4, 105);
  // Just below the first-floor lobby ceiling, looking toward the glass entrance.
  camera.position.set(33.4, 5.25, -28.8);
  camera.lookAt(41.2, 3.45, -23.4);
  camera.updateMatrixWorld(true);

  // Coordinates of the original TV's front panel in the starting classroom.
  const lowerLeft = new Vector3(31.11786, 7.43080, -9.22092);
  const lowerRight = new Vector3(32.20275, 7.43080, -10.30613);
  const upperLeft = new Vector3(31.17794, 8.31231, -9.16086);
  const right = lowerRight.clone().sub(lowerLeft);
  const up = upperLeft.clone().sub(lowerLeft);
  const normal = right.clone().cross(up).normalize();
  const origin = lowerLeft.clone().addScaledVector(normal, 0.003);
  const positions = [];
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    positions.push(...origin.clone().addScaledVector(right, u).addScaledVector(up, v).toArray());
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeBoundingSphere();

  const screen = new Mesh(geometry, new ShaderMaterial({
    uniforms: { feed: { value: feed.texture }, badge: { value: liveBadge() } },
    vertexShader: `
      varying vec2 screenUv;
      void main() {
        screenUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D feed;
      uniform sampler2D badge;
      varying vec2 screenUv;
      void main() {
        vec4 label = texture2D(badge, screenUv);
        gl_FragColor = vec4(mix(texture2D(feed, screenUv).rgb, label.rgb, label.a), 1.0);
        #include <colorspace_fragment>
      }
    `,
  }));
  screen.name = 'FloodCctvScreen';
  screen.visible = false;
  scene.add(screen);

  const projection = new Matrix4();
  const feedFrustum = new Frustum().setFromProjectionMatrix(
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  const viewerFrustum = new Frustum();
  const viewerPosition = new Vector3();
  const screenCenter = geometry.boundingSphere.center;
  const changedVisibility = [];
  let active = false;
  let untilFrame = 0;

  return {
    start() { active = true; },
    update(dt, renderer, viewer, schoolBounds, waterHeight) {
      if (!active) return;
      underwater.update(dt, camera, waterHeight);
      untilFrame -= dt;
      if (untilFrame > 0) return;

      viewer.getWorldPosition(viewerPosition);
      if (viewerPosition.distanceToSquared(screenCenter) > 144 ||
          viewerPosition.sub(origin).dot(normal) <= 0) return;
      viewerFrustum.setFromProjectionMatrix(
        projection.multiplyMatrices(viewer.projectionMatrix, viewer.matrixWorldInverse),
      );
      if (!viewerFrustum.intersectsSphere(geometry.boundingSphere)) return;
      untilFrame = frameInterval;

      // The main view's occlusion results do not apply to the outdoor camera.
      // Reuse the existing bounds and restore every affected mesh afterwards.
      for (const { o, box } of schoolBounds) {
        const next = o.material.opacity > 0 && feedFrustum.intersectsBox(box);
        if (o.visible === next) continue;
        changedVisibility.push(o);
        o.visible = next;
      }
      const previousTarget = renderer.getRenderTarget();
      screen.visible = false; // Avoid sampling the feed while rendering into it.
      try {
        renderer.setRenderTarget(feed);
        underwater.render(renderer, scene, camera);
      } finally {
        renderer.setRenderTarget(previousTarget);
        screen.visible = true;
        for (const mesh of changedVisibility) mesh.visible = !mesh.visible;
        changedVisibility.length = 0;
      }
    },
  };
}
