/**
 * @file main.js
 * @description Application bootstrap and simulation tick loop.
 * Coordinates config, faults, physics, Three.js scene controller, and UI controller.
 */

import {
  LECTURER_CONFIG,
  DEFAULT_PARAMS,
  CAREER_MISSIONS,
  loadProgress,
  saveProgress,
} from './config.js';
import { FAULT_LIBRARY } from './faults.js';
import { computeTegProcess, stepVesselLevels } from './physics.js';
import { loadThreeEngine, createSceneController } from './scene.js';
import { SoundEngine, createUiController } from './ui.js';

async function bootstrap() {
  const { THREE, OrbitControls, RoomEnvironment } = await loadThreeEngine();

  // =========================================================================
  // CENTRAL APPLICATION STATE
  // =========================================================================
  const queryParams = new URLSearchParams(window.location.search);
  const autoStartTest = queryParams.get('autostart') === '1';
  
  const state = {
    screen: autoStartTest ? 'playing' : 'title', // 'title' | 'playing' | 'paused'
    mode: 'sandbox', // 'career' | 'exam' | 'sandbox'
    rank: 1,
    progress: loadProgress(),
    params: { ...DEFAULT_PARAMS, faults: [] },
    levels: { ...LECTURER_CONFIG.initialLevels },
    metrics: null,
    simTimeSec: 0,
    shiftHour: LECTURER_CONFIG.defaults.shiftHour, // 0..24 day/night cycle
    speedMult: LECTURER_CONFIG.defaults.speedMult,
    xrayOpacity: LECTURER_CONFIG.defaults.xrayOpacity,
    cutawayReboiler: LECTURER_CONFIG.defaults.cutawayReboiler,
    selectedUnitId: null,
    selectedTray: 3,
    activeDrawer: null, // 'controls' | 'gauges' | 'logbook' | 'learn' | 'menu' | null
    cinemaMode: false,
    hudHiddenIdle: false,
    lastInputMs: performance.now(),
    soundEnabled: false,
    qualityTier: LECTURER_CONFIG.defaults.qualityTier, // 'light' | 'balanced' | 'high'
    trendHistory: [],
    logbook: [],
    failedGauges: [], // tags simulated as frozen/drifted in Ranks 4-6 / Exam
    cascadeTimers: {}, // faultId -> remaining sec
    mission: null, // active Career mission state
    exam: null, // active Live Exam state
    spotlightStep: -1,
    cameraPreset: 'overview',
    camTargetPos: null,
    camTargetLook: null,
  };
  state.rank = state.progress.rank;
  state.metrics = computeTegProcess(state.params, state.levels);

  const sound = new SoundEngine();
  let sceneController = null;

  const ui = createUiController({
    state,
    sound,
    autoStartTest,
    getSceneController: () => sceneController,
  });

  sceneController = createSceneController({
    THREE,
    OrbitControls,
    RoomEnvironment,
    state,
    callbacks: {
      onActivity: () => ui.registerUserActivity(),
      onToggleCinema: (force) => ui.toggleCinemaMode(force),
      onSyncHud: () => ui.syncHudVisibility(),
      onSelectUnit: (unitId) => ui.selectEquipmentUnit(unitId),
      onCloseDrawer: () => ui.closeDrawer(),
      onClosePopover: () => ui.closeUnitPopover(),
    },
  });

  const {
    injectFault,
    showToast,
    updateTitleSummary,
    openExamDiagnosisModal,
    openMissionCompleteModal,
    updateHudTopReadouts,
    renderDrawerContent,
    syncHudVisibility,
    getUnitReadoutText,
  } = ui;

  // =========================================================================
  // GAMEPLAY TIMERS & RENDER LOOP
  // =========================================================================
  let lastFrameMs = performance.now();
  let frameTimerAcc = 0;

  /**
   * Advances fault cascade timers, Career Mode mission win/star checks, and
   * Live Simulation Exam fault injection and telemetry accumulators.
   *
   * @param {number} simDt - Scaled simulation delta time in seconds.
   */
  function stepGameplayTimers(simDt) {
    // Fault cascades
    for (const fId of [...state.params.faults]) {
      const f = FAULT_LIBRARY[fId];
      if (f && f.cascadeTo && !state.params.faults.includes(f.cascadeTo)) {
        state.cascadeTimers[fId] = (state.cascadeTimers[fId] ?? f.cascadeDelaySec) - simDt;
        if (state.cascadeTimers[fId] <= 0) {
          injectFault(f.cascadeTo);
          if (state.soundEnabled) sound.alarmChirp();
        }
      }
    }
  
    // Career mission win/loss check
    if (state.mode === 'career' && state.mission && !state.mission.completed) {
      state.mission.elapsedSec += simDt;
      state.mission.remainingSec = Math.max(0, state.mission.remainingSec - simDt);
      const passed = state.mission.goalCheck(state.params, state.metrics, state.params.faults);
      if (passed && state.mission.elapsedSec > 2.5) {
        state.mission.completed = true;
        const stars = state.mission.remainingSec > state.mission.durationSec * 0.5 ? 3 : state.mission.remainingSec > state.mission.durationSec * 0.2 ? 2 : 1;
        state.progress.missionStars[state.mission.id] = Math.max(stars, state.progress.missionStars[state.mission.id] || 0);
        let promotedToRank = null;
        if (state.mission.rank >= state.progress.rank && state.progress.rank < 6) {
          const rankMissions = CAREER_MISSIONS.filter((m) => m.rank === state.mission.rank);
          const cleared = rankMissions.filter((m) => (state.progress.missionStars[m.id] || 0) > 0).length;
          if (cleared >= rankMissions.length - 1 || state.mission.id.endsWith('_m4') || state.mission.id.endsWith('_m5')) {
            state.progress.rank = Math.min(6, state.mission.rank + 1);
            promotedToRank = state.progress.rank;
          }
        }
        saveProgress(state.progress);
        updateTitleSummary();
        openMissionCompleteModal({
          mission: state.mission,
          stars,
          elapsedSec: state.mission.elapsedSec,
          promotedToRank,
        });
      }
    }
  
    // Live Exam fault scheduling & scoring accumulators
    if (state.mode === 'exam' && state.exam && !state.exam.ended) {
      const ex = state.exam;
      ex.elapsedSec += simDt;
      ex.remainingSec = Math.max(0, ex.remainingSec - simDt);
      if (state.metrics.specPass) ex.onSpecSec += simDt;
      ex.lossSum += state.metrics.glycolLossGalMMscf;
      ex.lossSamples++;
      if (state.metrics.plantTripped) ex.safetyViolations++;
  
      while (ex.nextIdx < ex.schedule.length && ex.elapsedSec >= ex.schedule[ex.nextIdx].triggerOffsetSec) {
        const item = ex.schedule[ex.nextIdx++];
        injectFault(item.id);
        ex.encountered.push({ id: item.id, startedAtSec: ex.elapsedSec, detectedAtSec: null, fixedAtSec: null, fixed: false });
        if (state.soundEnabled) sound.alarmChirp();
        showToast('New process disturbance reported — inspect skid!', 'var(--wet-gas)');
      }
      if (ex.remainingSec <= 0) {
        openExamDiagnosisModal();
      }
    }
  }

  function scheduleNextFrame() {
    if (sceneController.isSoftwareGl) {
      setTimeout(() => requestAnimationFrame(tick), 24);
    } else {
      requestAnimationFrame(tick);
    }
  }

  /**
   * Main animation/simulation loop: steps thermodynamics, vessel dynamics,
   * gameplay timers, camera damping, WebGL rendering, and throttled HUD updates.
   *
   * @param {number} now - High-resolution timestamp from requestAnimationFrame.
   */
  function tick(now) {
    scheduleNextFrame();
    if (document.hidden) {
      lastFrameMs = now;
      return;
    }
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) / 1000));
    lastFrameMs = now;
    const simDt = rawDt * state.speedMult;

    state.simTimeSec += simDt;
    state.shiftHour = (state.shiftHour + simDt * 0.04) % 24;
    sceneController.updateSkyAndShiftLighting(state.shiftHour);

    state.metrics = computeTegProcess(state.params, state.levels);
    state.levels = stepVesselLevels(state.levels, state.params, state.metrics, simDt, state.simTimeSec);
    sound.updatePlantHum(state.metrics);

    if (state.screen === 'playing') {
      stepGameplayTimers(simDt);
    }

    sceneController.stepCameraDamping(rawDt);
    sceneController.updateSceneVisuals(rawDt, state.simTimeSec);
    sceneController.renderFrame();
    sceneController.updateUnitLabels();

    frameTimerAcc += rawDt;
    if (frameTimerAcc >= 0.25) {
      frameTimerAcc = 0;
      if (state.screen === 'playing') {
        updateHudTopReadouts();
        sceneController.updatePopoverScreenAnchor();
        if (state.selectedUnitId) {
          document.getElementById('pop-reading').textContent = getUnitReadoutText(state.selectedUnitId, state.metrics);
        }
        if (state.activeDrawer === 'gauges') renderDrawerContent();
        if (!state.hudHiddenIdle && performance.now() - state.lastInputMs > LECTURER_CONFIG.defaults.hudIdleHideMs) {
          state.hudHiddenIdle = true;
          syncHudVisibility();
        }
      }
    }
  }

  requestAnimationFrame(tick);
}

bootstrap();
