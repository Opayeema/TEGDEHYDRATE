/**
 * @file physics.js
 * @description Pure deterministic TEG gas dehydration process physics, vessel level
 * dynamics, seeded exam fault scheduling, and exam scoring model.
 *
 * All equations are side-effect free and documented in docs/PHYSICS.md.
 */

import { LECTURER_CONFIG } from './config.js';
import { FAULT_LIBRARY, ALL_FAULT_IDS } from './faults.js';

/**
 * Estimates equilibrium water dew point of natural gas in contact with lean TEG.
 * Uses a fitted logarithmic dew-point depression correlation adjusted for pressure.
 *
 * @param {number} tegPurityWtPct - Lean TEG concentration (wt%, clamped 94.0–99.99).
 * @param {number} contactorTempC - Contactor gas/glycol operating temperature (°C).
 * @param {number} pressureBar - Absorber operating pressure (bar).
 * @returns {number} Equilibrium water dew point (°C).
 */
function computeEquilibriumDewPointC(tegPurityWtPct, contactorTempC, pressureBar) {
  const purity = Math.min(99.99, Math.max(94.0, tegPurityWtPct));
  const waterFrac = Math.max(0.0001, (100 - purity) / 100);
  const depressionBase = 29 + Math.log10(0.06 / waterFrac) * 20.5;
  const pressureAdj = 0.85 + 0.15 * (pressureBar / 55);
  return contactorTempC - Math.max(6, depressionBase * pressureAdj);
}

/**
 * Returns only recognized fault IDs currently present in params.faults.
 *
 * @param {object} params - Current operating parameter object.
 * @returns {string[]} Valid active fault IDs.
 */
function getActiveFaultList(params) {
  const list = Array.isArray(params.faults) ? [...params.faults] : [];
  return list.filter((id) => Boolean(FAULT_LIBRARY[id]));
}

/**
 * Evaluates steady-state TEG dehydration mass/energy balances, Kremser stage
 * absorption, tray water-content profile, valve openings, and alarm flags.
 *
 * @param {object} params - Process setpoints, equipment configuration, and active faults.
 * @param {object} [levels] - Current vessel liquid levels (%).
 * @returns {object} Derived process metrics, tray profile, and active alarms.
 */
function computeTegProcess(params, levels) {
  const activeFaultIds = getActiveFaultList(params);
  let trayEffMult = 1.0, circMult = 1.0, carryoverAdd = 0, lossAdd = 0, reboilerDeltaC = 0;
  let inletWaterMult = 1.0, inletTempDeltaC = 0, pressureDeltaBar = 0, gasFlowMult = 1.0;
  let purityPenalty = 0, filterDpAdd = 0, absorberDpAdd = 0, flashPressAdd = 0, fuelMult = 1.0;
  let coolerForcedOff = false, exchEffDrop = 0, pumpZero = false, pumpCavitate = false;
  let burnerOut = false, flareSurge = false, sourH2s = false, btexHigh = false;
  let reboilerFire = false, gasLeak = false, spillHazard = false;

  for (const fId of activeFaultIds) {
    const fx = FAULT_LIBRARY[fId]?.physicsEffects;
    if (!fx) continue;
    if (fx.trayEffMult !== undefined) trayEffMult *= fx.trayEffMult;
    if (fx.circMult !== undefined) circMult *= fx.circMult;
    if (fx.carryoverAdd) carryoverAdd += fx.carryoverAdd;
    if (fx.lossAdd) lossAdd += fx.lossAdd;
    if (fx.reboilerDeltaC) reboilerDeltaC += fx.reboilerDeltaC;
    if (fx.inletWaterMult) inletWaterMult *= fx.inletWaterMult;
    if (fx.inletTempDeltaC) inletTempDeltaC += fx.inletTempDeltaC;
    if (fx.pressureDeltaBar) pressureDeltaBar += fx.pressureDeltaBar;
    if (fx.gasFlowMult) gasFlowMult *= fx.gasFlowMult;
    if (fx.purityPenalty) purityPenalty += fx.purityPenalty;
    if (fx.filterDpAdd) filterDpAdd += fx.filterDpAdd;
    if (fx.absorberDpAdd) absorberDpAdd += fx.absorberDpAdd;
    if (fx.flashPressAdd) flashPressAdd += fx.flashPressAdd;
    if (fx.fuelMult) fuelMult *= fx.fuelMult;
    if (fx.coolerForcedOff) coolerForcedOff = true;
    if (fx.exchEffDrop) exchEffDrop += fx.exchEffDrop;
    if (fx.pumpZero) pumpZero = true;
    if (fx.pumpCavitate) pumpCavitate = true;
    if (fx.burnerOut) burnerOut = true;
    if (fx.flareSurge) flareSurge = true;
    if (fx.sourH2s) sourH2s = true;
    if (fx.btexHigh) btexHigh = true;
    if (fx.reboilerFire) reboilerFire = true;
    if (fx.gasLeak) gasLeak = true;
    if (fx.spillHazard) spillHazard = true;
  }

  const isPumpDead = params.pumpTripped || pumpZero;
  const effectiveGasFlow = Math.min(115, Math.max(12, params.gasFlowMMscfd * gasFlowMult));
  const effectivePressure = Math.min(105, Math.max(18, params.absorberPressureBar + pressureDeltaBar));
  const effectiveInletTemp = Math.min(68, Math.max(6, params.inletTempC + inletTempDeltaC));
  const effectiveInletWater = Math.min(110, Math.max(15, params.inletWaterLbMMscf * inletWaterMult));
  const effectiveReboilerT = Math.min(230, Math.max(145, params.reboilerTempC + reboilerDeltaC));

  const rawPurity = 96.15 + 3.0 * (1 - Math.exp(-Math.max(0, effectiveReboilerT - 170) / 14));
  const decompositionActive = effectiveReboilerT > LECTURER_CONFIG.limits.reboilerMaxTempC || activeFaultIds.includes('gly_degradation') || activeFaultIds.includes('reg_thermal_decomp');
  const degPenalty = decompositionActive ? Math.max(0.35, (effectiveReboilerT - LECTURER_CONFIG.limits.reboilerMaxTempC) * 0.12) : 0;

  let tegPurityPct = params.leanPurityOverride !== null
    ? params.leanPurityOverride
    : rawPurity + params.strippingGasBoost + params.makeupBoost - degPenalty - purityPenalty;
  if (burnerOut) tegPurityPct = Math.min(tegPurityPct, 96.4);
  tegPurityPct = Math.min(99.99, Math.max(93.2, tegPurityPct));

  const effectiveExchEff = Math.max(30, params.exchangerEffPct - exchEffDrop);
  const coolerActive = params.coolerOn && !coolerForcedOff;
  const exchLoss = ((85 - effectiveExchEff) / 45) * 14;
  const effectiveGlycolInTempC = coolerActive
    ? Math.max(effectiveInletTemp + 3, params.glycolInTempC + exchLoss * 0.35)
    : Math.min(92, params.glycolInTempC + 24 + exchLoss);

  const contactorTempC = 0.72 * effectiveInletTemp + 0.28 * effectiveGlycolInTempC;
  const effectiveCirc = isPumpDead ? 0 : Math.max(0.2, params.circRateGalPerLb * circMult);

  let baseTrayEff = params.internalsType === 'packing' ? 0.52 : 0.45;
  baseTrayEff *= trayEffMult;
  if (!coolerActive) baseTrayEff *= 0.86;
  baseTrayEff = Math.min(0.85, Math.max(0.1, baseTrayEff));

  const effectiveStages = Math.max(0.45, params.numTrays * baseTrayEff * (params.internalsType === 'packing' ? 1.15 : 1.0));
  const tempNorm = Math.exp((contactorTempC - 30) * 0.028);
  const pressureNorm = effectivePressure / 55;
  const kremserFactorA = isPumpDead ? 0 : Math.max(0.12, ((effectiveCirc / 1.55) * (0.65 + 0.35 * pressureNorm)) / tempNorm);

  let kremserApproach = 0;
  if (kremserFactorA > 0) {
    if (Math.abs(kremserFactorA - 1.0) < 0.02) kremserApproach = effectiveStages / (effectiveStages + 1);
    else {
      const aN1 = Math.pow(kremserFactorA, effectiveStages + 1);
      kremserApproach = (aN1 - kremserFactorA) / (aN1 - 1);
    }
    kremserApproach = Math.min(0.992, Math.max(0, kremserApproach));
  }

  const eqDewPointC = computeEquilibriumDewPointC(tegPurityPct, contactorTempC, effectivePressure);
  const actualDewPointC = contactorTempC - kremserApproach * (contactorTempC - eqDewPointC);
  const svpKpa = 0.61078 * Math.exp((17.27 * actualDewPointC) / (actualDewPointC + 237.3));
  let dryWaterLbMMscf = isPumpDead
    ? effectiveInletWater
    : Math.min(effectiveInletWater, Math.max(0.25, (svpKpa / (effectivePressure * 100)) * 47484 * 0.85));
  if (!isPumpDead && carryoverAdd > 0) dryWaterLbMMscf = Math.min(effectiveInletWater, dryWaterLbMMscf + carryoverAdd);

  const dewPointDepressionC = Math.max(0, effectiveInletTemp - actualDewPointC);
  const specPass = dryWaterLbMMscf <= LECTURER_CONFIG.limits.salesGasSpecLbMMscf;

  const trayProfile = [];
  const totalDrop = Math.max(0, effectiveInletWater - dryWaterLbMMscf);
  for (let i = 1; i <= params.numTrays; i++) {
    const fracHeight = i / params.numTrays;
    const gasWater = isPumpDead ? effectiveInletWater : dryWaterLbMMscf + totalDrop * Math.pow(1 - fracHeight * 0.92, 1.35);
    const loading = isPumpDead ? 0.5 : 1 - (i - 0.5) / params.numTrays;
    const gain = loading * (effectiveCirc > 0 ? Math.min(4.8, 12 / Math.max(1.2, effectiveCirc)) : 2.5);
    const trayTegPurity = Math.max(89.5, tegPurityPct - gain);
    let trayLvl = 45 + (1 - fracHeight) * 20;
    if (activeFaultIds.includes('abs_flooding') || activeFaultIds.includes('abs_downcomer_block')) trayLvl = Math.min(98, 72 + fracHeight * 24);
    else if (activeFaultIds.includes('abs_foaming')) trayLvl = Math.min(95, 65 + Math.sin(i) * 10);
    else if (activeFaultIds.includes('abs_weeping')) trayLvl = Math.max(12, 22 - fracHeight * 8);
    trayProfile.push({
      trayIndex: i, gasWaterLbMMscf: +gasWater.toFixed(2), tegPurityWtPct: +trayTegPurity.toFixed(2),
      waterLoadingFrac: Math.min(1, Math.max(0, loading)), liquidLevelPct: Math.round(trayLvl), stageEfficiencyPct: Math.round(baseTrayEff * 100),
    });
  }

  const waterRemovedLbHr = (effectiveGasFlow * Math.max(0, effectiveInletWater - dryWaterLbMMscf)) / 24;
  const glycolGpm = isPumpDead ? 0 : (waterRemovedLbHr * effectiveCirc) / 60;
  const glycolLossGalMMscf = (isPumpDead ? 0 : 0.05) + 0.0011 * effectiveGasFlow * (55 / Math.max(15, effectivePressure)) +
    Math.max(0, contactorTempC - 35) * 0.004 + (decompositionActive ? 0.14 : 0) + lossAdd;
  const exchFactor = 1.0 + ((85 - effectiveExchEff) / 100) * 0.45;
  const reboilerDutyMMBtuHr = burnerOut ? 0.01 : (0.08 + glycolGpm * (0.042 * Math.max(0.2, (effectiveReboilerT - 135) / 63)) * exchFactor + waterRemovedLbHr * 0.00115) * fuelMult;
  const fuelGasMscfd = (reboilerDutyMMBtuHr * 24) / (0.8 * 1.02);
  const ventGasMscfd = glycolGpm * (0.32 + 0.004 * effectivePressure) + (flareSurge ? 4.2 : 0) + (activeFaultIds.includes('abs_lcv_open') ? 5.5 : 0);
  const flashPressureBar = Math.max(1.2, 3.6 + (ventGasMscfd / 20) * 0.8 + flashPressAdd);
  const filterDpBar = Math.max(0.02, 0.25 + (glycolGpm / 20) * 0.25 + filterDpAdd);
  const absorberDpBar = Math.max(0.05, 0.24 + (effectiveGasFlow / 100) * 0.22 + absorberDpAdd);
  const stillOverheadTempC = 101.2 + Math.max(0, effectiveReboilerT - 198) * 0.45 + params.strippingGasBoost * 4.5 +
    (activeFaultIds.includes('reg_still_flood') || activeFaultIds.includes('reg_vapor_loss') || activeFaultIds.includes('reg_reflux_fail') ? 13.5 : 0) - (burnerOut ? 22 : 0);
  const tegPh = 7.2 - (decompositionActive ? 1.4 : 0) - (activeFaultIds.includes('gly_low_ph') || activeFaultIds.includes('gly_oxidation') || sourH2s ? 1.9 : 0);
  const h2sPpm = sourH2s ? 38 : 0.4;
  const btexLbDay = glycolGpm * 1.15 + (btexHigh ? 24.5 : 0) + (params.circRateGalPerLb > 4.2 ? (params.circRateGalPerLb - 4.2) * 5.2 : 0);

  const lcv101OpenPct = params.lcv101ManualPct !== null ? params.lcv101ManualPct : activeFaultIds.includes('abs_lcv_open') ? 100 : activeFaultIds.includes('abs_lcv_closed') ? 0 : Math.min(100, Math.max(5, 18 + (glycolGpm / 16) * 65));
  const lcv102OpenPct = params.lcv102ManualPct !== null ? params.lcv102ManualPct : activeFaultIds.includes('ctl_stuck_valve') ? 12 : Math.min(100, Math.max(5, 15 + (glycolGpm / 16) * 55 + (levels.flashTankLevelPct - 50) * 0.7));
  const pcv102OpenPct = params.pcv102ManualPct !== null ? params.pcv102ManualPct : (flashPressAdd > 3 || activeFaultIds.includes('flt_pcv_fail')) ? 8 : Math.min(100, Math.max(8, 22 + (ventGasMscfd / 10) * 50));

  const alarms = [];
  if (isPumpDead) alarms.push({ id: 'ALM-P101', tag: 'PI-102', equipmentId: 'P-101', severity: 'CRIT', message: 'Glycol pump P-101 zero flow' });
  else if (pumpCavitate) alarms.push({ id: 'ALM-P101-CAV', tag: 'PI-102', equipmentId: 'P-101', severity: 'CRIT', message: 'P-101 cavitation — low NPSH' });
  if (burnerOut && !reboilerFire) alarms.push({ id: 'ALM-H101-FLAME', tag: 'TI-104', equipmentId: 'H-101', severity: 'CRIT', message: 'H-101 burner flame-out' });
  if (reboilerFire) alarms.push({ id: 'ALM-FIRE', tag: 'ESD-H101', equipmentId: 'H-101', severity: 'CRIT', message: 'FIRE AT REBOILER H-101' });
  if (gasLeak) alarms.push({ id: 'ALM-LEL', tag: 'GD-101', equipmentId: 'FL-101', severity: 'CRIT', message: 'Flammable gas leak near skid' });
  if (sourH2s) alarms.push({ id: 'ALM-H2S', tag: 'AT-102', equipmentId: 'V-102', severity: 'CRIT', message: 'Sour H2S alarm (>25 ppm)' });
  if (decompositionActive) alarms.push({ id: 'ALM-TI104-HH', tag: 'TI-104', equipmentId: 'H-101', severity: 'CRIT', message: `TI-104 ${effectiveReboilerT.toFixed(1)}°C > 204°C` });
  else if (effectiveReboilerT < LECTURER_CONFIG.limits.reboilerLowTempWarnC) alarms.push({ id: 'ALM-TI104-L', tag: 'TI-104', equipmentId: 'H-101', severity: 'WARN', message: `TI-104 ${effectiveReboilerT.toFixed(1)}°C cold` });
  if (effectivePressure > LECTURER_CONFIG.limits.absorberHighPressureBar) alarms.push({ id: 'ALM-PI101-H', tag: 'PI-101', equipmentId: 'V-101', severity: 'CRIT', message: `PI-101 ${effectivePressure.toFixed(0)} bar > 80` });
  if (!specPass) alarms.push({ id: 'ALM-MI101-H', tag: 'V-101', equipmentId: 'V-101', severity: 'WARN', message: `Dry gas ${dryWaterLbMMscf.toFixed(1)} > 7.0 spec` });
  if (glycolLossGalMMscf > LECTURER_CONFIG.limits.glycolLossAlarmGalMMscf) alarms.push({ id: 'ALM-LOSS-H', tag: 'V-101', equipmentId: 'V-101', severity: 'CRIT', message: `TEG loss ${glycolLossGalMMscf.toFixed(2)} gal/MMscf` });
  if (filterDpBar > LECTURER_CONFIG.limits.filterDpAlarmBar || activeFaultIds.includes('ctl_false_alarm')) alarms.push({ id: 'ALM-PDI101', tag: 'PDI-101', equipmentId: 'F-101', severity: 'WARN', message: `PDI-101 ΔP ${Math.max(filterDpBar, 1.45).toFixed(2)} bar` });
  if (flashPressureBar > LECTURER_CONFIG.limits.flashHighPressureBar) alarms.push({ id: 'ALM-PC102-H', tag: 'PC-102', equipmentId: 'V-102', severity: 'CRIT', message: `PC-102 ${flashPressureBar.toFixed(1)} bar high` });
  if (btexLbDay > LECTURER_CONFIG.limits.btexAlarmLbDay) alarms.push({ id: 'ALM-BTEX', tag: 'V-103', equipmentId: 'V-103', severity: 'CRIT', message: `BTEX ${btexLbDay.toFixed(0)} lb/d limit` });
  if (spillHazard) alarms.push({ id: 'ALM-SPILL', tag: 'P-101', equipmentId: 'P-101', severity: 'WARN', message: 'Glycol containment spill active' });

  const plantTripped = reboilerFire || effectivePressure > LECTURER_CONFIG.limits.absorberTripPressureBar || levels.reboilerLevelPct < LECTURER_CONFIG.limits.reboilerTripLevelPct;
  return {
    effectiveGasFlow, effectivePressure, effectiveInletTemp, effectiveInletWater, effectiveReboilerT,
    tegPurityPct, effectiveGlycolInTempC, dryWaterLbMMscf, dewPointC: actualDewPointC, dewPointDepressionC,
    glycolLossGalMMscf, fuelGasMscfd, reboilerDutyMMBtuHr, glycolGpm, waterRemovedLbHr, ventGasMscfd,
    flashPressureBar, filterDpBar, absorberDpBar, stillOverheadTempC, tegPh, h2sPpm, btexLbDay,
    lcv101OpenPct, lcv102OpenPct, pcv102OpenPct, kremserFactorA, effectiveStages, specPass,
    decompositionActive, plantTripped, trayProfile, alarms,
    isPumpDead, pumpCavitate, burnerOut, reboilerFire, gasLeak, spillHazard, sourH2s,
  };
}

/**
 * Advances flash tank, reboiler, and surge vessel liquid levels (%) toward
 * their operating/fault target levels using first-order exponential relaxation.
 *
 * @param {object} levels - Previous vessel levels (%).
 * @param {object} params - Current operating parameters and active faults.
 * @param {object} metrics - Latest output from computeTegProcess().
 * @param {number} dtSec - Simulation timestep (s).
 * @param {number} timeSec - Elapsed simulation time (s) for surface ripple.
 * @returns {object} Updated vessel levels clamped to physical bounds.
 */
function stepVesselLevels(levels, params, metrics, dtSec, timeSec) {
  const active = getActiveFaultList(params);
  let targetFlash = Math.min(88, Math.max(18, 48 + (metrics.glycolGpm - 5.5) * 1.8));
  if (active.includes('gas_wet_slug') || active.includes('flt_level_upset') || active.includes('ctl_stuck_valve') || active.includes('ctl_lt_drift')) targetFlash = 87;
  else if (active.includes('abs_lcv_closed')) targetFlash = 16;

  let targetReb = Math.min(82, Math.max(30, 62 - (params.reboilerTempC - 198) * 0.6));
  if (active.includes('reg_hotspot')) targetReb = 26;

  let targetSurge = metrics.isPumpDead ? 89
    : (active.includes('flt_plugging') || active.includes('gly_low_inventory') || active.includes('reg_surge_level') || active.includes('pmp_seal_leak') || active.includes('abs_lcv_closed')) ? 17
    : Math.min(86, Math.max(20, 58 - (params.circRateGalPerLb - 3.0) * 3.5));

  const k = 1 - Math.exp(-0.8 * dtSec);
  const ripple = Math.sin(timeSec * 1.3) * 0.12;
  return {
    flashTankLevelPct: Math.min(95, Math.max(10, levels.flashTankLevelPct + (targetFlash - levels.flashTankLevelPct) * k + ripple)),
    reboilerLevelPct: Math.min(95, Math.max(15, levels.reboilerLevelPct + (targetReb - levels.reboilerLevelPct) * k - ripple * 0.7)),
    surgeLevelPct: Math.min(95, Math.max(10, levels.surgeLevelPct + (targetSurge - levels.surgeLevelPct) * k + ripple * 0.5)),
  };
}

/**
 * Deterministic 32-bit seeded PRNG (Mulberry32) used for reproducible exams.
 *
 * @param {number} seed - Integer seed.
 * @returns {() => number} Function yielding pseudo-random floats in [0, 1).
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds a seeded exam fault injection schedule that prioritizes unseen faults
 * first so students progress toward 100% fault-library coverage.
 *
 * @param {'quick'|'rank'|'certification'} examType - Exam tier.
 * @param {number} seed - Reproducible RNG seed.
 * @param {{seen?: string[], fixed?: string[]}} coverage - Prior student fault history.
 * @returns {Array<{id: string, triggerOffsetSec: number, overlapped: boolean}>} Schedule.
 */
function generateExamFaultSchedule(examType, seed, coverage) {
  const rng = mulberry32(seed);
  const preset = LECTURER_CONFIG.exams[examType] || LECTURER_CONFIG.exams.certification;
  const count = preset.faultCount;
  const durationSec = preset.durationSec;
  const fixedSet = new Set(coverage.fixed || []);
  const seenSet = new Set(coverage.seen || []);
  const unseen = ALL_FAULT_IDS.filter((id) => !seenSet.has(id));
  const seenNotFixed = ALL_FAULT_IDS.filter((id) => seenSet.has(id) && !fixedSet.has(id));
  const alreadyFixed = ALL_FAULT_IDS.filter((id) => fixedSet.has(id));

  const shuffle = (arr) => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const pool = [...shuffle(unseen), ...shuffle(seenNotFixed), ...shuffle(alreadyFixed)];
  const chosen = pool.slice(0, count);
  const spacing = Math.floor((durationSec - 90) / Math.max(1, count));
  return chosen.map((id, idx) => {
    const overlapped = examType === 'certification' && idx > 2 && idx % 3 === 0;
    const baseTime = 24 + idx * spacing;
    const triggerOffsetSec = overlapped ? Math.max(30, baseTime - Math.floor(spacing * 0.5)) : baseTime;
    return { id, triggerOffsetSec, overlapped };
  });
}

/**
 * Scores a completed Live Simulation Exam out of 100 across spec compliance,
 * detection speed, remediation speed/count, diagnosis accuracy, efficiency, and safety.
 *
 * @param {object} input - Exam telemetry accumulators.
 * @returns {{totalScore: number, grade: string, passed: boolean, breakdown: object}} Score report.
 */
function computeExamScore(input) {
  const specRatio = input.totalShiftSec > 0 ? Math.min(1, input.onSpecSec / input.totalShiftSec) : 1;
  const specPts = Math.round(specRatio * 25);
  const detectPts = input.faultsTotal === 0 ? 0 : Math.max(0, Math.round(15 * Math.max(0, 1 - Math.max(0, input.avgDetectSec - 8) / 70)));
  const fixRatio = input.faultsTotal > 0 ? input.faultsFixed / input.faultsTotal : 0;
  const speedBonus = Math.max(0, 1 - Math.max(0, input.avgFixSec - 20) / 140);
  const fixPts = Math.round(fixRatio * (12 + 8 * speedBonus));
  const diagRatio = input.diagnosisTotal > 0 ? input.diagnosisCorrect / input.diagnosisTotal : 0;
  const diagPts = Math.round(diagRatio * 20);
  const lossPenalty = Math.max(0, (input.avgTegLoss - 0.25) * 4);
  const efficiencyPts = Math.max(0, Math.round(10 - lossPenalty - input.harmfulActionsCount * 2 - input.hintsUsed * 2));
  const safetyPts = Math.max(0, 10 - input.safetyViolations * 3);
  const totalScore = Math.min(100, Math.max(0, specPts + detectPts + fixPts + diagPts + efficiencyPts + safetyPts));
  const passed = totalScore >= LECTURER_CONFIG.exams.passScore && input.safetyViolations <= LECTURER_CONFIG.exams.maxSafetyViolationsToPass;
  const grade = totalScore >= 92 ? 'Distinction (A+)' : totalScore >= 82 ? 'Merit (A)' : totalScore >= 70 ? 'Pass (B)' : 'Review Required (Fail)';
  return { totalScore, grade, passed, breakdown: { specPts, detectPts, fixPts, diagPts, efficiencyPts, safetyPts } };
}

export {
  computeEquilibriumDewPointC,
  getActiveFaultList,
  computeTegProcess,
  stepVesselLevels,
  mulberry32,
  generateExamFaultSchedule,
  computeExamScore,
};
