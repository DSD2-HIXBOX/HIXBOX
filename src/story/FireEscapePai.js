
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const modelURL = new URL('./assets/pai.glb', import.meta.url);
const MODEL_HEIGHT = .64;
const BODY_RADIUS = .34;

const FRONT_PITCH = .055;
const EXPRESSIONS = {
  guide: {lift: .027, tempo: 3.8},
  praise: {lift: .068, tempo: 6.2},
  warning: {lift: -.009, tempo: 4.1},
  urgent: {lift: .018, tempo: 7.8},
};
const REST = {lift: 0, tempo: 3.8};

function paiMaterial(original, lighting) {
  // Match the supplied model preview's fixed front lighting and color response.
  return new THREE.ShaderMaterial({
    vertexColors: true,
    toneMapped: false,
    uniforms: {...lighting, face: {value: original.name === 'Face'}},
    vertexShader: `
      varying vec3 paint, surfaceNormal, localPoint;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        paint = color;
        surfaceNormal = normal;
        localPoint = position - vec3(0.0, 2.025, 0.0);
      }
    `,
    fragmentShader: `
      uniform bool face;
      uniform vec3 eye, right, up;
      varying vec3 paint, surfaceNormal, localPoint;
      float panel(vec3 r, vec3 direction, float w, float h) {
        vec3 x = normalize(cross(vec3(0., 1., 0.), direction)), y = cross(direction, x);
        vec3 d = vec3(dot(r, x), dot(r, y), dot(r, direction));
        return (1. - smoothstep(.39, 1.1, length(d.xy / vec2(w, h)))) * smoothstep(.35, .93, d.z);
      }
      void main() {
        vec3 n = normalize(surfaceNormal), v = normalize(eye * 8.8 - localPoint);
        vec3 r = reflect(-v, n);
        vec3 key = normalize(eye * .74 - right * .66 + up * .63);
        float diffuse = max(0., dot(n, key));
        float fresnel = pow(1. - max(0., dot(n, v)), 2.8);
        float lamp = panel(r, key, .145, .39);
        float strip = panel(r, normalize(eye * .35 + right * .88 + up * .28), .092, .48);
        float lower = panel(r, normalize(eye * .53 + right * .51 - up * .66), .29, .15);
        float bounce = panel(r, normalize(eye * .4 - right * .74 - up * .36), .24, .22);
        vec3 body = paint * (.89 + .21 * diffuse) + vec3(.08, .035, .013);
        body = mix(body, vec3(1., .72, .39), fresnel * .22);
        body += vec3(1., .86, .65) * (.24 * fresnel * fresnel + .13 * bounce);
        body = mix(body, vec3(1., .98, .93), clamp(.98 * lamp + .77 * strip + .77 * lower, 0., .98));
        if (face) body = paint * (.67 + .27 * diffuse) + vec3(.19) * lamp + vec3(.028) * fresnel;
        gl_FragColor = vec4(pow(clamp(body, 0., 1.), vec3(1. / 2.2)), 1.);
      }
    `,
  });
}


export class FireEscapePai {
  static async load() {
    const {scene: model} = await new GLTFLoader().loadAsync(modelURL.href);
    return new FireEscapePai(model);
  }

  constructor(model) {
    const bounds = new THREE.Box3().setFromObject(model);

    const center = bounds.getCenter(new THREE.Vector3());
    this.lighting = {
      eye: {value: new THREE.Vector3()},
      right: {value: new THREE.Vector3()},
      up: {value: new THREE.Vector3()},
    };
    this.inverseRotation = new THREE.Quaternion();
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      mesh.material = paiMaterial(mesh.material, this.lighting);
    });
    model.position.sub(center);
    this.object = new THREE.Group();
    this.object.name = 'Pai companion';
    this.object.add(model);
    this.baseScale = MODEL_HEIGHT / bounds.getSize(new THREE.Vector3()).y;
    model.scale.setScalar(this.baseScale);
    model.position.multiplyScalar(this.baseScale);
    this.position = this.object.position;
    this.eye = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.step = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.desiredVelocity = new THREE.Vector3();
    this.heading = new THREE.Vector3();
    this.viewPoint = new THREE.Vector3();
    this.probe = new THREE.Vector3();
    this.trail = [];
    this.followAngle = undefined;
    this.reset();
  }

  reset() {
    this.energy = 0;
    this.velocity.set(0, 0, 0);
    this.floatTime = 0;
    this.speechPhase = 0;
    this.object.visible = false;
    this.trail.length = 0;
    this.needsClassroomExit = false;
    this.followAngle = undefined;
  }

  canFloat(point, collision) {
    const {x, y, z} = point;
    const radius = BODY_RADIUS;
    const bottom = y - MODEL_HEIGHT * .55;
    const top = y + MODEL_HEIGHT * .55;
    return !collision.meshes.some(mesh => mesh.intersects(x, bottom - .12, z, top - bottom + .12, radius))
      && !collision.boxes.some(({min, max, enabled}) => {
        if (!enabled || top <= min.y || bottom >= max.y) return false;
        const dx = x - THREE.MathUtils.clamp(x, min.x, max.x);
        const dz = z - THREE.MathUtils.clamp(z, min.z, max.z);
        return dx * dx + dz * dz < radius * radius;
      });
  }

  exitClassroom() {
    this.needsClassroomExit = true;
    this.trail.length = 0;
  }

  appearInCorridor(camera, collision) {
    const door = this.classroomDoor;
    const x = Math.max(this.eye.x, door.config.max[0] + .60);
    const y = door.config.floor + 1.26;
    for (const offset of [1.25, -1.25, .90, -.90, 1.7, -1.7]) {
      this.target.set(x, y, this.eye.z + offset);
      if (!this.clearsFrontView(this.target, camera) || !this.canFloat(this.target, collision)) continue;
      this.position.copy(this.target);
      this.velocity.set(0, 0, 0);
      this.object.visible = true;
      this.needsClassroomExit = false;
      return true;
    }
    return false;
  }

  clearsFrontView(point, camera) {
    this.viewPoint.copy(point).applyMatrix4(camera.matrixWorldInverse);
    if (this.viewPoint.z >= BODY_RADIUS) return true;
    const depth = Math.max(0, -this.viewPoint.z);
    const centerClearance = BODY_RADIUS + .24 * depth;
    return Math.abs(this.viewPoint.x) >= centerClearance
      || Math.abs(this.viewPoint.y) >= MODEL_HEIGHT * .58 + .16 * depth;
  }

  clearPath(target, collision) {
    const samples = Math.ceil(this.position.distanceTo(target) / .24);
    for (let i = 1; i <= samples; i++) {
      this.probe.lerpVectors(this.position, target, i / samples);
      if (!this.canFloat(this.probe, collision)) return false;
    }
    return true;
  }

  follow(target, dt, collision, clearingView) {
    const speed = clearingView ? 4.8 : 3.9;
    this.desiredVelocity.copy(target).sub(this.position)
      .multiplyScalar(clearingView ? 5.4 : 3.2).clampLength(0, speed);
    this.velocity.lerp(this.desiredVelocity, 1 - Math.exp(-12 * dt));
    this.step.copy(this.velocity).multiplyScalar(dt).add(this.position);
    if (this.canFloat(this.step, collision)) this.position.copy(this.step);
    else this.velocity.multiplyScalar(Math.exp(-19 * dt));
  }

  update(camera, dt, voiceLevel, mood, collision) {
    const pose = EXPRESSIONS[mood] ?? REST;
    this.speechPhase += dt * pose.tempo;
    this.energy = THREE.MathUtils.damp(this.energy, voiceLevel, 12, dt);
    this.floatTime += dt;
    camera.getWorldPosition(this.eye);
    const last = this.trail.at(-1);
    if (!last || last.distanceToSquared(this.eye) > .22 ** 2) {
      this.trail.push(this.eye.clone());
      if (this.trail.length > 64) this.trail.shift();
    }
    camera.getWorldDirection(this.heading);
    if (this.heading.x ** 2 + this.heading.z ** 2 > .0025) {
      const preferredAngle = Math.atan2(this.heading.z, this.heading.x) - .69;
      const currentAngle = this.followAngle ?? preferredAngle;
      const delta = preferredAngle - currentAngle;
      const shortestTurn = Math.atan2(Math.sin(delta), Math.cos(delta));
      this.followAngle = currentAngle + shortestTurn * (1 - Math.exp(-6 * dt));
    }
    this.followAngle ??= -Math.PI / 2 - .69;
    const lift = .065 * Math.sin(this.floatTime * 2.2)
      + this.energy * (pose.lift + .013 * Math.sin(this.speechPhase));
    let advanced = this.needsClassroomExit && this.appearInCorridor(camera, collision);
    const needsSideStep = this.object.visible && !this.clearsFrontView(this.position, camera);
    // Hold a spot beside the player and tuck in closer in narrow spaces.
    for (const [distance, turn, height] of [
      [1.50, 0, .22], [1.0, -.12, .16], [.85, -.65, .12],
      [1.50, 1.20, .22], [1.0, 1.32, .16], [.85, 1.85, .12],
      [1.15, 0, -.51], [1.15, 1.20, -.51], [.94, Math.PI, -.13],
    ]) {
      if (advanced || this.needsClassroomExit) break;
      const angle = this.followAngle + turn;
      this.target.set(this.eye.x + distance * Math.cos(angle), this.eye.y + height - .09 + lift,
        this.eye.z + distance * Math.sin(angle));
      if (!this.clearsFrontView(this.target, camera) || !this.canFloat(this.target, collision)) continue;
      if (!this.object.visible) {
        this.position.copy(this.target);
        this.object.visible = true;
        advanced = true;
        break;
      }
      if (!this.clearPath(this.target, collision)) continue;
      this.follow(this.target, dt, collision, needsSideStep);
      advanced = true;
      break;
    }
    if (!this.object.visible) return;
    if (!advanced && !this.needsClassroomExit) {
      // The player already found the opening. Reuse that route at a lower height
      // so Pai fits beneath the door frame and stays below the crosshair.
      for (let i = this.trail.length - 1; i >= 0; i--) {
        this.target.copy(this.trail[i]);
        this.target.y += -.48 + lift * .35;
        const distance = this.target.distanceToSquared(this.position);
        if (distance > 4 ** 2 || distance < .12 ** 2 || !this.clearPath(this.target, collision)) continue;
        this.follow(this.target, dt, collision, needsSideStep);
        advanced = true;
        break;
      }
    }
    if (!advanced) this.velocity.multiplyScalar(Math.exp(-12 * dt));
    const dx = this.eye.x - this.position.x, dz = this.eye.z - this.position.z;
    const yaw = Math.atan2(dx, dz);
    const current = this.object.rotation.y;
    const turn = Math.atan2(Math.sin(yaw - current), Math.cos(yaw - current));
    this.object.rotation.set(FRONT_PITCH, current + turn * (1 - Math.exp(-9 * dt)), 0, 'YXZ');
    this.inverseRotation.copy(this.object.quaternion).invert();
    this.lighting.eye.value.set(Math.sin(yaw), 0, Math.cos(yaw)).applyQuaternion(this.inverseRotation);
    this.lighting.right.value.set(Math.cos(yaw), 0, -Math.sin(yaw)).applyQuaternion(this.inverseRotation);
    this.lighting.up.value.set(0, 1, 0).applyQuaternion(this.inverseRotation);
    this.object.scale.setScalar(1 + .035 * this.energy);
  }
}
