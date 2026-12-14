import * as THREE from 'three';
import {PCInput} from '../input/PCInput.js';
import {ExploreInteraction} from '../explore/ExploreInteraction.js';
import {SmoothEye} from '../explore/SmoothEye.js';
import {furnishFireClassroom} from './FireEscapeClassroom.js';
import {FireEscapeAudio} from './FireEscapeAudio.js';
import {finishFireElevator} from './FireEscapeElevator.js';
import {FireEscapeEffects} from './FireEscapeEffects.js';
import {FireEscapeGuidance, corridorRoute, paiLines} from './FireEscapeGuidance.js';
import {FireEscapePai} from './FireEscapePai.js';
import {FireEscapeSleeve} from './FireEscapeSleeve.js';
import {createReportPhone} from './FireEscapeReportPhone.js';
import {createFireTruck} from './FireEscapeTruck.js';
import {FireEscapeStory, isMainForecourt} from './FireEscapeStory.js';
import {fireEscapeStages, evaluateFireEscape} from './FireEscapeUI.js';
import {accents} from '../common-ui/config.js';
import {createCommonUI} from '../common-ui/index.js';
import {createOutlines} from '../common-ui/outline.js';
import {createSelectionTargets} from '../common-ui/selection-targets.js';
import {loadFireEscapeWorld} from './FireEscapeWorld.js';
import './FireEscape.css';

const element = id => document.getElementById(id);
const setStatus = text => { element('load-status').textContent = text; };
const STANDING_EYE = 1.6;
const LOW_EYE = 1.12;
const LOW_HEIGHT = 1.22;
const SCENARIO = 'fire-escape';
const FIRE_EFFECT_LAYER = 1;

async function main() {
  const canvas = element('scene');
  const audio = new FireEscapeAudio();
  const [world] = await Promise.all([loadFireEscapeWorld(canvas, setStatus), audio.preload(Object.values(paiLines).map(({file}) => file))]);
  const {renderer, scene, camera, rig, collision, classroomDoor} = world;
  furnishFireClassroom(scene, world.interactionWorld.root, collision, world.spawn.y);
  const story = new FireEscapeStory();
  const guidance = new FireEscapeGuidance();
  let guidancePlayback;
  const truck = createFireTruck(scene, position => audio.playFireEngineSiren(position));
  const actions = new Set();
  const pai = await FireEscapePai.load();
  pai.classroomDoor = classroomDoor;
  pai.object.traverse(object => object.layers.set(FIRE_EFFECT_LAYER));
  scene.add(pai.object);
  const sleeve = new FireEscapeSleeve();
  const effects = new FireEscapeEffects(scene, classroomDoor, world.interactionWorld.root);
  // Smoke and other non-depth-writing effects must not become solid in the outline depth pass.
  effects.root.traverse(object => {
    if (object.material?.depthWrite === false) object.layers.set(FIRE_EFFECT_LAYER);
  });
  camera.layers.enable(FIRE_EFFECT_LAYER);
  const stairGuide = new THREE.Group();
  const stairHighlight = new THREE.MeshBasicMaterial({
    color: accents[SCENARIO], transparent: true, opacity: .72, depthWrite: false, toneMapped: false,
  });
  // Floor and first tread of the existing north staircase on the starting floor.
  for (const [x, drop, z, width, length] of [
    [37.04, 0, 18.23, .40, .085],
    [37.48, .15, 19.94, .075, 2.8],
  ]) {
    const marker = new THREE.Mesh(new THREE.BoxGeometry(width, .012, length), stairHighlight);
    marker.position.set(x, world.spawn.y - .004 - drop + .018, z);
    stairGuide.add(marker);
  }
  stairGuide.visible = false;
  scene.add(stairGuide);
  const outlines = createOutlines(accents[SCENARIO]);
  const selection = createSelectionTargets(outlines);
  const ui = createCommonUI({
    scenario: SCENARIO,
    extraControls: [['C', '낮은 자세'], ['F', '소매로 입 가리기'], ['R', '재시작'], ['V', '휴대폰 꺼내기']],
    playWarning: null,
    onPause(paused) {
      if (paused) {
        showPlaying(false);
        if (document.pointerLockElement === canvas) document.exitPointerLock();
      } else {
        begin();
      }
    },
    onInputLock(locked) {
      inputLocked = locked;
      pc.keys.clear();
      if (locked) ui.hint(null);
    },
    onRestart: reset,
    onHome: () => location.assign('./'),
    onVolume: volume => audio.setVolume(volume),
    evaluate: evaluateFireEscape,
  });

  const phone = createReportPhone(canvas.parentElement.querySelector('.hix-ui'), {
    onReport(number, keywords) {
      if (!story.reportEmergency(number, keywords)) return false;
      ui.hint(null);
      recordAction('reported-fire');
      return true;
    },

    onClose: begin,
    onReceipt() {
      guidancePlayback?.stop();
      guidance.pending.length = 0;
      begin(true);
      playPai('praise');
      truck.summon();
    },
  });
  const oxygen = document.createElement('section');
  oxygen.className = 'hix-panel fire-oxygen';
  oxygen.innerHTML = '<strong>산소</strong><meter min="0" max="100" value="100" aria-label="남은 산소"></meter><div class="fire-oxygen-tube" aria-hidden="true"><div class="fire-oxygen-liquid"></div></div><span class="fire-oxygen-value">100%</span>';
  canvas.parentElement.querySelector('.hix-ui').append(oxygen);
  const oxygenMeter = oxygen.querySelector('meter');
  const oxygenLabel = oxygen.querySelector('span');

  function updateOxygenHUD(losingOxygen = false) {
    oxygen.classList.toggle('is-draining', losingOxygen);
    const value = Math.ceil(story.oxygen);
    oxygenMeter.value = value;
    oxygenLabel.textContent = value + '%';
    oxygen.style.setProperty('--oxygen', value + '%');
  }

  const smoothEye = new SmoothEye(STANDING_EYE);
  const doorTargets = world.interactionWorld.targets;
  const landing = world.elevator.landings.find(({floor}) => Math.abs(floor - world.spawn.y) < .1);
  finishFireElevator(landing, accents[SCENARIO]);
  const exits = world.doors.doors.filter(door => door.id.startsWith('exit-'));

  // The ground-floor north vestibule has two inner and two outer door sets.
  const mainEntrance = exits.filter(door => ['exit-6', 'exit-7', 'exit-8', 'exit-9'].includes(door.id));
  const outerMainDoors = mainEntrance.filter(door => door.id === 'exit-8' || door.id === 'exit-9');
  const exitByTarget = new Map(exits.flatMap(door => door.leaves.map(({pivot}) => [pivot, door])));
  const canUseExit = door => story.leftClassroom && Math.abs(rig.position.y - door.config.floor) < .4;
  const corridorTargets = [...doorTargets, ...landing.targets, ...exitByTarget.keys()];
  for (const target of landing.targets) {
    target.userData.interaction = '엘리베이터 타기';
    target.userData.onInteract = () => {
      recordAction('selected-elevator');
      if (guidancePlayback?.line !== 'elevator' && !guidance.pending.includes('elevator')) {
        guidance.pending.unshift('elevator');
      }
    };
  }
  const allTargets = [...doorTargets, ...effects.belongingTargets];
  const isClassroomDoor = target => doorTargets.includes(target);
  const interactionWorld = {
    ...world.interactionWorld,
    acceptTransparentHit({object}) {
      // Clear glass is a valid aim surface only on the operable exit leaves.
      for (let node = object; node; node = node.parent) {
        const door = exitByTarget.get(node);
        if (door) return canUseExit(door);
      }
      return false;
    },
  };
  const interaction = new ExploreInteraction(interactionWorld, () => {});
  selection.setDefaults([...classroomDoor.leaves.map(({pivot: target}) => ({
    target,
    group: classroomDoor,
    canInteract: () => story.alarm,
  })), ...landing.targets.map(target => ({
    target,
    group: landing,
    isSelectable: () => story.leftClassroom,
    canInteract: () => story.leftClassroom,
  })), ...Array.from(exitByTarget, ([target, door]) => ({
    target,
    group: door,
    isSelectable: () => canUseExit(door),
    canInteract: () => canUseExit(door),
  })), {
    target: stairGuide,
    isSelectable: () => guidance.stairsReached,
    canInteract: () => false,
  }]);
  const belongingChoices = effects.belongingObjects.map(target => ({
    target,
    canInteract: () => story.canSelectBelongings,
  }));
  for (const {target} of belongingChoices) {
    target.userData.interaction = '소지품';
    target.userData.onInteract = () => {
      recordAction('selected-belonging');
      if (!guidance.pending.includes('belonging') && guidancePlayback?.line !== 'belonging') {
        guidance.pending.push('belonging');
      }
    };
  }
  const previousPosition = new THREE.Vector3();
  let started = false;
  let playing = false;
  let inputLocked = false;
  let previousTime = 0;

  const posture = {
    crouched: false,
    crouchSpeed: 1,
    updatePC() {},
    toggle() {
      if (!playing || inputLocked) return;
      posture.crouched = !posture.crouched;
      audio.select();
    },
  };

  function updatePosture(dt) {
    const target = posture.crouched ? LOW_HEIGHT : 1.7;
    const previousHeight = collision.height;
    collision.height += THREE.MathUtils.clamp(target - previousHeight, -.92 * dt, .92 * dt);
    if (collision.height > previousHeight && collision.blocked(rig.position.x, rig.position.y, rig.position.z)) {
      collision.height = previousHeight;
      posture.crouched = true;
    }
    smoothEye.height = STANDING_EYE - (1.7 - collision.height);
  }

  function showPlaying(locked) {
    if (phone.open) return;
    const wasPlaying = playing;
    playing = locked && !story.exhausted && !ui.paused && (document.pointerLockElement === canvas || (story.completed && pc.dragMode));
    previousTime = 0;
    pc.keys.clear();
    if (playing) {
      element('menu').hidden = true;
      audio.unlock();
    } else {
      audio.suspend();
      canvas.removeAttribute('data-aimed');
      ui.hint(null);
      if (wasPlaying) ui.pause();
    }
  }

  const pc = new PCInput(camera, canvas, interaction, showPlaying, posture);
  pc.onProtection = () => {
    if (playing && !inputLocked) sleeve.toggle();
    return true;
  };



  function recordAction(action) {
    if (actions.has(action)) return;
    actions.add(action);
    ui.record(action);
  }

  function updateGuidance(elapsed, smoke) {
    if (story.leftClassroom) guidance.reachStairs(rig.position, world.spawn.y);
    stairGuide.visible = guidance.stairsReached;
    const route = story.leftClassroom ? corridorRoute(rig.position, classroomDoor) : null;
    guidance.update(elapsed, smoke, posture.crouched, story.step >= 4 ? null : route,
      effects.isInCorridor(rig.position));

    if (guidance.smokeWarned) recordAction('upright-smoke');
    if (guidance.routeWarned) recordAction('wrong-route');
    if (guidancePlayback || audio.announcing) return;
    const next = guidance.pending.shift();

    if (next) playPai(next);
  }

  function playPai(next) {
    const {file, mood} = paiLines[next];
    const playback = audio.playGuidance(file, pai.position);
    playback.mood = mood;
    playback.line = next;
    guidancePlayback = playback;
    playback.finished.then(() => {
      if (guidancePlayback === playback) guidancePlayback = undefined;
    });
  }

  function reset() {
    phone.reset();
    truck.reset();
    actions.clear();
    guidance.reset();
    stairGuide.visible = false;
    guidancePlayback?.stop();
    guidancePlayback = undefined;
    pai.reset();
    story.reset();
    for (const door of landing.doorMeshes) door.material.emissiveIntensity = 0;
    updateOxygenHUD();
    audio.stop();
    effects.reset();
    sleeve.reset();
    world.doors.reset();
    rig.position.copy(world.spawn);
    collision.height = 1.7;
    posture.crouched = false;
    smoothEye.height = STANDING_EYE;
    smoothEye.reset(rig.position.y);
    camera.position.set(0, STANDING_EYE, 0);
    pc.keys.clear();
    pc.yaw = 0;
    pc.pitch = 0;
    pc.applyView();
    selection.setChoices();
    ui.reset();
    ui.mission(fireEscapeStages[0]);
  }

  function start() {
    if (started) {
      begin();
      return;
    }
    started = true;
    element('menu').hidden = true;
    element('restart').hidden = false;
    element('start').textContent = '계속하기';
    ui.show();
    ui.introduction();
  }

  function begin(allowDrag = false) {
    audio.unlock();
    pc.start().then(locked => {
      if (!locked && allowDrag && pc.dragMode) {
        showPlaying(true);
      } else if (!locked) {
        pc.dragMode = false;
        showPlaying(false);
        element('menu').hidden = false;
        setStatus('마우스 잠금을 허용한 뒤 계속하기를 눌러 주세요.');
      } else {
        showPlaying(true);
        if (story.alarm && story.step === 1 && !audio.alarm && !audio.announcing) audio.playAlarm(effects.alarm.position);
      }
    });
  }

  function aimedTarget() {
    if (!story.alarm) return null;
    interactionWorld.targets = story.leftClassroom ? corridorTargets : story.canSelectBelongings ? allTargets : doorTargets;
    interactionWorld.doors = story.leftClassroom
      ? [classroomDoor, ...exits.filter(canUseExit)]
      : [classroomDoor];
    camera.updateWorldMatrix(true, false);
    return interaction.fromCamera(camera);
  }

  function usableTarget(target) {
    const active = isClassroomDoor(target) || exitByTarget.has(target) || (story.leftClassroom && landing.targets.includes(target)) ||
      (story.canSelectBelongings && effects.belongingObjects.includes(target));
    return active && !inputLocked && selection.canInteract(target) ? target : null;
  }

  pc.onPrimary = () => {
    if (!playing || inputLocked) return true;
    const target = usableTarget(aimedTarget());
    if (target) {
      audio.unlock();
      interaction.activate(target);
      audio.select();
    }
    return true;
  };

  document.addEventListener('keydown', event => {
    if (!playing || inputLocked || event.repeat) return;

    if (event.code === 'KeyR') reset();
    if (event.code === 'KeyV' && story.step === 5 && !story.completed) {
      playing = false;
      pc.keys.clear();
      previousTime = 0;
      ui.hint(null);
      audio.suspend();
      phone.show();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
  });
  canvas.addEventListener('click', () => { if (pc.dragMode && story.completed) begin(true); });
  element('start').addEventListener('click', start);
  element('restart').addEventListener('click', () => {
    reset();
    begin();
  });
  element('fullscreen').addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setStatus('이 브라우저에서 전체 화면으로 전환할 수 없습니다.');
    }
  });
  window.addEventListener('pagehide', () => {
    phone.reset();
    guidancePlayback?.stop();
    audio.stop();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  });
  document.addEventListener('visibilitychange', () => {
    previousTime = 0;
    if (document.hidden) audio.suspend();
    else if (playing) audio.unlock();
  });

  function crossedClassroomExit(from, to) {
    const {x: thresholdX} = classroomDoor.openingCenter;
    const {min, max, floor} = classroomDoor.config;
    if (classroomDoor.progress <= 0 || from.x >= thresholdX || to.x < thresholdX) return false;
    const crossingZ = THREE.MathUtils.lerp(from.z, to.z, (thresholdX - from.x) / (to.x - from.x));
    return crossingZ >= min[2] && crossingZ <= max[2] && Math.abs(from.y - floor) < .3;
  }


  function crossedMainExit(from, to) {
    return outerMainDoors.some(door => {
      const {min, max, floor} = door.config;
      const outsideX = min[0] - .20;
      if (door.progress <= 0 || from.x < outsideX || to.x >= outsideX || Math.abs(from.y - floor) >= .4) return false;
      const z = THREE.MathUtils.lerp(from.z, to.z, (outsideX - from.x) / (to.x - from.x));
      return z >= min[2] && z <= max[2];
    });
  }

  reset();
  setStatus('화면과 조명을 준비하는 중…');
  await renderer.compileAsync(scene, camera);
  setStatus('교실에서 화재 대피를 시작합니다.');
  element('start').disabled = false;
  renderer.setAnimationLoop(time => {
    const elapsed = previousTime ? Math.min((time - previousTime) / 1000, 1) : 0;
    const dt = Math.min(elapsed, .05);
    previousTime = time;
    if (playing && !document.hidden) {
      updatePosture(dt);
      previousPosition.copy(rig.position);
      if (!inputLocked && story.alarm) pc.update(dt, rig, collision);
      smoothEye.update(Math.min(elapsed, .15), rig.position.y, camera);
      camera.updateWorldMatrix(true, false);
      audio.updateListener(camera);
      const alarmWasOn = story.alarm;
      const previousStep = story.step;
      const lowReady = collision.height <= LOW_HEIGHT && Math.abs(camera.position.y - LOW_EYE) < .025;

      const crossedClassroom = crossedClassroomExit(previousPosition, rig.position);
      if (crossedClassroom) pai.exitClassroom();
      pai.update(camera, dt, guidancePlayback?.level() ?? 0, guidancePlayback?.mood, collision);
      guidancePlayback?.update(pai.position);
      const crossedOutside = story.step >= 3 && story.step < 5 && story.leftClassroom &&
        (crossedMainExit(previousPosition, rig.position) || isMainForecourt(rig.position, outerMainDoors));
      if (crossedClassroom) recordAction('left-classroom');
      if (crossedOutside) recordAction('reached-outside');
      if (previousPosition.y > world.spawn.y - 2.8 && rig.position.y <= world.spawn.y - 2.8 &&
          collision.navigation.wells.some(({min, max}) => rig.position.x >= min[0] - .4 &&
            rig.position.x <= max[0] + .4 && rig.position.z >= min[2] - .4 && rig.position.z <= max[2] + .4)) {
        recordAction('descended-stairs');
      }
      story.update(elapsed, {
        doorOpened: classroomDoor.open, announcementPlaying: audio.announcing,
        crossedClassroomDoor: crossedClassroom,
        passedCorridor: effects.passedSmokeCorridor(rig.position) || rig.position.y < world.spawn.y - 2.8,
        crossedMainExit: crossedOutside,
      });
      ui.tick(elapsed * 1000);
      if (!alarmWasOn && story.alarm) {
        audio.playAlarm(effects.alarm.position);
        recordAction('heard-alarm');
        ui.warning(fireEscapeStages[0].caption);
        selection.setChoices(belongingChoices);
      }
      if (story.step !== previousStep) {
        const mission = fireEscapeStages[story.step - 1];
        if (story.step > previousStep + 1) ui.mission(mission);
        else ui.completeMission(mission);
        if (story.step === 2) ui.warning(null);
        selection.setChoices(story.canSelectBelongings ? belongingChoices : []);
        if (story.step === 2) guidance.pending.push('classroom');
        if (story.step === 5) guidance.pending.unshift('report');
      }
      effects.update(story, camera, elapsed);
      sleeve.update(Math.min(elapsed, .12));

      const smoke = effects.smokeAt(rig.position);
      const covered = sleeve.covering && sleeve.progress === 1;
      if (smoke) {
        recordAction('encountered-smoke');
        if (posture.crouched && lowReady && covered) recordAction('protected-in-smoke');
      }
      const previousOxygen = story.oxygen;
      story.updateOxygen(elapsed, smoke, posture.crouched && lowReady, covered, effects.isInCorridor(rig.position));
      const losingOxygen = story.oxygen < previousOxygen;
      if (story.exhausted) {
        updateOxygenHUD(false);
        guidance.pending.length = 0;
        guidancePlayback?.stop();
        ui.gameOver();
        return;
      }
      guidance.warnOxygen(previousOxygen, story.oxygen);
      updateGuidance(elapsed, smoke);
      updateOxygenHUD(losingOxygen);
      world.doors.update(dt, rig.position);
      const aimed = aimedTarget();
      const usable = usableTarget(aimed);
      const elevatorGlow = landing.targets.includes(usable) ? .09 : .018;
      for (const door of landing.doorMeshes) {
        door.material.emissiveIntensity = story.leftClassroom ? elevatorGlow : 0;
      }
      canvas.toggleAttribute('data-aimed', Boolean(usable));
      selection.update({aimed, inRange: usable, ms: elapsed * 1000});
      const exitDoor = exitByTarget.get(usable);
      const selectedDoor = isClassroomDoor(usable) ? classroomDoor : exitDoor;

      if (story.step === 5 && !story.completed) ui.hint('휴대폰 꺼내기', 'V');
      else {
        const openLabel = mainEntrance.includes(selectedDoor) ? '정문 열기' : exitDoor ? '출입문 열기' : '문 열기';
        ui.hint(selectedDoor ? (selectedDoor.open ? '문 닫기' : openLabel) : usable?.userData.interaction);
      }
    } else {
      selection.update({enabled: started && element('menu').hidden, ms: dt * 1000});
    }

    if (!document.hidden && truck.update(elapsed)) {
      recordAction('completed');
      audio.playCompletion();
      ui.completeMission();
      ui.finish();
    }
    world.render(dt);
    camera.layers.disable(FIRE_EFFECT_LAYER);
    try {
      outlines.render(renderer, scene, camera);
    } finally {
      camera.layers.enable(FIRE_EFFECT_LAYER);
    }
    if (playing) {
      sleeve.render(renderer, camera);
    }
  });
}

main().catch(error => {
  console.error(error);
  setStatus('학교 공간을 불러오지 못했습니다. ' + error.message);
});
