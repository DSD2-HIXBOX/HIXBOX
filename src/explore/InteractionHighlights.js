import { Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { powerStripSize } from './ClassroomDeskElectronics.js';
import { ELEVATOR } from './ElevatorSystem.js';

function glowOutline(width, height, thickness, spread, pulse, limitGrazing = false) {
  const margin = thickness / 2 + spread;
  return {
    geometry: new PlaneGeometry(width + 2 * margin, height + 2 * margin),
    material: new ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
      defines: limitGrazing ? { LIMIT_GRAZING: 1 } : {},
      uniforms: {
        halfSize: { value: new Vector2(width / 2, height / 2) },
        halfThickness: { value: thickness / 2 },
        spread: { value: spread },
        pulse,
      },
      vertexShader: `
        varying vec2 localPosition;
        #ifdef LIMIT_GRAZING
          varying vec3 viewPosition;
          varying vec3 viewNormal;
        #endif
        void main() {
          localPosition = position.xy;
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          #ifdef LIMIT_GRAZING
            viewPosition = view.xyz;
            viewNormal = normalMatrix * vec3(0.0, 0.0, 1.0);
          #endif
          gl_Position = projectionMatrix * view;
        }
      `,
      fragmentShader: `
        uniform vec2 halfSize;
        uniform float halfThickness;
        uniform float spread;
        uniform float pulse;
        varying vec2 localPosition;
        #ifdef LIMIT_GRAZING
          varying vec3 viewPosition;
          varying vec3 viewNormal;
        #endif
        void main() {
          vec2 edge = abs(localPosition) - halfSize;
          float distanceToEdge = abs(length(max(edge, 0.0)) + min(max(edge.x, edge.y), 0.0));
          float aa = min(fwidth(distanceToEdge) * 0.65, halfThickness);
          float core = 1.0 - smoothstep(halfThickness - aa, halfThickness + aa, distanceToEdge);
          float halo = 1.0 - smoothstep(halfThickness, halfThickness + spread, distanceToEdge);
          float opacity = pulse * (0.58 * core + 0.38 * halo);
          #ifdef LIMIT_GRAZING
            // Fade a nearly edge-on outline before it collapses to a bright line.
            float facing = dot(normalize(viewNormal), normalize(-viewPosition));
            opacity *= smoothstep(0.15, 0.40, facing);
            if (opacity <= 0.0) discard;
          #endif
          gl_FragColor = vec4(1.0, 1.0, 1.0, opacity);
        }
      `,
    }),
  };
}

function makeOutline(name, { geometry, material }) {
  const highlight = new Mesh(geometry, material);
  highlight.name = name;
  highlight.raycast = () => {}; // Decoration must not become part of the button hit area.
  return highlight;
}

export function installInteractionHighlights(scene, callButtons, classroomWindow, powerStrip) {
  const pulse = { value: 1 };
  const buttonOutline = glowOutline(0.092, 0.303, 0.008, 0.010, pulse, true);
  // Keep the glow just inside the measured leaves and clear of the threshold.
  const doorOutline = glowOutline(ELEVATOR.x1 - ELEVATOR.x0 - 0.060, 2.043, 0.014, 0.016, pulse, true);
  const doorCenterX = (ELEVATOR.x0 + ELEVATOR.x1) / 2;
  for (const button of callButtons) {
    const buttonHighlight = makeOutline('ElevatorCallHighlight', buttonOutline);
    buttonHighlight.rotation.y = Math.PI;
    buttonHighlight.position.set(0, 0.002, 12.205 - button.position.z);
    button.add(buttonHighlight);

    const doorHighlight = makeOutline('ElevatorDoorHighlight', doorOutline);
    doorHighlight.rotation.y = Math.PI;
    doorHighlight.position.set(doorCenterX - button.position.x, -0.332, ELEVATOR.z - 0.004 - button.position.z);
    button.add(doorHighlight);
  }

  let windowHighlight;
  if (classroomWindow) {
    const { openingBounds } = classroomWindow;
    const center = openingBounds.getCenter(new Vector3());
    const size = openingBounds.getSize(new Vector3());
    const windowOutline = glowOutline(size.z + 0.035, size.y + 0.035, 0.038, 0.072, pulse);
    windowHighlight = makeOutline('OpenWindowHighlight', windowOutline);
    windowHighlight.position.set(30.968, center.y, center.z);
    windowHighlight.rotation.y = Math.PI / 2;
    scene.add(windowHighlight);
  }

  if (powerStrip) {
    const { width, height, depth } = powerStripSize;
    const outline = glowOutline(width, depth, 0.009, 0.018, pulse);
    const highlight = makeOutline('PowerStripHighlight', outline);
    highlight.rotation.x = -Math.PI / 2;
    highlight.position.y = height + 0.001;
    powerStrip.add(highlight);
  }

  let phase = 0;
  return (dt) => {
    phase = (phase + dt) % 3.4;
    pulse.value = 0.58 + 0.42 * (0.5 + 0.5 * Math.cos(phase * Math.PI * 2 / 3.4));
    if (windowHighlight) windowHighlight.visible = classroomWindow.isOpen;
  };
}
