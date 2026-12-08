// 모션 수치 — 테스트 페이지에서 쓰던 값 그대로.
// 거리(%)는 캐릭터 키 기준, 각도는 도(°), 시간은 ms
export const MOTION = {
  float:  { low: 1.2, high: -2.6, halfPeriod: 1800 },          // 아래 1.2% ↔ 위 2.6%, 한쪽 1.8초
  tilt:   { angle: 3.5, duration: 2200, gapMin: 3500, gapMax: 7500 }, // 3.5~7.5초마다 한 번 기울기
  bounce: { height: 13, secondHeight: 5, squash: 0.07, duration: 900 },
  greet:  { angles: [-7, 6, -6, 5], shift: 2, duration: 2700 }, // 몸을 좌우로 네 번 흔들기
  wave:   { rest: 8, up: -112, down: -74, swings: 3, raise: 0.17, lower: 0.15 }, // 오른팔: 들기 → 3번 흔들기 → 내리기
  warn:   { shake: 1.6, shakeDuration: 520, blinkPeriod: 460, blinks: 5 },
  run: {
    speed: 3.1,          // 1초에 자기 키의 3.1배 거리
    accelTime: 0.22,     // 최고 속도까지 걸리는 시간(초)
    stepLength: 0.5,     // 키의 0.5배마다 한 걸음
    legLift: 4,          // 발을 드는 높이(키의 %)
    legReach: 3.5,       // 옆으로 달릴 때 발이 앞뒤로 나가는 거리(몸 너비의 %)
    bob: 1.0,            // 걸음마다 몸이 살짝 들리는 높이(키의 %)
    armSwing: 20,        // 옆으로 달릴 때 팔이 앞뒤로 흔들리는 각도(발과 반대 박자)
    armFlap: 8,          // 정면·뒷모습으로 달릴 때 팔이 좌우로 흔들리는 각도
    lean: 6,             // 옆으로 달릴 때 앞으로 숙이는 각도
    farScale: 0.24,      // 화면 위쪽(멀리) 갔을 때 크기 = 제자리 크기의 24%
    nearScale: 0.40,     // 화면 아래쪽(가까이) 왔을 때 크기 = 40%
    swapScale: 0.7,      // 이 크기보다 작아지면 16방향 그림으로 바꿈
    turnFast: 720,       // 방향을 돌리는 속도(초당 각도): 많이 돌아야 할 때
    turnSlow: 200        //                              거의 다 돌았을 때
  },
  enter: { duration: 320, fromScale: 0.7 },   // 등장·퇴장(새로 추가): 발밑을 축으로 커지며 나타남
  exit:  { duration: 240, toScale: 0.7 }
};
