import * as THREE from 'three';
import {PCInput} from '../input/PCInput.js';
import {ExploreInteraction} from '../explore/ExploreInteraction.js';
import {SmoothEye} from '../explore/SmoothEye.js';
import {furnishFireClassroom} from './FireEscapeClassroom.js';
import {FireEscapeAudio} from './FireEscapeAudio.js';
import {FireEscapeEffects, WINDOW} from './FireEscapeEffects.js';
import {FireEscapeGuidance, corridorRoute, paiLines} from './FireEscapeGuidance.js';
import {FireEscapeSleeve} from './FireEscapeSleeve.js';
import {FireEscapeStory, WINDOW_SECONDS} from './FireEscapeStory.js';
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
  const [world] = await Promise.all([loadFireEscapeWorld(canvas, setStatus), audio.preload()]);
  const {renderer, scene, camera, rig, collision, classroomDoor} = world;
  furnishFireClassroom(scene, world.interactionWorld.root, collision, world.spawn.y);
  const story = new FireEscapeStory();
  const guidance = new FireEscapeGuidance();
  let guidancePlayback;
  const deferredCaptions = [];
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
    extraControls: [['C', '낮은 자세'], ['F', '소매로 입 가리기'], ['R', '재시작']],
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
  const oxygen = document.createElement('section');
  oxygen.className = 'hix-panel fire-oxygen';
  oxygen.innerHTML = '<strong>산소</strong><meter min="0" max="100" value="100" aria-label="남은 산소"></meter><span>100%</span>';
  canvas.parentElement.querySelector('.hix-ui').append(oxygen);
  const oxygenMeter = oxygen.querySelector('meter');
  const oxygenLabel = oxygen.querySelector('span');

  function updateOxygenHUD() {
    const value = Math.ceil(story.oxygen);
    oxygenMeter.value = value;
    oxygenLabel.textContent = value + '%';
    oxygen.style.setProperty('--oxygen', value + '%');
  }

  const smoothEye = new SmoothEye(STANDING_EYE);
  const doorTargets = world.interactionWorld.targets;
  const landing = world.elevator.landings.find(({floor}) => Math.abs(floor - world.spawn.y) < .1);
  for (const door of landing.doorMeshes) {
    door.material.emissive.set(accents[SCENARIO]);
    door.material.emissiveIntensity = 0;
  }
  const corridorTargets = [...doorTargets, ...landing.targets];
  for (const target of landing.targets) {
    target.userData.interaction = '엘리베이터 타기';
    target.userData.onInteract = () => {
      ui.record('selected-elevator');
      if (guidancePlayback?.line !== 'elevator' && !guidance.pending.includes('elevator')) {
        guidance.pending.unshift('elevator');
      }
    };
  }
  const allTargets = [...doorTargets, ...effects.belongingTargets];
  const isClassroomDoor = target => doorTargets.includes(target);
  const interactionWorld = {...world.interactionWorld};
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
      ui.record('selected-belonging');
      speakStory({
        text: '화재가 났을 때는 소지품을 챙기지 말고 두고 대피해요.',
        expression: 'incorrect',
        timeoutMs: 5000,
      });
    };
  }
  const ray = new THREE.Ray();
  const point = new THREE.Vector3();
  const previousPosition = new THREE.Vector3();
  const wallCheck = new THREE.Raycaster();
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
    const wasPlaying = playing;
    playing = locked && !ui.paused && document.pointerLockElement === canvas;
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


  function speakStory(caption) {
    if (guidancePlayback) deferredCaptions.push(caption);
    else ui.speak(caption);
  }

  function updateGuidance(elapsed, smoke) {
    if (story.leftClassroom) guidance.reachStairs(rig.position, world.spawn.y);
    stairGuide.visible = guidance.stairsReached;
    const route = story.leftClassroom ? corridorRoute(rig.position, classroomDoor) : null;
    if (!story.completed) guidance.update(elapsed, smoke, posture.crouched, route);
    if (guidancePlayback || audio.announcing) return;
    const next = guidance.pending.shift();
    if (!next) {
      if (deferredCaptions.length) ui.speak(deferredCaptions.shift());
      return;
    }

    const {text, file} = paiLines[next];
    ui.speak({text, expression: next === 'elevator' ? 'incorrect' : undefined}, {
      ...ui.agent,
      play({volume}) {
        const playback = audio.playGuidance(file, volume);
        playback.line = next;
        guidancePlayback = playback;
        const clear = () => {
          if (guidancePlayback === playback) guidancePlayback = undefined;
        };
        playback.finished.then(clear, clear);
        return playback;
      },
    });
  }

  function reset() {
    guidance.reset();
    stairGuide.visible = false;
    guidancePlayback = undefined;
    deferredCaptions.length = 0;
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

  function begin() {
    audio.unlock();
    pc.start().then(locked => {
      if (!locked) {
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
    camera.updateWorldMatrix(true, false);
    return interaction.fromCamera(camera);
  }

  function usableTarget(target) {
    const active = isClassroomDoor(target) || (story.leftClassroom && landing.targets.includes(target)) ||
      (story.canSelectBelongings && effects.belongingObjects.includes(target));
    return active && !inputLocked && selection.canInteract(target) ? target : null;
  }

  pc.onPrimary = () => {
    if (!playing || inputLocked) return true;
    const target = usableTarget(aimedTarget());
    if (target) {
      const selectedDoor = isClassroomDoor(target);
      if (selectedDoor && !guidancePlayback) ui.dismissSpeech();
      interaction.activate(target);
      audio.select();
    }
    return true;
  };

  document.addEventListener('keydown', event => {
    if (!playing || inputLocked || event.repeat) return;
    if (event.code === 'KeyR') reset();
  });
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
    audio.stop();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  });
  document.addEventListener('visibilitychange', () => {
    previousTime = 0;
    if (document.hidden) audio.stop();
  });

  function crossedClassroomExit(from, to) {
    const {x: thresholdX} = classroomDoor.openingCenter;
    const {min, max, floor} = classroomDoor.config;
    if (classroomDoor.progress <= 0 || from.x >= thresholdX || to.x < thresholdX) return false;
    const crossingZ = THREE.MathUtils.lerp(from.z, to.z, (thresholdX - from.x) / (to.x - from.x));
    return crossingZ >= min[2] && crossingZ <= max[2] && Math.abs(from.y - floor) < .3;
  }

  function checkWindow() {
    if (story.step !== 3 || rig.position.x >= WINDOW.min.x) return false;
    camera.getWorldPosition(ray.origin);
    camera.getWorldDirection(ray.direction);
    const hit = ray.intersectBox(WINDOW, point);
    if (!hit || ray.origin.distanceTo(hit) > 5) return false;
    wallCheck.set(ray.origin, ray.direction);
    wallCheck.far = ray.origin.distanceTo(hit) - .04;
    return !wallCheck.intersectObjects(world.interactionWorld.occluders, false).some(result => {
      const material = result.object.material;
      return !(material.transparent && material.opacity < .35) &&
        !world.interactionWorld.ignoreOccluderHit?.(result);
    });
  }

  function checkOpenHallway() {
    if (story.step !== 3 || classroomDoor.progress < .7 || rig.position.x < 38.65) return false;
    camera.getWorldPosition(ray.origin);
    camera.getWorldDirection(ray.direction);
    point.copy(effects.smokeSight).sub(ray.origin);
    const distance = point.length();
    if (!distance || distance > 7 || ray.direction.dot(point.normalize()) < .94) return false;
    wallCheck.set(ray.origin, point);
    wallCheck.far = distance - .25;
    return !wallCheck.intersectObjects(world.interactionWorld.occluders, false).some(hit =>
      !world.interactionWorld.ignoreOccluderHit?.(hit) && !(hit.object.material.transparent && hit.object.material.opacity < .35));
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
      if (!inputLocked) pc.update(dt, rig, collision);
      smoothEye.update(Math.min(elapsed, .15), rig.position.y, camera);
      camera.updateWorldMatrix(true, false);
      if (audio.alarm || !story.alarm) audio.updateListener(camera);
      const lookingAtWindow = checkWindow() || checkOpenHallway();
      const nearDoor = rig.position.x < classroomDoor.config.min[0] &&
        Math.hypot(rig.position.x - classroomDoor.openingCenter.x, rig.position.z - classroomDoor.openingCenter.z) < 1.8;
      const alarmWasOn = story.alarm;
      const previousStep = story.step;
      const wasCompleted = story.completed;
      const lowReady = collision.height <= LOW_HEIGHT && Math.abs(camera.position.y - LOW_EYE) < .025;
      story.update(elapsed, {
        nearDoor, doorOpened: classroomDoor.open, lookingAtWindow, announcementPlaying: audio.announcing,
        crossedClassroomDoor: crossedClassroomExit(previousPosition, rig.position),
        passedCorridor: effects.passedSmokeCorridor(rig.position),
      });
      ui.tick(elapsed * 1000);
      if (!alarmWasOn && story.alarm) {
        audio.playAlarm(effects.alarm.position);
        ui.warning(fireEscapeStages[0].caption);
        selection.setChoices(belongingChoices);
      }
      if (story.step !== previousStep) {
        const mission = fireEscapeStages[story.step - 1];
        ui.completeMission(mission);
        if (story.step === 2) ui.warning(null);
        selection.setChoices(story.canSelectBelongings ? belongingChoices : []);
        speakStory({text: mission.caption});
      }
      if (story.step === 3) ui.updateMissionProgress(story.windowFocus / WINDOW_SECONDS * 100);
      effects.update(story, camera, elapsed);
      sleeve.update(Math.min(elapsed, .12));
      const smoke = effects.smokeAt(rig.position);
      updateGuidance(elapsed, smoke);
      story.updateOxygen(elapsed, smoke,
        posture.crouched && lowReady, sleeve.covering && sleeve.progress === 1);
      updateOxygenHUD();
      world.doors.update(dt, rig.position);
      const aimed = aimedTarget();
      const usable = usableTarget(aimed);
      const elevatorGlow = landing.targets.includes(usable) ? .65 : .16;
      for (const door of landing.doorMeshes) {
        door.material.emissiveIntensity = story.leftClassroom ? elevatorGlow : 0;
      }
      canvas.toggleAttribute('data-aimed', Boolean(lookingAtWindow || usable));
      selection.update({aimed, inRange: usable, ms: elapsed * 1000});
      ui.hint(isClassroomDoor(usable)
        ? (classroomDoor.open ? '문 닫기' : '문 열기')
        : usable?.userData.interaction);
      if (!wasCompleted && story.completed) {
        ui.dismissSpeech();
        ui.completeMission();
        ui.record('completed');
      }
    } else {
      selection.update({enabled: started && element('menu').hidden, ms: dt * 1000});
    }
    world.render(dt);
    camera.layers.disable(FIRE_EFFECT_LAYER);
    try {
      outlines.render(renderer, scene, camera);
    } finally {
      camera.layers.enable(FIRE_EFFECT_LAYER);
    }
    if (playing) sleeve.render(renderer, camera);
  });
}

main().catch(error => {
  console.error(error);
  setStatus('학교 공간을 불러오지 못했습니다. ' + error.message);
});
