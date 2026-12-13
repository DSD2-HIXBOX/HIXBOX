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
// The second pane in the left bank repeats the right bank on the same two tracks.
const leftWindowOpening = classroomWindowOpening.clone().translate(new Vector3(0.00067, 0, 4.5));
export const classroomSashes = [
  { paneName: 'node:7982', bounds: classroomWindowOpening },
  { paneName: 'node:7950', bounds: leftWindowOpening },
  {
    paneName: 'node:7954',
    bounds: new Box3(new Vector3(30.864, 6.994, -5.543), new Vector3(30.897, 8.097, -4.599)),
    rearTrackOffset: -0.062,
  },
];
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

export function installClassroomWindows(root) {
  const frame = root.getObjectByName(PropertyBinding.sanitizeNodeName(frameNode));
  if (!frame?.isMesh || !frame.geometry.index) throw new Error('교실 창틀을 찾지 못했습니다.');

  const windows = classroomSashes.map(({ paneName, bounds, rearTrackOffset }) => ({
    pane: root.getObjectByName(PropertyBinding.sanitizeNodeName(paneName)),
    bounds, rearTrackOffset,
    indices: [],
  }));
  root.updateMatrixWorld(true);
  const { geometry } = frame;
  const position = geometry.attributes.position;
  const points = [new Vector3(), new Vector3(), new Vector3()];
  const stationary = [];
  for (let i = 0; i < geometry.index.count; i += 3) {
    const triangle = points.map((point, corner) => {
      const index = geometry.index.getX(i + corner);
      point.fromBufferAttribute(position, index).applyMatrix4(frame.matrixWorld);
      return index;
    });
    const section = windows.find(({ bounds }) => points.every(point => bounds.containsPoint(point)));
    (section?.indices ?? stationary).push(...triangle);
  }
  if (windows.some(({ pane, indices }) => !pane?.isMesh || !indices.length)) {
    throw new Error('교실의 슬라이딩 창문을 찾지 못했습니다.');
  }

  matchClassroomWindowWood(root, frame, windows[0].indices);
  frame.geometry = geometry.clone();
  frame.geometry.setIndex(stationary);
  return windows.map(({ pane, bounds, indices, rearTrackOffset }) =>
    installSash(root, frame, geometry, pane, bounds, indices, rearTrackOffset));
}

function installSash(root, frame, geometry, pane, openingBounds, sliding, rearTrackOffset = 0) {
  const sashGeometry = geometry.clone();
  sashGeometry.setIndex(sliding);
  const trim = new Mesh(sashGeometry.toNonIndexed(), frame.material);
  sashGeometry.dispose();
  trim.name = 'ClassroomWindowSash';
  frame.add(trim);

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
  sash.position.set(rearTrackOffset, 0, openOffset);

  const centerZ = (openingBounds.min.z + openingBounds.max.z) / 2;
  return {
    target, openingBounds, centerZ,
    get isOpen() { return progress < 1; },
    get admitsRain() { return !closing; },
    nearby({ x, y, z }) {
      return progress < 1 && x >= 30.87 && x <= 32.65 &&
        Math.abs(y - 5.7496) < 0.4 && Math.abs(z - centerZ) < 1.12 ? target : null;
    },
    update(dt) {
      if (!closing || progress === 1) return;
      progress = Math.min(1, progress + dt / closeTime);
      const eased = progress * progress * (3 - 2 * progress);
      sash.position.z = openOffset * (1 - eased);
      // Keep the fourth pane behind the third until it seats in its original jamb.
      sash.position.x = rearTrackOffset * Math.min(1, sash.position.z / 0.04);
    },
    reset() {
      closing = false;
      progress = 0;
      sash.position.set(rearTrackOffset, 0, openOffset);
    },
  };
}
