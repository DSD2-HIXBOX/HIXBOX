import { Box3, Group, Mesh, Object3D, PropertyBinding, Vector3 } from 'three';

const frameNode = 'batch:103:NORMAL,POSITION,TEXCOORD_0:2:2:-1';
const whiteFrameNode = 'batch:12:NORMAL,POSITION,TEXCOORD_0:2:2:-1';
const whiteFrames = [
  new Box3(new Vector3(30.864, 6.994, -7.303), new Vector3(30.897, 8.097, -6.359)),
  new Box3(new Vector3(30.865, 6.994, -2.803), new Vector3(30.898, 8.097, -1.859)),
];
export const classroomWindowOpening = new Box3(
  new Vector3(30.834, 6.994, -8.203),
  new Vector3(30.867, 8.097, -7.260),
);
const openOffset = 0.9;
const closeTime = 0.85;

function matchClassroomWindowWood(root, woodFrame, woodIndices) {
  const whiteFrame = root.getObjectByName(PropertyBinding.sanitizeNodeName(whiteFrameNode));
  if (!whiteFrame?.isMesh || !whiteFrame.geometry.index) return;

  const wood = woodFrame.geometry.attributes;
  const reference = [...new Set(woodIndices)].map(index => ({
    index,
    point: new Vector3().fromBufferAttribute(wood.position, index).applyMatrix4(woodFrame.matrixWorld),
    normal: new Vector3().fromBufferAttribute(wood.normal, index),
  }));
  const geometry = whiteFrame.geometry;
  const remaining = [];
  const sections = whiteFrames.map(bounds => ({ bounds, indices: [] }));
  const vertices = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < geometry.index.count; i += 3) {
    const triangle = vertices.map((point, corner) => {
      const index = geometry.index.getX(i + corner);
      point.fromBufferAttribute(geometry.attributes.position, index).applyMatrix4(whiteFrame.matrixWorld);
      return index;
    });
    const section = sections.find(({ bounds }) => vertices.every(point => bounds.containsPoint(point)));
    (section?.indices ?? remaining).push(...triangle);
  }

  const point = new Vector3(), normal = new Vector3();
  const referenceCenter = classroomWindowOpening.getCenter(new Vector3());
  for (const { bounds, indices } of sections) {
    if (!indices.length) continue;
    const selected = geometry.clone();
    selected.setIndex(indices);
    const trim = selected.toNonIndexed();
    selected.dispose();
    const offset = referenceCenter.clone().sub(bounds.getCenter(new Vector3()));
    const { position, normal: trimNormals, uv } = trim.attributes;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(whiteFrame.matrixWorld).add(offset);
      normal.fromBufferAttribute(trimNormals, i);
      let nearest = reference[0].index;
      let best = Infinity;
      for (const candidate of reference) {
        const error = candidate.point.distanceToSquared(point) + 0.02 * (1 - candidate.normal.dot(normal));
        if (error < best) {
          best = error;
          nearest = candidate.index;
        }
      }
      uv.setXY(i, wood.uv.getX(nearest), wood.uv.getY(nearest));
    }
    const coveredFrame = new Mesh(trim, woodFrame.material);
    coveredFrame.name = 'ClassroomWindowWoodTrim';
    whiteFrame.add(coveredFrame);
  }
  whiteFrame.geometry = geometry.clone();
  whiteFrame.geometry.setIndex(remaining);
}

export function installClassroomWindow(root) {
  const frame = root.getObjectByName(PropertyBinding.sanitizeNodeName(frameNode));
  const pane = root.getObjectByName(PropertyBinding.sanitizeNodeName('node:7982'));
  if (!frame?.isMesh || !pane?.isMesh || !frame.geometry.index) return null;

  root.updateMatrixWorld(true);
  const { geometry } = frame;
  const position = geometry.attributes.position;
  const point = new Vector3();
  const stationary = [], sliding = [];
  for (let i = 0; i < geometry.index.count; i += 3) {
    const triangle = [geometry.index.getX(i), geometry.index.getX(i + 1), geometry.index.getX(i + 2)];
    const isSash = triangle.every(index => classroomWindowOpening.containsPoint(
      point.fromBufferAttribute(position, index).applyMatrix4(frame.matrixWorld),
    ));
    (isSash ? sliding : stationary).push(...triangle);
  }
  if (!sliding.length || !stationary.length) return null;

  matchClassroomWindowWood(root, frame, sliding);

  const sashGeometry = geometry.clone();
  sashGeometry.setIndex(sliding);
  const trim = new Mesh(sashGeometry.toNonIndexed(), frame.material);
  sashGeometry.dispose();
  trim.name = 'ClassroomWindowSash';
  frame.add(trim);
  frame.geometry = geometry.clone();
  frame.geometry.setIndex(stationary);

  const sash = new Group();
  sash.name = 'ClassroomSlidingWindow';
  root.add(sash);
  sash.attach(pane);
  sash.attach(trim);

  let progress = 0;
  let closing = false;
  const target = new Object3D();
  target.userData.interactionLabel = () => 'E : 창문 닫기';
  target.userData.onInteract = () => { closing = true; };
  sash.position.z = openOffset;

  return {
    openingBounds: classroomWindowOpening,
    get isOpen() { return progress < 1; },
    get admitsRain() { return !closing; },
    nearby({ x, y, z }) {
      return progress < 1 && x >= 30.87 && x <= 32.65 &&
        Math.abs(y - 5.7496) < 0.4 && Math.abs(z + 7.73) < 1.12 ? target : null;
    },
    update(dt) {
      if (!closing || progress === 1) return;
      progress = Math.min(1, progress + dt / closeTime);
      const eased = progress * progress * (3 - 2 * progress);
      sash.position.z = openOffset * (1 - eased);
    },
    reset() {
      closing = false;
      progress = 0;
      sash.position.z = openOffset;
    },
  };
}
