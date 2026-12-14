export const INTRO_SECONDS = 4;
export const ANNOUNCEMENT_SECONDS = 8.5;
const OXYGEN_LOSS_PER_SECOND = 2;

export function isMainForecourt({x, y, z}, outerDoors) {
  // The forecourt starts past the outer door line, outside the vestibule.
  return y >= 1.4 && y <= 2.95 && x >= 14.1 && z >= 16.7 && z <= 27.5 &&
    outerDoors.some(({config}) => x <= config.min[0] - .22);
}

export class FireEscapeStory {
  constructor() {
    this.reset();
  }

  reset() {
    this.step = 1;
    this.elapsed = 0;
    this.alarm = false;
    this.announced = false;
    this.smokeSeconds = 0;
    this.completed = false;
    this.leftClassroom = false;
    this.oxygen = 100;
  }

  get exhausted() { return this.oxygen === 0; }

  updateOxygen(dt, smoke, crouched, covered, inCorridor = false) {
    if (smoke && (!covered || ((inCorridor || smoke === 'dense') && !crouched))) {
      this.oxygen = Math.max(0, this.oxygen - OXYGEN_LOSS_PER_SECOND * dt);
    }
  }

  get canSelectBelongings() {
    return this.alarm && this.step <= 2;
  }

  update(dt, {doorOpened = false, crossedClassroomDoor = false, passedCorridor = false, crossedMainExit = false, announcementPlaying = false}) {
    this.elapsed += dt;
    this.leftClassroom ||= crossedClassroomDoor;
    if (this.alarm) this.smokeSeconds += dt;
    if (this.step === 1) {
      if (this.elapsed >= INTRO_SECONDS) this.alarm = true;
      if (this.elapsed >= INTRO_SECONDS + ANNOUNCEMENT_SECONDS && !announcementPlaying) {
        this.announced = true;
        this.step = 2;
      }
    } else if (this.step === 2 && (doorOpened || this.leftClassroom)) {
      this.step = 3;

    } else if (this.step >= 3 && this.step < 5 && this.leftClassroom && crossedMainExit) {
      this.step = 5;
    } else if (this.step === 3 && this.leftClassroom && passedCorridor) {
      this.step = 4;
    }
  }


  reportEmergency(number, {school = false, fire = false} = {}) {
    if (this.step !== 5 || this.completed || number !== '119' || !school || !fire) return false;
    this.completed = true;
    return true;
  }
}
