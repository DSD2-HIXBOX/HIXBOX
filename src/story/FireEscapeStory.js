export const INTRO_SECONDS = 4;
export const ANNOUNCEMENT_SECONDS = 8.5;
export const WINDOW_SECONDS = 1;
const OXYGEN_LOSS_PER_SECOND = 2;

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
    this.windowFocus = 0;
    this.completed = false;
    this.leftClassroom = false;
    this.oxygen = 100;
  }

  updateOxygen(dt, smoke, crouched, covered) {
    if (smoke && (!covered || (smoke === 'dense' && !crouched))) {
      this.oxygen = Math.max(0, this.oxygen - OXYGEN_LOSS_PER_SECOND * dt);
    }
  }

  get canSelectBelongings() {
    return this.alarm && this.step <= 2;
  }

  update(dt, {nearDoor, doorOpened = false, lookingAtWindow, crossedClassroomDoor = false, passedCorridor = false, announcementPlaying = false}) {
    this.elapsed += dt;
    this.leftClassroom ||= crossedClassroomDoor;
    if (this.alarm) this.smokeSeconds += dt;
    if (this.step === 1) {
      if (this.elapsed >= INTRO_SECONDS) this.alarm = true;
      if (this.elapsed >= INTRO_SECONDS + ANNOUNCEMENT_SECONDS && !announcementPlaying) {
        this.announced = true;
        this.step = 2;
      }
    } else if (this.step === 2 && (nearDoor || doorOpened)) {
      this.step = 3;
    } else if (this.step === 3) {
      this.windowFocus = lookingAtWindow ? Math.min(WINDOW_SECONDS, this.windowFocus + dt) : 0;
      if (this.windowFocus >= WINDOW_SECONDS) this.step = 4;
    } else if (this.step === 4 && this.leftClassroom && passedCorridor) {
      this.completed = true;
    }
  }
}
