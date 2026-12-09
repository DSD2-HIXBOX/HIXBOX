
export const paiLines = {
  stairs: {text: '얼른 대피하자!', file: 'fire-pai-stairs.wav'},
  elevator: {text: '화재가 났을 때 엘레베이터로 이동하면 안 돼!', file: 'fire-pai-elevator.wav'},
  smoke: {text: '연기가 자욱할 때는 허리를 숙여야해!', file: 'fire-pai-smoke.wav'},
  route: {text: '그 쪽으로 가면 안돼! 오른쪽 복도로 가자!', file: 'fire-pai-route.wav'},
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
    this.smokeWarned = false;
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

  update(dt, smoke, crouched, route) {
    if (smoke !== 'dense' || crouched) {
      this.standingSeconds = 0;
      this.smokeWarned = false;
    } else if (!this.smokeWarned) {
      this.standingSeconds += dt;
      if (this.standingSeconds + 1e-9 >= 10) {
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
