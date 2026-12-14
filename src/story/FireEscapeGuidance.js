

export const paiLines = {
  oxygen: {mood: 'urgent', text: '산소가 줄어들고 있어!', file: 'fire-pai-oxygen.wav'},
  report: {mood: 'urgent', text: '이제 얼른 신고하자!', file: 'fire-pai-report.wav'},
  praise: {mood: 'praise', text: '정말 잘했어!', file: 'fire-pai-praise.wav'},
  belonging: {mood: 'guide', text: "가방은 두고 가도 괜찮아. 우리 먼저 안전한 곳으로 가자!", file: 'fire-pai-belonging.wav'},
  classroom: {mood: 'urgent', text: "화재경보가 울렸어. 나랑 같이 차분히 교실 밖으로 나가 보자.", file: 'fire-pai-classroom.wav'},
  stairs: {mood: 'guide', text: "천천히 내려가자!", file: 'fire-pai-stairs.wav'},
  elevator: {mood: 'warning', text: "잠깐, 화재가 났을 때 엘리베이터를 타면 위험해. 우리 계단으로 가자!", file: 'fire-pai-elevator.wav'},
  smoke: {mood: 'urgent', text: "연기가 짙어졌어. 허리를 낮추고, 나랑 같이 움직이자.", file: 'fire-pai-smoke.wav'},
  route: {mood: 'warning', text: "잠깐! 다른 길로 가보자!", file: 'fire-pai-route.wav'},
};

export function corridorRoute(position, door) {
  const {x, z} = door.openingCenter;
  if (Math.abs(position.y - door.config.floor) > .4 || position.x < x + .25) return null;
  const alongCorridor = position.z - z;
  const acrossCorridor = position.x - x;
  // Looking out of the classroom along +X, the right-hand corridor runs along +Z.
  if (acrossCorridor > 2.6 || alongCorridor <= -.9) return 'wrong';
  if (alongCorridor >= .9) return 'right';
  return null;
}

export class FireEscapeGuidance {
  reset() {
    this.standingSeconds = 0;
    this.inCorridor = false;
    this.smokeWarned = false;
    this.oxygenWarned = false;
    this.routeWarned = false;
    this.stairsReached = false;
    this.pending = [];
  }

  constructor() {
    this.reset();
  }

  reachStairs(position, floor) {
    // The north staircase is beyond the elevator shaft at z = 14.35.
    if (this.stairsReached || Math.abs(position.y - floor) > .35 ||
        position.x < 36.8 || position.x > 41.6 || position.z < 14.6 || position.z > 21.7) return;
    this.stairsReached = true;
    this.pending.push('stairs');
  }

  warnOxygen(previous, remaining) {
    if (this.oxygenWarned || previous <= 45 || remaining > 45) return;
    this.oxygenWarned = true;
    this.pending.unshift('oxygen');
  }

  update(dt, smoke, crouched, route, inCorridor = false) {
    if (inCorridor !== this.inCorridor) {
      this.inCorridor = inCorridor;
      this.standingSeconds = 0;
      this.smokeWarned = false;
    }
    if (smoke !== 'dense' || crouched) {
      this.standingSeconds = 0;
      this.smokeWarned = false;
    } else if (!this.smokeWarned) {
      this.standingSeconds += dt;
      if (this.standingSeconds + 1e-9 >= (inCorridor ? 5 : 10)) {
        this.smokeWarned = true;
        this.pending.push('smoke');
      }
    }

    if (route === 'right') this.routeWarned = false;
    else if (route === 'wrong' && !this.routeWarned) {
      this.routeWarned = true;
      this.pending.push('route');
    }
  }
}
