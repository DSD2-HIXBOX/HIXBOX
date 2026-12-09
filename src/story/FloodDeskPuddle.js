import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';

export function installFloodDeskPuddle(
  scene,
  { position = [31.47, 6.641, -8.055], width = 0.57, depth = 0.43, fillTime = 32 } = {},
) {
  const uniforms = {
    fill: { value: 0 },
    time: { value: 0 },
    rippleStrength: { value: 0 },
  };
  const surface = new Mesh(new PlaneGeometry(width, depth), new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 puddleUv;
      void main() {
        puddleUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float fill;
      uniform float time;
      uniform float rippleStrength;
      varying vec2 puddleUv;
      void main() {
        vec2 p = (puddleUv * 2.0 - 1.0) / sqrt(max(fill, 0.025));
        float angle = atan(p.y, p.x + 0.0001);
        float edge = 0.77 + 0.11 * sin(angle * 3.0 + 0.6)
                          + 0.055 * sin(angle * 7.0);
        float distanceToEdge = edge - length(p);
        float coverage = smoothstep(0.0, 0.055, distanceToEdge);
        float sheen = 1.0 - smoothstep(0.018, 0.105, abs(distanceToEdge - 0.06));
        float wave = sin(length(p - vec2(-0.24, 0.17)) * 24.0 - time * 7.0);
        float ripples = smoothstep(0.55, 1.0, wave) * rippleStrength;
        vec3 color = mix(vec3(0.12, 0.20, 0.24), vec3(0.60, 0.77, 0.84),
                         0.17 * sheen + 0.24 * ripples);
        gl_FragColor = vec4(color, coverage * min(fill * 6.0, 1.0) *
                           (0.38 + 0.13 * sheen + 0.12 * ripples));
        #include <colorspace_fragment>
      }
    `,
  }));
  surface.name = 'FloodDeskPuddle';
  surface.rotation.x = -Math.PI / 2;
  surface.position.set(...position);
  surface.renderOrder = -2;
  surface.visible = false;
  scene.add(surface);

  return (dt, receivesRain) => {
    if (receivesRain) {
      uniforms.fill.value = Math.min(uniforms.fill.value + dt / fillTime, 1);
      surface.visible = true;
    }
    uniforms.time.value += dt;
    const target = receivesRain ? 1 : 0;
    uniforms.rippleStrength.value += (target - uniforms.rippleStrength.value) * Math.min(dt * 3, 1);
  };
}
