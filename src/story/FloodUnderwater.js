import {
  Color, FogExp2, FramebufferTexture, LinearFilter, MathUtils, Mesh, OrthographicCamera,
  PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3,
} from 'three';
import { cameraFloodDepth } from './FloodWater.js';

function createAmbience() {
  let context, gain, volume = 1, immersion = 0;
  function mix() {
    if (gain) gain.gain.setTargetAtTime(immersion * volume * 0.38, context.currentTime, 0.09);
  }
  return {
    unlock() {
      const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!Context) return;
      if (!context) {
        context = new Context();
        const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
        const data = buffer.getChannelData(0);
        let rumble = 0;
        for (let i = 0; i < data.length; i++) {
          rumble = 0.975 * rumble + 0.05 * (Math.random() * 2 - 1);
          data[i] = rumble;
        }
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 290;
        gain = context.createGain();
        gain.gain.value = 0;
        source.connect(filter).connect(gain).connect(context.destination);
        source.start();
        mix();
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    },
    setVolume(value) { volume = value; mix(); },
    setImmersion(value) { if (value !== immersion) { immersion = value; mix(); } },
  };
}

export function createFloodUnderwater({ audio = true } = {}) {
  const ambience = audio ? createAmbience() : null;
  const fog = new FogExp2('#566d78', 0);
  const sky = new Color(), eye = new Vector3(), size = new Vector2();
  const screen = new Scene(), lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = { frame: { value: null }, strength: { value: 0 }, time: { value: 0 } };
  const ripple = new ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: `
      varying vec2 st;
      void main() { st = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D frame;
      uniform float strength, time;
      void main() {
        vec2 offset = vec2(sin(st.y * 19.0 + time * 1.1 + sin(st.x * 8.0)),
                           cos(st.x * 16.0 - time * 0.9 + st.y * 4.0));
        vec3 color = texture2D(frame, clamp(st + offset * (0.0016 * strength), 0.0, 1.0)).rgb;
        gl_FragColor = vec4(mix(color, vec3(0.30, 0.40, 0.45), 0.13 * strength), 1.0);
      }
    `,
  });
  screen.add(new Mesh(new PlaneGeometry(2, 2), ripple));
  return {
    ambience,
    update(dt, camera, waterHeight) {
      camera.getWorldPosition(eye);
      const target = MathUtils.smoothstep(cameraFloodDepth(eye, waterHeight), 0, 0.18);
      const amount = MathUtils.damp(uniforms.strength.value, target, 10, dt);
      uniforms.strength.value = Math.abs(amount - target) < 0.001 ? target : amount;
      uniforms.time.value += dt;
      ambience?.setImmersion(uniforms.strength.value);
    },
    render(renderer, scene, camera, overlays) {
      const strength = uniforms.strength.value;
      if (!strength) { renderer.render(scene, camera); overlays?.(); return; }
      const background = scene.background, previousFog = scene.fog;
      fog.density = 0.19 * strength;
      scene.fog = fog;
      scene.background = sky.copy(background).lerp(fog.color, strength);
      try { renderer.render(scene, camera); } finally {
        scene.background = background;
        scene.fog = previousFog;
      }
      overlays?.();
      const target = renderer.getRenderTarget();
      if (target) size.set(target.width, target.height);
      else renderer.getDrawingBufferSize(size);
      let frame = uniforms.frame.value;
      if (!frame || frame.image.width !== size.x || frame.image.height !== size.y) {
        frame?.dispose();
        frame = new FramebufferTexture(size.x, size.y);
        frame.minFilter = frame.magFilter = LinearFilter;
        uniforms.frame.value = frame;
      }
      renderer.copyFramebufferToTexture(frame);
      renderer.render(screen, lens);
    },
  };
}
