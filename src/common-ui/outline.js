import { BackSide, Color, EdgesGeometry, LineBasicMaterial, LineSegments, Mesh, ShaderMaterial } from 'three';
import { timing } from './config.js';

export function createOutlines(color, resolveMesh) {
  const outlines = new Map();
  const tint = new Color(color);

  function planarOutline(mesh) {
    const material = new LineBasicMaterial({
      color: tint, opacity: 0, transparent: true, depthTest: true, depthWrite: false,
    });
    const edge = new LineSegments(new EdgesGeometry(mesh.geometry), material);
    edge.position.z = .001;
    return { node: edge, apply: strength => { material.opacity = strength; }, ownsGeometry: true };
  }

  function solidOutline(mesh) {
    const material = new ShaderMaterial({
      side: BackSide, transparent: true, depthTest: true, depthWrite: false,
      uniforms: { tint: { value: tint }, strength: { value: 0 } },
      vertexShader: `
        void main() {
          vec4 point = modelViewMatrix * vec4(position, 1.0);
          point.xyz += normalize(normalMatrix * normal) * .014;
          gl_Position = projectionMatrix * point;
        }`,
      fragmentShader: `
        uniform vec3 tint;
        uniform float strength;
        void main() {
          gl_FragColor = vec4(tint, strength);
          #include <colorspace_fragment>
        }`,
    });
    return {
      node: new Mesh(mesh.geometry, material),
      apply: strength => { material.uniforms.strength.value = strength; },
    };
  }

  function add(object) {
    const meshes = new Set();
    object.traverse(mesh => {
      if (mesh.isMesh && !mesh.userData.hixOutline && mesh.visible) meshes.add(mesh);
    });
    for (const mesh of meshes) {
      const outline = mesh.geometry.type === 'PlaneGeometry' ? planarOutline(mesh) : solidOutline(mesh);
      const { node } = outline;
      node.userData.hixOutline = true;
      node.visible = false;
      node.raycast = () => {};
      node.renderOrder = 12;
      mesh.add(node);
      if (!outlines.has(object)) outlines.set(object, []);
      outlines.get(object).push({ ...outline, strength: 0 });
    }
  }

  return {
    setColor(color) {
      tint.set(color);
      for (const shells of outlines.values()) {
        for (const { node } of shells) node.material.color?.copy(tint);
      }
    },
    update(selectable, aimed, ms) {
      const active = new Set([...selectable].map(resolveMesh).filter(Boolean));
      const focused = resolveMesh(aimed);
      for (const object of active) if (!outlines.has(object)) add(object);
      for (const [object, shells] of outlines) {
        const goal = active.has(object) ? (object === focused ? .95 : .36) : 0;
        for (const shell of shells) {
          const step = Math.min(1, ms / timing.outline);
          if (shell.goal !== goal) {
            shell.goal = goal;
            shell.initial = shell.strength;
            shell.progress = 0;
          }
          shell.progress = Math.min(1, shell.progress + step);
          shell.strength = shell.initial + (goal - shell.initial) * shell.progress;
          shell.apply(shell.strength);
          shell.node.visible = shell.strength > 0;
        }
        if (!goal && shells.every(shell => !shell.node.visible)) {
          for (const { node, ownsGeometry } of shells) {
            node.removeFromParent();
            node.material.dispose();
            if (ownsGeometry) node.geometry.dispose();
          }
          outlines.delete(object);
        }
      }
    },
  };
}
