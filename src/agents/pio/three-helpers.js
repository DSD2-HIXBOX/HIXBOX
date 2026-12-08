// Three.js와 함께 쓸 때의 도우미. three를 직접 불러오지 않으므로(의존성 없음) 어떤 버전과도 같이 쓸 수 있음.
// 삐오는 3D 장면 안의 물체가 아니라 캔버스 위에 얹힌 2D 층이므로,
// 3D 공간의 한 점 앞에 삐오를 세우고 싶으면 그 점을 화면 좌표로 바꿔 pio.moveTo(x, y)에 넘기면 됨.

/**
 * 3D 공간의 점을 화면 좌표(clientX, clientY)로 바꿈.
 * @param {THREE.Vector3} worldPosition  3D 공간의 점(바뀌지 않게 복사해서 씀)
 * @param {THREE.Camera}  camera         장면을 그리는 카메라
 * @param {HTMLElement}   domElement     렌더러의 캔버스(renderer.domElement)
 * @returns {{ x:number, y:number, visible:boolean }}  visible: 카메라 앞, 화면 안에 있는지
 */
export function worldToScreen(worldPosition, camera, domElement) {
  const p = worldPosition.clone().project(camera);       // -1 ~ 1 범위의 화면 좌표
  const rect = domElement.getBoundingClientRect();
  return {
    x: rect.left + ((p.x + 1) / 2) * rect.width,
    y: rect.top + ((1 - p.y) / 2) * rect.height,
    visible: p.z > -1 && p.z < 1 && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1
  };
}
