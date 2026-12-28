/**
 * @file ui.js
 * @description Web Audio synthesizer, HUD readouts, 5-icon compact drawers,
 * floating equipment popover, field action dispatcher, Career Mode and Live Exam
 * modals, spotlight tutorial, and PWA install/offline controls.
 */

import {
  LECTURER_CONFIG,
  EQUIPMENT_SPECS,
  DEFAULT_PARAMS,
  CAREER_RANKS,
  CAREER_MISSIONS,
  FIELD_ACTIONS,
  saveProgress,
} from './config.js';
import { FAULT_LIBRARY, ALL_FAULT_IDS } from './faults.js';
import {
  computeTegProcess,
  generateExamFaultSchedule,
  computeExamScore,
} from './physics.js';

/**
 * Lightweight Web Audio synthesizer for optional plant hum and alarm chirps.
 * Disabled by default until toggled on by the user inside the Menu drawer.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.humGain = null;
    this.humOsc = null;
    this.enabled = false;
  }
  setEnabled(on) {
    this.enabled = on;
    if (on) {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.humOsc = this.ctx.createOscillator();
        this.humOsc.type = 'sawtooth';
        this.humOsc.frequency.value = 56;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 180;
        this.humGain = this.ctx.createGain();
        this.humGain.gain.value = 0.018;
        this.humOsc.connect(filter);
        filter.connect(this.humGain);
        this.humGain.connect(this.ctx.destination);
        this.humOsc.start();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (this.humGain) this.humGain.gain.setTargetAtTime(0.018, this.ctx.currentTime, 0.08);
    } else if (this.ctx && this.humGain) {
      this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }
  updatePlantHum(metrics) {
    if (!this.enabled || !this.ctx || !this.humOsc || !this.humGain) return;
    const f = metrics.isPumpDead ? 34 : 52 + Math.min(28, metrics.glycolGpm * 1.4);
    this.humOsc.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.15);
    this.humGain.gain.setTargetAtTime(metrics.isPumpDead ? 0.005 : 0.018, this.ctx.currentTime, 0.15);
  }
  beep(freq = 620, dur = 0.09, type = 'triangle', vol = 0.05) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }
  alarmChirp() {
    this.beep(880, 0.08, 'square', 0.035);
  }
}
const sound = new SoundEngine();

/**
 * Attaches all DOM event handlers and builds the UI controller API.
 *
 * @param {{
 *   state: object,
 *   sound: SoundEngine,
 *   autoStartTest: boolean,
 *   getSceneController: () => object,
 * }} ctx - Shared state, audio engine, and lazy scene controller accessor.
 * @returns {object} UI controller methods consumed by scene callbacks and main.js.
 */
export function createUiController({ state, sound, autoStartTest, getSceneController }) {
  const sceneController = {
    rebuildAbsorberInternals: () => getSceneController().rebuildAbsorberInternals(),
    setCameraPreset: (p) => getSceneController().setCameraPreset(p),
    focusUnitCamera: (id) => getSceneController().focusUnitCamera(id),
    applyQualityTier: (q) => getSceneController().applyQualityTier(q),
    updatePopoverScreenAnchor: () => getSceneController().updatePopoverScreenAnchor(),
    setXrayOpacity: (o) => getSceneController().setXrayOpacity(o),
    showSelectionRing: (id) => getSceneController().showSelectionRing(id),
    hideSelectionRing: () => getSceneController().hideSelectionRing(),
    handleResize: () => getSceneController().handleResize(),
  };

  /** Updates the top-left mission chip, top-right dry-gas spec readout, and shift clock. */
  function updateHudTopReadouts() {
    const m = state.metrics;
    const dryEl = document.getElementById('hud-dry-val');
    const flagEl = document.getElementById('hud-spec-flag');
    dryEl.textContent = m.dryWaterLbMMscf.toFixed(1);
    flagEl.textContent = m.specPass ? 'PASS' : 'FAIL';
    flagEl.className = `spec-flag ${m.specPass ? 'pass' : 'fail'}`;
  
    const dot = document.getElementById('hud-health-dot');
    const hasCrit = m.alarms.some((a) => a.severity === 'CRIT') || m.plantTripped;
    const hasWarn = m.alarms.length > 0;
    dot.className = `health-dot ${hasCrit ? 'crit' : hasWarn ? 'warn' : ''}`;
  
    const gaugeDockBtn = document.querySelector('[data-drawer="gauges"]');
    if (gaugeDockBtn) gaugeDockBtn.classList.toggle('has-alert', m.alarms.length > 0);
  
    const chipTitle = document.getElementById('hud-chip-title');
    const chipTimer = document.getElementById('hud-chip-timer');
    const chipEl = document.getElementById('hud-status-chip');
    const chipGoal = document.getElementById('hud-chip-goal');
    let goalText = 'GOAL: dry gas below 7 lb/MMscf';
    let goalMet = m.specPass;

    if (state.mode === 'career' && state.mission) {
      chipTitle.textContent = `R${state.mission.rank} · ${state.mission.title}`;
      const sec = Math.max(0, Math.ceil(state.mission.remainingSec));
      chipTimer.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
      goalText = `GOAL: ${state.mission.goalLabel || 'dry gas below 7 lb/MMscf'}`;
      goalMet = Boolean(state.mission.goalCheck(state.params, m, state.params.faults));
    } else if (state.mode === 'exam' && state.exam) {
      chipTitle.textContent = `EXAM · ${state.exam.examType.toUpperCase()}`;
      const sec = Math.max(0, Math.ceil(state.exam.remainingSec));
      chipTimer.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
      goalText = 'GOAL: hold dry gas below 7 lb/MMscf';
      goalMet = m.specPass && state.params.faults.length === 0;
    } else {
      chipTitle.textContent = `SANDBOX · ${state.params.faults.length} Fault${state.params.faults.length === 1 ? '' : 's'}`;
      chipTimer.textContent = `${m.tegPurityPct.toFixed(1)}% TEG`;
      goalText = 'GOAL: dry gas below 7 lb/MMscf';
      goalMet = m.specPass;
    }

    if (chipGoal) chipGoal.textContent = goalText;
    if (chipEl) chipEl.classList.toggle('goal-met', goalMet);

    const hh = String(Math.floor(state.shiftHour) % 24).padStart(2, '0');
    const mm = String(Math.floor((state.shiftHour % 1) * 60)).padStart(2, '0');
    document.getElementById('shift-time-label').textContent = `SHIFT ${hh}:${mm}`;
  }

  let toastTimer = null;
  function showToast(msg, borderCol = 'var(--lean-teg)') {
    const el = document.getElementById('toast-banner');
    const tx = document.getElementById('toast-text');
    if (!el || !tx) return;
    tx.textContent = msg;
    el.style.borderColor = borderCol;
    el.classList.add('open');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('open'), 4200);
  }
  document.getElementById('btn-toast-close').addEventListener('click', () => {
    document.getElementById('toast-banner').classList.remove('open');
  });
  
  function syncHudVisibility() {
    document.body.classList.toggle('hud-cinema', state.cinemaMode);
    const shouldHideIdle = state.hudHiddenIdle && !state.activeDrawer && !state.selectedUnitId && state.spotlightStep < 0 && state.screen === 'playing';
    document.body.classList.toggle('hud-autohide', shouldHideIdle);
  }
  
  function registerUserActivity() {
    state.lastInputMs = performance.now();
    if (state.hudHiddenIdle) {
      state.hudHiddenIdle = false;
      syncHudVisibility();
    }
  }
  
  function toggleCinemaMode(force) {
    state.cinemaMode = typeof force === 'boolean' ? force : !state.cinemaMode;
    if (state.cinemaMode) {
      closeDrawer();
      closeUnitPopover();
    }
    syncHudVisibility();
  }
  
  async function requestLandscapeFullscreen() {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape').catch(() => {});
      }
    } catch {}
  }
  
  // =========================================================================
  // LOGBOOK, FAULT RESOLUTION & FIELD ACTIONS
  // =========================================================================
  function addLog(tag, text, sev = 'INFO') {
    const hh = String(Math.floor(state.shiftHour) % 24).padStart(2, '0');
    const mm = String(Math.floor((state.shiftHour % 1) * 60)).padStart(2, '0');
    state.logbook.unshift({ time: `${hh}:${mm}`, tag, text, sev });
    if (state.logbook.length > 60) state.logbook.pop();
  }
  
  function recordFaultSeen(fId) {
    if (!state.progress.seenFaults.includes(fId)) {
      state.progress.seenFaults.push(fId);
      saveProgress(state.progress);
    }
  }
  
  function markFaultFixed(fId) {
    const idx = state.params.faults.indexOf(fId);
    if (idx >= 0) state.params.faults.splice(idx, 1);
    delete state.cascadeTimers[fId];
    if (!state.progress.fixedFaults.includes(fId)) {
      state.progress.fixedFaults.push(fId);
      saveProgress(state.progress);
    }
    if (state.exam) {
      const rec = state.exam.encountered.find((e) => e.id === fId && !e.fixedAtSec);
      if (rec) {
        rec.fixedAtSec = state.exam.elapsedSec;
        rec.fixed = true;
      }
    }
    sound.beep(760, 0.12, 'triangle', 0.05);
  }
  
  function injectFault(fId) {
    if (!FAULT_LIBRARY[fId]) return;
    if (!state.params.faults.includes(fId)) {
      state.params.faults.push(fId);
      recordFaultSeen(fId);
      const f = FAULT_LIBRARY[fId];
      if (f.cascadeTo) state.cascadeTimers[fId] = f.cascadeDelaySec || 40;
      if (f.physicsEffects.frozenGaugeTag) state.failedGauges.push({ tag: f.physicsEffects.frozenGaugeTag, kind: 'frozen', value: 198.0 });
      if (f.physicsEffects.driftGaugeTag) state.failedGauges.push({ tag: f.physicsEffects.driftGaugeTag, kind: 'drift', value: 52.0 });
      if (state.mode !== 'exam') addLog(f.unitId, `Fault active: ${f.name}`, f.severity);
      else addLog(f.unitId, `Process disturbance detected near ${f.unitId}`, 'WARN');
    }
  }
  
  function evaluateParamBasedFaults() {
    const resolved = [];
    for (const fId of [...state.params.faults]) {
      const f = FAULT_LIBRARY[fId];
      if (f && f.requiredParamCheck && f.requiredParamCheck(state.params)) {
        markFaultFixed(fId);
        resolved.push(f.name);
      }
    }
    if (resolved.length > 0) {
      showToast(state.mode === 'exam' ? 'Plant response stabilized!' : `Stabilized: ${resolved.join(', ')}`, 'var(--healthy)');
    }
  }
  
  function executeFieldAction(unitId, actionId) {
    registerUserActivity();
    sound.beep(540, 0.07, 'sine', 0.04);
    const actCfg = (FIELD_ACTIONS[unitId] || []).find((a) => a.id === actionId);
    const costMin = actCfg ? actCfg.costMin : 2;
    state.shiftHour = (state.shiftHour + costMin / 60) % 24;
  
    if (state.exam) {
      for (const rec of state.exam.encountered) {
        if (!rec.detectedAtSec && FAULT_LIBRARY[rec.id]?.unitId === unitId) {
          rec.detectedAtSec = state.exam.elapsedSec;
        }
      }
    }
  
    // Direct physical actions with side effects
    if (actionId === 'toggle_cooler') state.params.coolerOn = !state.params.coolerOn;
    if (actionId === 'add_makeup') state.params.makeupBoost = Math.min(0.4, state.params.makeupBoost + 0.25);
    if (actionId === 'add_stripping') state.params.strippingGasBoost = Math.min(1.0, state.params.strippingGasBoost + 0.4);
    if (actionId === 'reset_pump') state.params.pumpTripped = false;
    if (actionId === 'verify_gauge') {
      state.failedGauges = [];
    }
  
    let fixedCount = 0;
    const fixedNames = [];
    for (const fId of [...state.params.faults]) {
      const f = FAULT_LIBRARY[fId];
      if (!f) continue;
      const unitMatch = f.unitId === unitId ||
        (unitId === 'V-102' && f.unitId === 'PCV-102') ||
        (unitId === 'V-101' && f.id === 'ops_wrong_chem') ||
        (unitId === 'V-104' && f.id === 'gly_low_inventory');
      if (f.requiredFieldAction === actionId && unitMatch) {
        markFaultFixed(fId);
        fixedCount++;
        fixedNames.push(f.name);
      }
    }
  
    const m = computeTegProcess(state.params, state.levels);
    if (fixedCount > 0) {
      const msg = state.mode === 'exam' ? `${unitId} field action cleared upset (+${costMin}m)` : `Fixed on ${unitId}: ${fixedNames.join(', ')}`;
      showToast(msg, 'var(--healthy)');
      addLog(unitId, msg, 'OK');
    } else {
      // Construct informative noisy field observation
      let obs = `${unitId} checked (+${costMin}m)`;
      if (actionId === 'sample_teg') {
        obs = `TEG sample: ${m.tegPurityPct.toFixed(2)} wt% | pH ${m.tegPh.toFixed(1)}`;
      } else if (actionId === 'read_sightglass') {
        const lvl = unitId === 'V-102' ? state.levels.flashTankLevelPct : state.levels.surgeLevelPct;
        obs = `${unitId} sight glass: ${lvl.toFixed(0)}% liquid`;
      } else if (actionId === 'verify_gauge') {
        obs = `${unitId} local gauge verified (TI-104 ${m.effectiveReboilerT.toFixed(1)}°C, ΔP ${m.filterDpBar.toFixed(2)} bar)`;
      } else if (actionId === 'inspect_unit') {
        obs = `${unitId} visual check complete — ${m.specPass ? 'internals clean' : 'check mist/trays or ΔP'}`;
      } else {
        if (state.exam && state.params.faults.length > 0 && !['sample_teg', 'read_sightglass', 'verify_gauge', 'inspect_unit'].includes(actionId)) {
          state.exam.harmfulActions++;
        }
        obs = `${actCfg ? actCfg.label : actionId} run on ${unitId} — no matching fault cleared`;
      }
      showToast(obs, 'var(--dry-gas)');
      addLog(unitId, obs, 'INFO');
    }
  
    evaluateParamBasedFaults();
    refreshUnitPopover();
    if (state.activeDrawer) renderDrawerContent();
  }
  
  // =========================================================================
  // FLOATING 3D UNIT POPOVER
  // =========================================================================
  function selectEquipmentUnit(unitId) {
    state.selectedUnitId = unitId;
    sceneController.focusUnitCamera(unitId);
    const spec = EQUIPMENT_SPECS[unitId];
    sceneController.showSelectionRing(unitId);
    if (state.exam) {
      for (const rec of state.exam.encountered) {
        if (!rec.detectedAtSec && FAULT_LIBRARY[rec.id]?.unitId === unitId) rec.detectedAtSec = state.exam.elapsedSec;
      }
    }
    refreshUnitPopover();
    document.getElementById('unit-popover').classList.add('open');
    sceneController.updatePopoverScreenAnchor();
    syncHudVisibility();
  }
  
  function closeUnitPopover() {
    state.selectedUnitId = null;
    sceneController.hideSelectionRing();
    document.getElementById('unit-popover').classList.remove('open');
    syncHudVisibility();
  }
  document.getElementById('btn-close-pop').addEventListener('click', closeUnitPopover);
  
  function getUnitReadoutText(unitId, m) {
    if (unitId === 'V-101') return `PI-101: ${m.effectivePressure.toFixed(0)} bar · ΔP ${m.absorberDpBar.toFixed(2)} · Dry ${m.dryWaterLbMMscf.toFixed(1)} lb`;
    if (unitId === 'E-101') return `Cooler: ${state.params.coolerOn ? 'ON' : 'OFF'} · TEG-In ${m.effectiveGlycolInTempC.toFixed(1)}°C`;
    if (unitId === 'V-102') return `PC-102: ${m.flashPressureBar.toFixed(1)} bar · Lvl ${state.levels.flashTankLevelPct.toFixed(0)}%`;
    if (unitId === 'F-101') return `PDI-101: ${m.filterDpBar.toFixed(2)} bar ΔP`;
    if (unitId === 'E-102') return `Recovery Eff: ${state.params.exchangerEffPct}% · Fuel ${m.fuelGasMscfd.toFixed(0)} Mscfd`;
    if (unitId === 'V-103') return `TI-103: ${m.stillOverheadTempC.toFixed(1)}°C · BTEX ${m.btexLbDay.toFixed(0)} lb/d`;
    if (unitId === 'H-101') return `TI-104: ${m.effectiveReboilerT.toFixed(1)}°C · Purity ${m.tegPurityPct.toFixed(2)}%`;
    if (unitId === 'V-104') return `LC-104: ${state.levels.surgeLevelPct.toFixed(0)}% · pH ${m.tegPh.toFixed(1)}`;
    if (unitId === 'P-101') return `Flow: ${m.glycolGpm.toFixed(1)} GPM · ${m.isPumpDead ? 'TRIPPED' : 'RUNNING'}`;
    if (unitId === 'FL-101') return `Flare: ${m.ventGasMscfd.toFixed(1)} Mscfd · H2S ${m.h2sPpm.toFixed(1)} ppm`;
    if (unitId === 'LCV-101') return `Opening: ${m.lcv101OpenPct.toFixed(0)}%`;
    if (unitId === 'LCV-102') return `Opening: ${m.lcv102OpenPct.toFixed(0)}%`;
    return `Opening: ${m.pcv102OpenPct.toFixed(0)}%`;
  }
  
  function refreshUnitPopover() {
    const unitId = state.selectedUnitId;
    if (!unitId) return;
    const spec = EQUIPMENT_SPECS[unitId];
    const m = state.metrics;
    document.getElementById('pop-tag').textContent = unitId;
    document.getElementById('pop-name').textContent = spec.name;
    document.getElementById('pop-reading').textContent = getUnitReadoutText(unitId, m);
  
    const mini = document.getElementById('pop-mini-ctrl');
    mini.innerHTML = '';
    if (unitId === 'V-101') {
      mini.innerHTML = `<div class="ctrl-row"><div class="ctrl-head"><span>X-Ray Shell</span><span class="ctrl-val">${Math.round((1 - state.xrayOpacity) * 100)}%</span></div><input type="range" min="0.08" max="0.95" step="0.02" value="${state.xrayOpacity}" id="pop-xray-rng"></div>`;
      mini.querySelector('#pop-xray-rng').addEventListener('input', (e) => {
        state.xrayOpacity = parseFloat(e.target.value);
        sceneController.setXrayOpacity(state.xrayOpacity);
        refreshUnitPopover();
      });
    } else if (unitId === 'H-101') {
      mini.innerHTML = `<div class="ctrl-row"><div class="ctrl-head"><span>Reboiler SP</span><span class="ctrl-val">${state.params.reboilerTempC} °C</span></div><input type="range" min="175" max="215" step="1" value="${state.params.reboilerTempC}" id="pop-reb-rng"></div>`;
      mini.querySelector('#pop-reb-rng').addEventListener('input', (e) => {
        state.params.reboilerTempC = parseFloat(e.target.value);
        evaluateParamBasedFaults();
        refreshUnitPopover();
      });
    } else if (unitId === 'P-101') {
      mini.innerHTML = `<div class="ctrl-row"><div class="ctrl-head"><span>Circulation Rate</span><span class="ctrl-val">${state.params.circRateGalPerLb.toFixed(1)} gal/lb</span></div><input type="range" min="1.0" max="6.0" step="0.1" value="${state.params.circRateGalPerLb}" id="pop-circ-rng"></div>`;
      mini.querySelector('#pop-circ-rng').addEventListener('input', (e) => {
        state.params.circRateGalPerLb = parseFloat(e.target.value);
        evaluateParamBasedFaults();
        refreshUnitPopover();
      });
    }
  
    const wheel = document.getElementById('pop-field-actions');
    wheel.innerHTML = '';
    (FIELD_ACTIONS[unitId] || []).forEach((act) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'field-action-btn';
      b.innerHTML = `<svg width="16" height="16" style="flex-shrink:0;color:var(--dry-gas)"><use href="${act.icon}"/></svg><span>${act.label}</span>`;
      b.addEventListener('click', () => executeFieldAction(unitId, act.id));
      wheel.appendChild(b);
    });
  }
  
  // =========================================================================
  // COMPACT 5-ICON DRAWERS (CONTROLS, GAUGES, LOGBOOK, LEARN, MENU)
  // =========================================================================
  function openDrawer(name) {
    if (name === 'learn' && !canAccessLearnDrawer()) {
      showToast('LEARN drawer is locked at Rank 6 / Live Exam.', 'var(--wet-gas)');
      return;
    }
    if (state.activeDrawer === name) {
      closeDrawer();
      return;
    }
    state.activeDrawer = name;
    document.querySelectorAll('.dock-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.drawer === name);
    });
    document.getElementById('drawer-title').textContent = name.toUpperCase();
    renderDrawerContent();
    document.getElementById('hud-drawer').classList.add('open');
    document.body.classList.add('drawer-open');
    syncHudVisibility();
  }
  
  function closeDrawer() {
    state.activeDrawer = null;
    document.querySelectorAll('.dock-btn').forEach((b) => b.classList.remove('active'));
    document.getElementById('hud-drawer').classList.remove('open');
    document.body.classList.remove('drawer-open');
    syncHudVisibility();
  }
  document.getElementById('btn-close-drawer').addEventListener('click', closeDrawer);
  
  document.querySelectorAll('.dock-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      registerUserActivity();
      openDrawer(btn.dataset.drawer);
    });
  });
  
  // Swipe-left to close drawer cleanly on touch devices
  let drawerTouchX = null;
  const drawerEl = document.getElementById('hud-drawer');
  drawerEl.addEventListener('touchstart', (e) => { drawerTouchX = e.touches[0].clientX; }, { passive: true });
  drawerEl.addEventListener('touchend', (e) => {
    if (drawerTouchX !== null && e.changedTouches[0].clientX - drawerTouchX < -42) closeDrawer();
    drawerTouchX = null;
  });
  
  function canAccessLearnDrawer() {
    if (state.mode === 'exam') return false;
    if (state.mode === 'career' && state.rank >= 6) return false;
    return true;
  }
  
  function getControlTier() {
    if (state.mode === 'sandbox' || state.mode === 'exam') return 'full';
    return CAREER_RANKS[Math.min(5, Math.max(0, state.rank - 1))].controlTier;
  }
  
  function makeSliderRow(label, valText, min, max, step, val, onInput) {
    const wrap = document.createElement('div');
    wrap.className = 'ctrl-row';
    wrap.innerHTML = `<div class="ctrl-head"><span>${label}</span><span class="ctrl-val">${valText}</span></div><input type="range" min="${min}" max="${max}" step="${step}" value="${val}">`;
    const inp = wrap.querySelector('input');
    const vSpan = wrap.querySelector('.ctrl-val');
    inp.addEventListener('input', () => {
      registerUserActivity();
      const nv = parseFloat(inp.value);
      vSpan.textContent = onInput(nv);
      evaluateParamBasedFaults();
    });
    return wrap;
  }
  
  function svgNeedleDial(title, valueText, norm01, color) {
    const clamped = Math.max(0, Math.min(1, norm01));
    const ang = (-115 + clamped * 230) * (Math.PI / 180);
    const x2 = (40 + Math.sin(ang) * 24).toFixed(1);
    const y2 = (42 - Math.cos(ang) * 24).toFixed(1);
    return `<div class="dial-card">
      <svg width="80" height="54" viewBox="0 0 80 54">
        <path d="M 12 46 A 30 30 0 1 1 68 46" fill="none" stroke="#2A333A" stroke-width="5"/>
        <path d="M 12 46 A 30 30 0 1 1 68 46" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="${Math.round(clamped * 126)} 140"/>
        <line x1="40" y1="42" x2="${x2}" y2="${y2}" stroke="#ECE8DF" stroke-width="2" stroke-linecap="round"/>
        <circle cx="40" cy="42" r="3" fill="${color}"/>
      </svg>
      <div class="dial-val" style="color:${color}">${valueText}</div>
      <div class="dial-lbl">${title}</div>
    </div>`;
  }
  
  function renderDrawerContent() {
    const body = document.getElementById('drawer-body');
    const m = state.metrics;
    body.innerHTML = '';
  
    if (state.activeDrawer === 'controls') {
      const tier = getControlTier();
  
      // Contactor group
      const absBox = document.createElement('div');
      absBox.className = 'inst-box';
      absBox.innerHTML = `<div class="kicker" style="color:var(--dry-gas)">Contactor V-101</div>`;
      absBox.appendChild(makeSliderRow('Wet Gas Flow', `${state.params.gasFlowMMscfd} MMscfd`, 15, 95, 1, state.params.gasFlowMMscfd, (v) => { state.params.gasFlowMMscfd = v; return `${v} MMscfd`; }));
      absBox.appendChild(makeSliderRow('Trays (Stages)', `${state.params.numTrays}`, 4, 12, 1, state.params.numTrays, (v) => { state.params.numTrays = v; sceneController.rebuildAbsorberInternals(); return `${v}`; }));
      if (tier !== 'basic') {
        absBox.appendChild(makeSliderRow('Pressure PI-101', `${state.params.absorberPressureBar} bar`, 22, 85, 1, state.params.absorberPressureBar, (v) => { state.params.absorberPressureBar = v; return `${v} bar`; }));
        absBox.appendChild(makeSliderRow('X-Ray Shell', `${Math.round((1 - state.xrayOpacity) * 100)}%`, 0.08, 0.95, 0.02, state.xrayOpacity, (v) => { state.xrayOpacity = v; sceneController.setXrayOpacity(v); return `${Math.round((1 - v) * 100)}%`; }));
        const seg = document.createElement('div');
        seg.className = 'seg-bar';
        seg.innerHTML = `<button type="button" class="seg-btn ${state.params.internalsType === 'trays' ? 'active' : ''}" data-int="trays">Valve Trays</button><button type="button" class="seg-btn ${state.params.internalsType === 'packing' ? 'active' : ''}" data-int="packing">Packing</button>`;
        seg.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
          state.params.internalsType = b.dataset.int;
          sceneController.rebuildAbsorberInternals();
          renderDrawerContent();
        }));
        absBox.appendChild(seg);
      }
      body.appendChild(absBox);
  
      // Glycol Loop & Pump
      const loopBox = document.createElement('div');
      loopBox.className = 'inst-box';
      loopBox.innerHTML = `<div class="kicker" style="color:var(--lean-teg)">Glycol Loop &amp; P-101</div>`;
      loopBox.appendChild(makeSliderRow('TEG Circulation', `${state.params.circRateGalPerLb.toFixed(1)} gal/lb`, 1.0, 6.0, 0.1, state.params.circRateGalPerLb, (v) => { state.params.circRateGalPerLb = v; return `${v.toFixed(1)} gal/lb`; }));
      if (tier !== 'basic') {
        loopBox.appendChild(makeSliderRow('Lean TEG-In Temp', `${state.params.glycolInTempC} °C`, 18, 56, 1, state.params.glycolInTempC, (v) => { state.params.glycolInTempC = v; return `${v} °C`; }));
        const rowBtn = document.createElement('div');
        rowBtn.className = 'seg-bar';
        rowBtn.innerHTML = `<button type="button" class="seg-btn ${state.params.coolerOn ? 'active' : ''}" id="ctl-cooler">Cooler E-101: ${state.params.coolerOn ? 'ON' : 'OFF'}</button>
          <button type="button" class="seg-btn ${!state.params.pumpTripped ? 'active' : ''}" id="ctl-pump">Pump: ${state.params.pumpTripped ? 'STOP' : 'RUN'}</button>`;
        rowBtn.querySelector('#ctl-cooler').addEventListener('click', () => { state.params.coolerOn = !state.params.coolerOn; evaluateParamBasedFaults(); renderDrawerContent(); });
        rowBtn.querySelector('#ctl-pump').addEventListener('click', () => { state.params.pumpTripped = !state.params.pumpTripped; evaluateParamBasedFaults(); renderDrawerContent(); });
        loopBox.appendChild(rowBtn);
      }
      body.appendChild(loopBox);
  
      // Reboiler H-101
      const rebBox = document.createElement('div');
      rebBox.className = 'inst-box';
      rebBox.innerHTML = `<div class="kicker" style="color:var(--flame)">Reboiler H-101 &amp; Still</div>`;
      rebBox.appendChild(makeSliderRow('Reboiler Temp', `${state.params.reboilerTempC} °C`, 175, 215, 1, state.params.reboilerTempC, (v) => { state.params.reboilerTempC = v; return `${v} °C`; }));
      if (tier !== 'basic') {
        rebBox.appendChild(makeSliderRow('Stripping Gas', `+${state.params.strippingGasBoost.toFixed(2)} wt%`, 0, 1.0, 0.05, state.params.strippingGasBoost, (v) => { state.params.strippingGasBoost = v; return `+${v.toFixed(2)} wt%`; }));
      }
      if (tier === 'full') {
        rebBox.appendChild(makeSliderRow('Exchanger Eff', `${state.params.exchangerEffPct}%`, 40, 95, 1, state.params.exchangerEffPct, (v) => { state.params.exchangerEffPct = v; return `${v}%`; }));
        rebBox.appendChild(makeSliderRow('Makeup TEG Boost', `+${state.params.makeupBoost.toFixed(2)} wt%`, 0, 0.4, 0.05, state.params.makeupBoost, (v) => { state.params.makeupBoost = v; return `+${v.toFixed(2)} wt%`; }));
      }
      body.appendChild(rebBox);
    } else if (state.activeDrawer === 'gauges') {
      const failed = new Set(state.failedGauges.map((g) => g.tag));
      const ti104 = failed.has('TI-104') ? 198.0 : m.effectiveReboilerT;
      const dials = document.createElement('div');
      dials.className = 'dial-grid';
      dials.innerHTML =
        svgNeedleDial('Dry Gas H2O', `${m.dryWaterLbMMscf.toFixed(1)} lb`, m.dryWaterLbMMscf / 14, m.specPass ? '#7BC96F' : '#E5533D') +
        svgNeedleDial('TI-104 Reboiler', `${ti104.toFixed(1)} °C`, (ti104 - 165) / 55, m.decompositionActive ? '#E5533D' : '#F26B21') +
        svgNeedleDial('TEG Purity', `${m.tegPurityPct.toFixed(2)}%`, (m.tegPurityPct - 94) / 6, m.tegPurityPct >= 98.5 ? '#E8C766' : '#E5533D') +
        svgNeedleDial('Flash PC-102', `${m.flashPressureBar.toFixed(1)} bar`, m.flashPressureBar / 10, m.flashPressureBar > 7 ? '#E5533D' : '#D9A441');
      body.appendChild(dials);
  
      // Bar graphs
      const lc102 = failed.has('LC-102') ? 52 : state.levels.flashTankLevelPct;
      const bars = document.createElement('div');
      bars.className = 'inst-box';
      bars.innerHTML = `
        <div class="kicker">Vessel Levels &amp; Differential</div>
        <div class="bar-row"><span style="width:68px">V-102 Lvl</span><div class="bar-track"><div class="bar-fill ${lc102 > 80 ? 'alarm' : ''}" style="width:${lc102.toFixed(0)}%"></div></div><span style="width:36px;text-align:right">${lc102.toFixed(0)}%</span></div>
        <div class="bar-row"><span style="width:68px">V-104 Lvl</span><div class="bar-track"><div class="bar-fill ${state.levels.surgeLevelPct < 24 ? 'alarm' : ''}" style="width:${state.levels.surgeLevelPct.toFixed(0)}%"></div></div><span style="width:36px;text-align:right">${state.levels.surgeLevelPct.toFixed(0)}%</span></div>
        <div class="bar-row"><span style="width:68px">F-101 ΔP</span><div class="bar-track"><div class="bar-fill ${m.filterDpBar > 1.0 ? 'alarm' : ''}" style="width:${Math.min(100, (m.filterDpBar / 2.2) * 100).toFixed(0)}%"></div></div><span style="width:36px;text-align:right">${m.filterDpBar.toFixed(2)}</span></div>
        <div class="bar-row"><span style="width:68px">V-101 ΔP</span><div class="bar-track"><div class="bar-fill ${m.absorberDpBar > 0.9 ? 'warn' : ''}" style="width:${Math.min(100, (m.absorberDpBar / 1.8) * 100).toFixed(0)}%"></div></div><span style="width:36px;text-align:right">${m.absorberDpBar.toFixed(2)}</span></div>
      `;
      body.appendChild(bars);
  
      // LED Alarm Lamps
      const ledBox = document.createElement('div');
      ledBox.className = 'inst-box';
      ledBox.innerHTML = `<div class="kicker">Annunciator LEDs</div><div class="led-grid">
        <div class="led-lamp ${m.specPass ? 'ok' : 'crit'}"><span class="led-bulb"></span>SPEC &le;7 lb</div>
        <div class="led-lamp ${m.isPumpDead ? 'crit' : m.pumpCavitate ? 'warn' : 'ok'}"><span class="led-bulb"></span>PUMP P-101</div>
        <div class="led-lamp ${m.decompositionActive ? 'crit' : 'ok'}"><span class="led-bulb"></span>TI-104 &le;204°</div>
        <div class="led-lamp ${m.glycolLossGalMMscf > 0.35 ? 'warn' : 'ok'}"><span class="led-bulb"></span>TEG LOSS ${m.glycolLossGalMMscf.toFixed(2)}</div>
      </div>`;
      body.appendChild(ledBox);
  
      // Tray Water Profile Graph
      const profBox = document.createElement('div');
      profBox.className = 'inst-box';
      const barsSvg = m.trayProfile.map((tp, i) => {
        const w = Math.min(100, Math.round((tp.gasWaterLbMMscf / Math.max(20, state.params.inletWaterLbMMscf)) * 100));
        return `<div class="bar-row"><span style="width:28px;font-family:var(--font-mono)">T${tp.trayIndex}</span><div class="bar-track"><div class="bar-fill" style="width:${w}%;background:${tp.gasWaterLbMMscf <= 7 ? 'var(--dry-gas)' : 'var(--wet-gas)'}"></div></div><span style="width:42px;font-family:var(--font-mono);text-align:right">${tp.gasWaterLbMMscf}</span></div>`;
      }).join('');
      profBox.innerHTML = `<div class="kicker">Absorber Tray Gas H2O (lb/MMscf)</div>${barsSvg}`;
      body.appendChild(profBox);
    } else if (state.activeDrawer === 'logbook') {
      const covCard = document.createElement('div');
      covCard.className = 'inst-box';
      covCard.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center">
        <span class="kicker">Fault Library Coverage</span>
        <span style="font-family:var(--font-mono);font-size:12px;color:var(--dry-gas)">${state.progress.fixedFaults.length} / ${ALL_FAULT_IDS.length} Fixed</span>
      </div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.round((state.progress.fixedFaults.length / ALL_FAULT_IDS.length) * 100)}%"></div></div>`;
      body.appendChild(covCard);
  
      const logsBox = document.createElement('div');
      logsBox.className = 'inst-box';
      logsBox.innerHTML = `<div class="kicker">Shift Operations Log</div>` + (
        state.logbook.length === 0
          ? `<div style="color:var(--text-muted);font-size:12px">No logged events yet. Tap 3D vessels to run field checks.</div>`
          : state.logbook.slice(0, 18).map((l) => `<div style="font-size:12px;border-bottom:1px solid var(--border);padding:3px 0"><span style="font-family:var(--font-mono);color:var(--dry-gas)">[${l.time} ${l.tag}]</span> ${l.text}</div>`).join('')
      );
      body.appendChild(logsBox);
    } else if (state.activeDrawer === 'learn') {
      const sponge = document.createElement('div');
      sponge.className = 'inst-box';
      sponge.innerHTML = `<div class="kicker" style="color:var(--dry-gas)">How TEG Dehydration Works</div>
        <p style="font-size:13px;line-height:1.45;color:var(--text)">Imagine TEG glycol as a <strong>dry sponge</strong> pouring down tower V-101 while wet gas rises through it. The sponge soaks up water vapor so sales gas exits dry (&le; 7 lb/MMscf). Down below, flash tank V-102 vents methane, filter F-101 traps dirt, and fire-tube H-101 boils the water out of the sponge at <strong>196–202 °C</strong> (never past 204 °C!).</p>`;
      body.appendChild(sponge);
  
      if (state.mission) {
        const hintBox = document.createElement('div');
        hintBox.className = 'inst-box';
        const tierHints = CAREER_RANKS[Math.max(0, state.rank - 1)].hintsMode;
        hintBox.innerHTML = `<div class="kicker" style="color:var(--lean-teg)">Mission Hint</div>
          <p style="font-size:13px">${tierHints === 'none' ? 'Hints disabled at this rank.' : state.mission.hint || 'Check unit gauges and 3D cues.'}</p>`;
        body.appendChild(hintBox);
      }
  
      const spotBtn = document.createElement('button');
      spotBtn.type = 'button';
      spotBtn.className = 'btn btn-sm';
      spotBtn.textContent = 'Replay 45s Spotlight Tour';
      spotBtn.addEventListener('click', () => { closeDrawer(); startSpotlightTutorial(); });
      body.appendChild(spotBtn);
    } else if (state.activeDrawer === 'menu') {
      const modeCard = document.createElement('div');
      modeCard.className = 'inst-box';
      const pwaState = window.__TEG_PWA__ ? window.__TEG_PWA__.getStatus() : { isInstalled: false, isInstallable: false, isIOS: false, isOnline: navigator.onLine };
      modeCard.innerHTML = `<div class="kicker">Game Modes &amp; View</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <button type="button" class="btn btn-sm" id="mn-career">Career</button>
          <button type="button" class="btn btn-sm btn-warn" id="mn-exam">LIVE EXAM</button>
          <button type="button" class="btn btn-sm" id="mn-cinema">Cinema (H)</button>
          <button type="button" class="btn btn-sm" id="mn-fs">Fullscreen</button>
          <button type="button" class="btn btn-sm" id="mn-sound">Audio: ${state.soundEnabled ? 'ON' : 'OFF'}</button>
          <button type="button" class="btn btn-sm" id="mn-reset">Reset Loop</button>
        </div>
        ${pwaState.isInstalled
          ? '<div style="margin-top:4px;font-size:11px;font-family:var(--font-mono);color:var(--healthy)">APP INSTALLED · OFFLINE READY</div>'
          : '<button type="button" class="btn btn-sm" id="mn-install" style="width:100%;margin-top:4px;border-color:var(--healthy);color:var(--healthy)">Download / Install App</button>'}`;
      modeCard.querySelector('#mn-career').addEventListener('click', () => { closeDrawer(); openCareerModal(); });
      modeCard.querySelector('#mn-exam').addEventListener('click', () => { closeDrawer(); openExamSetupModal(); });
      modeCard.querySelector('#mn-cinema').addEventListener('click', () => toggleCinemaMode(true));
      modeCard.querySelector('#mn-fs').addEventListener('click', requestLandscapeFullscreen);
      modeCard.querySelector('#mn-sound').addEventListener('click', () => {
        state.soundEnabled = !state.soundEnabled;
        sound.setEnabled(state.soundEnabled);
        renderDrawerContent();
      });
      modeCard.querySelector('#mn-reset').addEventListener('click', () => {
        state.params = { ...DEFAULT_PARAMS, faults: [] };
        state.failedGauges = [];
        sceneController.rebuildAbsorberInternals();
        showToast('Loop restored to clean design nominal.', 'var(--dry-gas)');
        renderDrawerContent();
      });
      const mnInstall = modeCard.querySelector('#mn-install');
      if (mnInstall) {
        mnInstall.addEventListener('click', () => { closeDrawer(); triggerStudentInstall(); });
      }
      body.appendChild(modeCard);

      // Group 1: Camera Views
      const camCard = document.createElement('div');
      camCard.className = 'inst-box';
      camCard.innerHTML = `<div class="kicker" style="color:var(--dry-gas)">Camera Views</div>
        <div class="seg-bar">
          <button type="button" class="seg-btn ${state.cameraPreset === 'overview' ? 'active' : ''}" data-cam="overview">Overview</button>
          <button type="button" class="seg-btn ${state.cameraPreset === 'absorber' ? 'active' : ''}" data-cam="absorber">Absorber</button>
          <button type="button" class="seg-btn ${state.cameraPreset === 'regen' ? 'active' : ''}" data-cam="regen">Regen</button>
          <button type="button" class="seg-btn ${state.cameraPreset === 'pump' ? 'active' : ''}" data-cam="pump">Pump</button>
          <button type="button" class="seg-btn ${state.cameraPreset === 'flare' ? 'active' : ''}" data-cam="flare">Flare</button>
        </div>`;
      camCard.querySelectorAll('[data-cam]').forEach((b) => b.addEventListener('click', () => {
        sceneController.setCameraPreset(b.dataset.cam);
        renderDrawerContent();
      }));
      body.appendChild(camCard);

      // Group 2: Shift Speed
      const spdCard = document.createElement('div');
      spdCard.className = 'inst-box';
      spdCard.innerHTML = `<div class="kicker" style="color:var(--lean-teg)">Shift Speed</div>
        <div class="seg-bar">
          <button type="button" class="seg-btn ${state.speedMult === 0.5 ? 'active' : ''}" data-spd="0.5">0.5x</button>
          <button type="button" class="seg-btn ${state.speedMult === 1 ? 'active' : ''}" data-spd="1">1x</button>
          <button type="button" class="seg-btn ${state.speedMult === 2 ? 'active' : ''}" data-spd="2">2x</button>
          <button type="button" class="seg-btn ${state.speedMult === 4 ? 'active' : ''}" data-spd="4">4x</button>
        </div>`;
      spdCard.querySelectorAll('[data-spd]').forEach((b) => b.addEventListener('click', () => {
        state.speedMult = parseFloat(b.dataset.spd);
        renderDrawerContent();
      }));
      body.appendChild(spdCard);

      // Group 3: Graphics Quality
      const qCard = document.createElement('div');
      qCard.className = 'inst-box';
      qCard.innerHTML = `<div class="kicker">Graphics Quality</div>
        <div class="seg-bar">
          <button type="button" class="seg-btn ${state.qualityTier === 'light' ? 'active' : ''}" data-q="light">Light</button>
          <button type="button" class="seg-btn ${state.qualityTier === 'balanced' ? 'active' : ''}" data-q="balanced">Balanced</button>
          <button type="button" class="seg-btn ${state.qualityTier === 'high' ? 'active' : ''}" data-q="high">High</button>
        </div>`;
      qCard.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
        sceneController.applyQualityTier(b.dataset.q);
        renderDrawerContent();
      }));
      body.appendChild(qCard);

      // Send Feedback link (GitHub Issues)
      const fbCard = document.createElement('div');
      fbCard.className = 'inst-box';
      fbCard.innerHTML = `<div class="kicker">Feedback &amp; Bug Reports</div>
        <a class="btn btn-sm" id="mn-feedback" href="${LECTURER_CONFIG.feedbackUrl}" target="_blank" rel="noopener noreferrer" style="width:100%">
          <span>Send Feedback</span>
          <svg width="14" height="14" aria-hidden="true"><use href="#ic-external"/></svg>
        </a>`;
      body.appendChild(fbCard);
  
      // Sandbox Fault Injector (only in Sandbox mode!)
      if (state.mode === 'sandbox') {
        const inj = document.createElement('div');
        inj.className = 'inst-box';
        const opts = ALL_FAULT_IDS.map((id) => `<option value="${id}">[${FAULT_LIBRARY[id].category}] ${FAULT_LIBRARY[id].name}</option>`).join('');
        inj.innerHTML = `<div class="kicker" style="color:var(--wet-gas)">Sandbox Fault Injector (85)</div>
          <select id="inj-sel" style="background:var(--bg-input);color:var(--text);border:1px solid var(--border);padding:6px;font-size:12px">${opts}</select>
          <div class="seg-bar">
            <button type="button" class="btn btn-sm btn-warn" id="inj-go">Inject Fault</button>
            <button type="button" class="btn btn-sm" id="inj-clr">Clear All</button>
          </div>`;
        inj.querySelector('#inj-go').addEventListener('click', () => {
          injectFault(inj.querySelector('#inj-sel').value);
        });
        inj.querySelector('#inj-clr').addEventListener('click', () => {
          state.params.faults = [];
          state.failedGauges = [];
          showToast('All active faults cleared.', 'var(--healthy)');
        });
        body.appendChild(inj);
      }
    }
  }
  
  // =========================================================================
  // RANK 1 SPOTLIGHT TUTORIAL (4 STEPS, <=45s)
  // =========================================================================
  const SPOTLIGHT_STEPS = [
    { sel: '#canvas-mount', title: '1 / 4 · Orbit & Tap Equipment', text: 'Drag with one finger (or mouse) to orbit the skid. Tap any vessel like V-101 or H-101 to inspect its gauge & run field actions.' },
    { sel: '[data-drawer="controls"]', title: '2 / 4 · Controls Drawer', text: 'Tap Controls on the left dock to open compact loop sliders. Rank 1 starts with the 4 core dehydration knobs.' },
    { sel: '[data-drawer="gauges"]', title: '3 / 4 · Gauges & Trays', text: 'Tap Gauges to inspect needle dials, ΔP bars, alarm LEDs, and live water removal tray by tray.' },
    { sel: '#hud-drygas-chip', title: '4 / 4 · Hold Spec <= 7.0 lb/MMscf', text: 'Keep Dry Gas H2O green PASS (<= 7.0 lb/MMscf) while protecting H-101 below 204 °C. You are cleared to run!' },
  ];
  
  function startSpotlightTutorial() {
    state.spotlightStep = 0;
    renderSpotlightStep();
    document.getElementById('spotlight-overlay').classList.add('open');
  }
  function stopSpotlightTutorial() {
    state.spotlightStep = -1;
    document.getElementById('spotlight-overlay').classList.remove('open');
    state.progress.tutorialSeen = true;
    saveProgress(state.progress);
  }
  function renderSpotlightStep() {
    const st = SPOTLIGHT_STEPS[state.spotlightStep];
    if (!st) { stopSpotlightTutorial(); return; }
    document.getElementById('spot-step-lbl').textContent = st.title;
    document.getElementById('spot-text').textContent = st.text;
    document.getElementById('btn-spot-next').textContent = state.spotlightStep === SPOTLIGHT_STEPS.length - 1 ? 'Start' : 'Next';
    const target = document.querySelector(st.sel);
    const ring = document.getElementById('spotlight-ring');
    if (target) {
      const r = target.getBoundingClientRect();
      const pad = st.sel === '#canvas-mount' ? -40 : 6;
      ring.style.left = `${Math.max(8, r.left - pad)}px`;
      ring.style.top = `${Math.max(8, r.top - pad)}px`;
      ring.style.width = `${Math.max(40, r.width + pad * 2)}px`;
      ring.style.height = `${Math.max(40, r.height + pad * 2)}px`;
    }
  }
  document.getElementById('btn-spot-next').addEventListener('click', () => {
    state.spotlightStep++;
    renderSpotlightStep();
  });
  document.getElementById('btn-spot-skip').addEventListener('click', stopSpotlightTutorial);
  
  // =========================================================================
  // CAREER MODE MODAL & MISSION RUNNER (RANKS 1..6)
  // =========================================================================
  function startCareerMission(missionId) {
    const mDefObj = CAREER_MISSIONS.find((m) => m.id === missionId);
    if (!mDefObj) return;
    state.mode = 'career';
    state.rank = mDefObj.rank;
    state.exam = null;
    state.params = { ...DEFAULT_PARAMS, ...(mDefObj.setup || {}), faults: [] };
    state.failedGauges = [];
    state.cascadeTimers = {};
    mDefObj.faults.forEach((f) => injectFault(f));
    sceneController.rebuildAbsorberInternals();
    state.mission = {
      ...mDefObj,
      remainingSec: mDefObj.durationSec,
      elapsedSec: 0,
      completed: false,
    };
    document.getElementById('modal-career').classList.remove('open');
    enterPlayingState();
    addLog('MISSION', `${mDefObj.title}: ${mDefObj.brief}`, 'INFO');
    showToast(mDefObj.brief, 'var(--dry-gas)');
    if (mDefObj.id === 'r1_m1' && !state.progress.tutorialSeen) {
      startSpotlightTutorial();
    }
  }
  
  function openCareerModal() {
    const body = document.getElementById('career-modal-body');
    body.innerHTML = '';
    CAREER_RANKS.forEach((rk) => {
      const unlocked = rk.rank <= state.progress.rank;
      const sec = document.createElement('div');
      sec.className = 'inst-box';
      sec.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center">
        <div><span class="kicker" style="color:${unlocked ? 'var(--lean-teg)' : 'var(--text-muted)'}">Rank ${rk.rank} · ${rk.title}</span><div style="font-size:13px;color:var(--text-muted)">${rk.desc}</div></div>
        <span style="font-family:var(--font-mono);font-size:12px;color:${unlocked ? 'var(--healthy)' : 'var(--text-muted)'}">${unlocked ? 'UNLOCKED' : 'LOCKED'}</span>
      </div>`;
      const grid = document.createElement('div');
      grid.className = 'rank-grid';
      CAREER_MISSIONS.filter((m) => m.rank === rk.rank).forEach((ms) => {
        const stars = state.progress.missionStars[ms.id] || 0;
        const card = document.createElement('div');
        card.className = `mission-card ${unlocked ? '' : 'locked'}`;
        card.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><strong style="font-size:14px">${ms.title}</strong><span style="font-family:var(--font-mono);font-size:12px;color:var(--lean-teg)">${stars > 0 ? '*'.repeat(stars) : '--'}</span></div>
          <div style="font-size:12px;color:var(--text-muted);line-height:1.35">${ms.brief}</div>
          <button type="button" class="btn btn-sm ${unlocked ? 'btn-primary' : ''}" ${unlocked ? '' : 'disabled'}>Deploy</button>`;
        if (unlocked) card.querySelector('button').addEventListener('click', () => startCareerMission(ms.id));
        grid.appendChild(card);
      });
      sec.appendChild(grid);
      body.appendChild(sec);
    });
    document.getElementById('modal-career').classList.add('open');
  }
  document.getElementById('btn-close-career').addEventListener('click', () => {
    document.getElementById('modal-career').classList.remove('open');
  });

  // Mission Complete Card (stars, time, 2-line "what fixed it", Next / Retry)
  let lastCompletedMissionId = null;
  function openMissionCompleteModal({ mission, stars, elapsedSec, promotedToRank }) {
    const modal = document.getElementById('modal-mission-complete');
    if (!modal || !mission) return;
    lastCompletedMissionId = mission.id;

    document.getElementById('mc-kicker').textContent = `Rank ${mission.rank} · Mission Complete`;
    document.getElementById('mc-title').textContent = mission.title;

    const sec = Math.max(0, Math.round(elapsedSec));
    document.getElementById('mc-time').textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

    const starsEl = document.getElementById('mc-stars');
    starsEl.innerHTML = [1, 2, 3].map((n) => (
      `<svg class="mc-star-svg ${n <= stars ? 'earned' : ''}" aria-hidden="true"><use href="#ic-star"/></svg>`
    )).join('');
    starsEl.setAttribute('aria-label', `${stars} of 3 stars earned`);

    const promoEl = document.getElementById('mc-promo');
    if (promotedToRank) {
      promoEl.style.display = 'block';
      promoEl.textContent = `Promoted to Rank ${promotedToRank}!`;
    } else {
      promoEl.style.display = 'none';
    }

    const summaryEl = document.getElementById('mc-summary');
    summaryEl.textContent = mission.fixSummary || 'Process faults cleared and sales gas returned below spec.\nTEG circulation and regeneration heat stabilized.';

    const idx = CAREER_MISSIONS.findIndex((m) => m.id === mission.id);
    const nextMission = idx >= 0 && idx < CAREER_MISSIONS.length - 1 ? CAREER_MISSIONS[idx + 1] : null;
    const nextBtn = document.getElementById('btn-mc-next');
    if (nextMission) {
      nextBtn.textContent = 'Next Mission';
      nextBtn.dataset.nextId = nextMission.id;
    } else {
      nextBtn.textContent = 'Career Map';
      nextBtn.dataset.nextId = '';
    }

    closeDrawer();
    closeUnitPopover();
    modal.classList.add('open');
  }

  function closeMissionCompleteModal() {
    const modal = document.getElementById('modal-mission-complete');
    if (modal) modal.classList.remove('open');
  }

  document.getElementById('btn-close-mc').addEventListener('click', closeMissionCompleteModal);
  document.getElementById('btn-mc-retry').addEventListener('click', () => {
    closeMissionCompleteModal();
    if (lastCompletedMissionId) startCareerMission(lastCompletedMissionId);
  });
  document.getElementById('btn-mc-map').addEventListener('click', () => {
    closeMissionCompleteModal();
    openCareerModal();
  });
  document.getElementById('btn-mc-next').addEventListener('click', (e) => {
    const nextId = e.currentTarget.dataset.nextId;
    closeMissionCompleteModal();
    if (nextId) startCareerMission(nextId);
    else openCareerModal();
  });

  // Collapsible Stream Colour Legend toggle
  const legendWrap = document.getElementById('stream-legend');
  const legendToggle = document.getElementById('stream-legend-toggle');
  if (legendWrap && legendToggle) {
    legendToggle.addEventListener('click', () => {
      registerUserActivity();
      const isCollapsed = legendWrap.classList.toggle('collapsed');
      legendToggle.setAttribute('aria-expanded', String(!isCollapsed));
    });
  }
  
  // =========================================================================
  // LIVE SIMULATION EXAM SETUP, ESCALATION, DIAGNOSIS & DEBRIEF
  // =========================================================================
  function openExamSetupModal() {
    document.getElementById('exam-modal-kicker').textContent = 'Certification Assessment';
    document.getElementById('exam-modal-title').textContent = 'Live Simulation Exam';
    const body = document.getElementById('exam-modal-body');
    const seedDefault = Math.floor(1000 + Math.random() * 9000);
    body.innerHTML = `
      <p style="font-size:14px;color:var(--text-muted)">Active fault names and the LEARN drawer are hidden during exams. The seeded fault scheduler prioritizes faults you have not fixed yet (${state.progress.fixedFaults.length}/${ALL_FAULT_IDS.length} cleared).</p>
      <div class="inst-box">
        <div class="ctrl-row">
          <div class="ctrl-head"><span>Exam Seed</span><span class="ctrl-val" id="ex-seed-val">${seedDefault}</span></div>
          <input type="number" id="ex-seed-inp" value="${seedDefault}" style="background:var(--bg-input);color:var(--text);border:1px solid var(--border);padding:6px;font-family:var(--font-mono)">
        </div>
      </div>
      <div class="rank-grid">
        <div class="mission-card current"><strong>Quick Drill</strong><div style="font-size:12px;color:var(--text-muted)">3 faults · 10:00 shift · Fast triage test</div><button type="button" class="btn btn-primary btn-sm" data-extype="quick">Start Quick (10m)</button></div>
        <div class="mission-card current"><strong>Rank Assessment</strong><div style="font-size:12px;color:var(--text-muted)">5 faults · 20:00 shift · Rank readiness</div><button type="button" class="btn btn-primary btn-sm" data-extype="rank">Start Rank (20m)</button></div>
        <div class="mission-card current"><strong>Full Certification</strong><div style="font-size:12px;color:var(--text-muted)">10 faults · 45:00 shift · Cascades &amp; double faults</div><button type="button" class="btn btn-warn btn-sm" data-extype="certification">Start Cert (45m)</button></div>
      </div>
    `;
    body.querySelectorAll('[data-extype]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const seed = parseInt(body.querySelector('#ex-seed-inp').value, 10) || seedDefault;
        startExamShift(btn.dataset.extype, seed);
      });
    });
    document.getElementById('modal-exam').classList.add('open');
  }
  
  function startExamShift(examType, seed) {
    const durationSec = examType === 'quick' ? 600 : examType === 'rank' ? 1200 : 2700;
    const schedule = generateExamFaultSchedule(examType, seed, {
      seen: state.progress.seenFaults,
      fixed: state.progress.fixedFaults,
    });
    state.mode = 'exam';
    state.mission = null;
    state.params = { ...DEFAULT_PARAMS, faults: [] };
    state.failedGauges = [];
    state.cascadeTimers = {};
    sceneController.rebuildAbsorberInternals();
    state.exam = {
      examType, seed, durationSec, remainingSec: durationSec, elapsedSec: 0,
      schedule, nextIdx: 0, encountered: [],
      onSpecSec: 0, lossSum: 0, lossSamples: 0,
      harmfulActions: 0, safetyViolations: 0, hintsUsed: 0,
      ended: false,
    };
    document.getElementById('modal-exam').classList.remove('open');
    enterPlayingState();
    addLog('EXAM', `Started ${examType.toUpperCase()} exam (seed ${seed}).`, 'INFO');
    showToast('Exam started! Monitor gauges & 3D skid for disturbances.', 'var(--wet-gas)');
  }
  
  function openExamDiagnosisModal() {
    if (!state.exam || state.exam.ended) return;
    state.exam.ended = true;
    document.getElementById('exam-modal-kicker').textContent = 'End-Of-Shift Debrief';
    document.getElementById('exam-modal-title').textContent = 'Root-Cause Diagnosis';
    const body = document.getElementById('exam-modal-body');
    const enc = state.exam.encountered;
    if (enc.length === 0) {
      renderExamDebrief({});
      document.getElementById('modal-exam').classList.add('open');
      return;
    }
    body.innerHTML = `<p style="font-size:13px;color:var(--text-muted)">Identify the true root cause for each disturbance observed during your shift before viewing the score report.</p>`;
    enc.forEach((rec, idx) => {
      const f = FAULT_LIBRARY[rec.id];
      const distractors = ALL_FAULT_IDS.filter((id) => id !== rec.id && FAULT_LIBRARY[id].category === f.category).slice(0, 2);
      while (distractors.length < 2) {
        const extra = ALL_FAULT_IDS.find((id) => id !== rec.id && !distractors.includes(id));
        if (extra) distractors.push(extra); else break;
      }
      const choices = [rec.id, ...distractors].sort();
      const box = document.createElement('div');
      box.className = 'inst-box';
      box.innerHTML = `<div class="kicker">Event ${idx + 1} · Unit ${f.unitId} (${rec.fixed ? 'FIXED' : 'UNRESOLVED'})</div>
        <div style="font-size:13px">${f.gaugeEffect}</div>
        <select class="diag-sel" data-target="${rec.id}" style="background:var(--bg-input);color:var(--text);border:1px solid var(--border);padding:6px;font-size:13px">
          ${choices.map((cid) => `<option value="${cid}">${FAULT_LIBRARY[cid].name}</option>`).join('')}
        </select>`;
      body.appendChild(box);
    });
    const subBtn = document.createElement('button');
    subBtn.type = 'button';
    subBtn.className = 'btn btn-primary';
    subBtn.textContent = 'Grade Shift & View Coverage Grid';
    subBtn.addEventListener('click', () => {
      const answers = {};
      body.querySelectorAll('.diag-sel').forEach((sel) => { answers[sel.dataset.target] = sel.value; });
      renderExamDebrief(answers);
    });
    body.appendChild(subBtn);
    document.getElementById('modal-exam').classList.add('open');
  }
  
  function renderExamDebrief(answers) {
    const ex = state.exam;
    const enc = ex.encountered;
    let diagOk = 0, detectSum = 0, detectCnt = 0, fixSum = 0, fixedCnt = 0;
    enc.forEach((rec) => {
      if (answers[rec.id] === rec.id) diagOk++;
      if (rec.detectedAtSec != null) { detectSum += Math.max(2, rec.detectedAtSec - rec.startedAtSec); detectCnt++; }
      if (rec.fixed) { fixedCnt++; fixSum += Math.max(4, rec.fixedAtSec - rec.startedAtSec); }
    });
    const scored = computeExamScore({
      totalShiftSec: Math.max(1, ex.elapsedSec),
      onSpecSec: ex.onSpecSec,
      faultsTotal: enc.length,
      faultsFixed: fixedCnt,
      avgDetectSec: detectCnt > 0 ? detectSum / detectCnt : 40,
      avgFixSec: fixedCnt > 0 ? fixSum / fixedCnt : 90,
      diagnosisCorrect: diagOk,
      diagnosisTotal: enc.length,
      harmfulActionsCount: ex.harmfulActions,
      avgTegLoss: ex.lossSamples > 0 ? ex.lossSum / ex.lossSamples : 0.15,
      safetyViolations: ex.safetyViolations,
      hintsUsed: ex.hintsUsed,
    });
  
    document.getElementById('exam-modal-kicker').textContent = `Seed ${ex.seed} · ${ex.examType.toUpperCase()}`;
    document.getElementById('exam-modal-title').textContent = `${scored.totalScore}/100 · ${scored.grade}`;
    const body = document.getElementById('exam-modal-body');
    const encSet = new Set(enc.map((e) => e.id));
    const fixedSet = new Set(state.progress.fixedFaults);
    const seenSet = new Set(state.progress.seenFaults);
  
    body.innerHTML = `
      <div class="dial-grid" style="grid-template-columns:repeat(3,1fr)">
        <div class="inst-box"><span class="kicker">On-Spec Time</span><strong>${scored.breakdown.specPts}/25 pts</strong></div>
        <div class="inst-box"><span class="kicker">Detect + Fix</span><strong>${scored.breakdown.detectPts + scored.breakdown.fixPts}/35 pts</strong></div>
        <div class="inst-box"><span class="kicker">Root-Cause Diag</span><strong>${scored.breakdown.diagPts}/20 pts</strong></div>
      </div>
      <div class="inst-box">
        <div class="kicker">Shift Timeline &amp; Physics Summary</div>
        ${enc.length === 0 ? '<div style="font-size:13px;color:var(--text-muted)">Ended before scheduled faults triggered.</div>' : enc.map((rec) => {
          const f = FAULT_LIBRARY[rec.id];
          return `<div style="border-bottom:1px solid var(--border);padding:5px 0;font-size:12px">
            <strong style="color:${rec.fixed ? 'var(--healthy)' : 'var(--alarm)'}">${f.name}</strong> (${f.unitId}) — ${rec.fixed ? 'Fixed cleanly' : 'Unresolved'}<br>
            <span style="color:var(--text-muted)">${f.debriefPhysics}</span>
          </div>`;
        }).join('')}
      </div>
      <div class="inst-box">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="kicker">Full 85-Fault Coverage Grid</span>
          <span style="font-family:var(--font-mono);font-size:12px;color:var(--dry-gas)">${fixedSet.size}/${ALL_FAULT_IDS.length} Fixed</span>
        </div>
        <div class="cov-grid">
          ${ALL_FAULT_IDS.map((fid) => {
            const cls = fixedSet.has(fid) ? 'fixed' : (encSet.has(fid) ? 'missed' : (seenSet.has(fid) ? 'seen' : ''));
            const stLbl = fixedSet.has(fid) ? 'FIXED' : (encSet.has(fid) ? 'MISSED' : (seenSet.has(fid) ? 'SEEN' : '--'));
            return `<div class="cov-cell ${cls}"><span>${FAULT_LIBRARY[fid].name.slice(0, 19)}</span><span style="font-family:var(--font-mono);font-size:10px">${stLbl}</span></div>`;
          }).join('')}
        </div>
      </div>
    `;
  }
  
  document.getElementById('btn-close-exam').addEventListener('click', () => {
    document.getElementById('modal-exam').classList.remove('open');
  });
  document.getElementById('btn-exam-submit').addEventListener('click', openExamDiagnosisModal);
  
  // =========================================================================
  // TITLE SCREEN, NAVIGATION & KEYBOARD SHORTCUTS
  // =========================================================================
  function enterPlayingState() {
    state.screen = 'playing';
    document.body.dataset.state = 'playing';
    document.getElementById('screen-title').classList.add('hidden');
    document.getElementById('dock-btn-learn').style.display = canAccessLearnDrawer() ? 'flex' : 'none';
    document.getElementById('btn-exam-submit').style.display = state.mode === 'exam' ? 'inline-flex' : 'none';
    registerUserActivity();
    syncHudVisibility();
  }
  
  function updateTitleSummary() {
    const el = document.getElementById('title-progress-summary');
    const rk = CAREER_RANKS[Math.max(0, state.progress.rank - 1)];
    if (el) el.textContent = `Rank ${rk.rank} ${rk.title} · ${state.progress.fixedFaults.length}/${ALL_FAULT_IDS.length} Faults Solved`;
  }
  updateTitleSummary();
  
  document.getElementById('btn-start-career').addEventListener('click', () => {
    requestLandscapeFullscreen();
    openCareerModal();
  });
  document.getElementById('btn-start-exam').addEventListener('click', () => {
    requestLandscapeFullscreen();
    openExamSetupModal();
  });
  document.getElementById('btn-start-sandbox').addEventListener('click', () => {
    requestLandscapeFullscreen();
    state.mode = 'sandbox';
    state.mission = null;
    state.exam = null;
    state.params = { ...DEFAULT_PARAMS, faults: [] };
    sceneController.rebuildAbsorberInternals();
    enterPlayingState();
  });
  document.getElementById('btn-title-fs').addEventListener('click', requestLandscapeFullscreen);
  document.getElementById('btn-portrait-fs').addEventListener('click', requestLandscapeFullscreen);
  document.getElementById('btn-hud-fs').addEventListener('click', requestLandscapeFullscreen);
  document.getElementById('btn-hud-cinema').addEventListener('click', () => toggleCinemaMode());
  document.getElementById('hud-status-chip').addEventListener('click', () => {
    if (state.mode === 'exam') openExamDiagnosisModal();
    else openCareerModal();
  });
  
  // =========================================================================
  // PWA INSTALL UI & OFFLINE INDICATOR
  // =========================================================================
  function openInstallGuideModal(pwa) {
    const body = document.getElementById('install-modal-body');
    const modal = document.getElementById('modal-install');
    if (!body || !modal) return;
    const isIOS = pwa && pwa.isIOS;
    body.innerHTML = isIOS
      ? `<p style="font-size:13px;color:var(--text-muted)">Install <strong>TEG Rig Operator</strong> on your iPhone or iPad to run full-screen in landscape and practice offline:</p>
         <ol class="install-steps">
           <li>Tap the <strong>Share</strong> icon in the Safari toolbar.</li>
           <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
           <li>Tap <strong>Add</strong>, then launch <strong>TEG Rig</strong> from your Home Screen.</li>
         </ol>
         <div class="inst-box" style="font-size:12px;color:var(--dry-gas)">3D Three.js models and course missions cache automatically for offline classroom use.</div>`
      : `<p style="font-size:13px;color:var(--text-muted)">Install <strong>TEG Rig Operator</strong> directly to your phone, tablet, or laptop so it opens like a native app and works offline:</p>
         <ol class="install-steps">
           <li><strong>Chrome / Edge (Desktop):</strong> Click the <strong>Install</strong> icon on the right side of the address bar, or open browser Menu (&vellip;) &rarr; <strong>Save and share / Cast, save, and share &rarr; Install TEG Rig Operator</strong>.</li>
           <li><strong>Android Chrome:</strong> Open browser Menu (&vellip;) &rarr; <strong>Add to Home screen &rarr; Install</strong>.</li>
           <li><strong>iOS Safari:</strong> Tap <strong>Share</strong> &rarr; <strong>Add to Home Screen</strong>.</li>
         </ol>
         <div class="inst-box" style="font-size:12px;color:var(--dry-gas)">${pwa && pwa.offlineReady ? 'Offline cache is ready on this device.' : 'Keep this tab open briefly on first visit to finish caching 3D assets for offline use.'}</div>`;
    modal.classList.add('open');
  }
  
  async function triggerStudentInstall() {
    const bridge = window.__TEG_PWA__;
    if (!bridge) {
      openInstallGuideModal({ isIOS: /iphone|ipad|ipod/i.test(navigator.userAgent), offlineReady: false });
      return;
    }
    const pwa = bridge.getStatus();
    if (pwa.isInstalled) {
      showToast('TEG Rig Operator is already installed.', 'var(--healthy)');
      return;
    }
    if (pwa.isInstallable) {
      const result = await bridge.install();
      if (result === 'accepted') {
        showToast('Installing TEG Rig Operator for offline use.', 'var(--healthy)');
      }
      return;
    }
    openInstallGuideModal(pwa);
  }
  
  function syncPwaUi(pwa) {
    const titleBtn = document.getElementById('btn-title-install');
    if (titleBtn) {
      titleBtn.style.display = pwa.isInstalled ? 'none' : 'inline-flex';
    }
    const offlineChip = document.getElementById('offline-chip');
    if (offlineChip) {
      offlineChip.classList.toggle('show', !pwa.isOnline);
    }
    if (state.activeDrawer === 'menu') {
      renderDrawerContent();
    }
  }
  
  document.getElementById('btn-title-install').addEventListener('click', triggerStudentInstall);
  document.getElementById('btn-close-install').addEventListener('click', () => {
    document.getElementById('modal-install').classList.remove('open');
  });
  if (window.__TEG_PWA__) {
    window.__TEG_PWA__.subscribe(syncPwaUi);
  } else {
    window.addEventListener('teg-pwa-status', (e) => syncPwaUi(e.detail));
    syncPwaUi({ isInstalled: false, isInstallable: false, isIOS: false, isOnline: navigator.onLine });
  }
  
  window.addEventListener('keydown', (e) => {
    registerUserActivity();
    if (e.key === 'h' || e.key === 'H') {
      if (state.screen === 'playing') toggleCinemaMode();
    } else if (e.key === 'Enter' && state.screen === 'title') {
      startCareerMission(CAREER_MISSIONS[0].id);
    } else if (e.key === 'Escape') {
      if (state.activeDrawer) closeDrawer();
      else closeUnitPopover();
    }
  });
  
  window.addEventListener('resize', () => {
    registerUserActivity();
    sceneController.handleResize();
  });
  
  if (autoStartTest) {
    enterPlayingState();
  }

  return {
    showToast,
    syncHudVisibility,
    registerUserActivity,
    toggleCinemaMode,
    injectFault,
    selectEquipmentUnit,
    closeDrawer,
    closeUnitPopover,
    renderDrawerContent,
    updateHudTopReadouts,
    updateTitleSummary,
    getUnitReadoutText,
    openExamDiagnosisModal,
    openMissionCompleteModal,
  };
}
