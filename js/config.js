/**
 * @file config.js
 * @description Lecturer-editable simulator configuration, visual palette, equipment
 * metadata, 3D stream routing paths, career ranks/missions, and field actions.
 *
 * Editing values inside LECTURER_CONFIG lets instructors tailor class exercises
 * (operating limits, initial defaults, exam timing, or CDN URLs) without touching
 * physics, scene, or UI code.
 */

/**
 * Editable configuration block for instructors and course maintainers.
 * All defaults match the baseline TEG-100 skid calibration.
 */
export const LECTURER_CONFIG = {
  /** Three.js ESM module URLs (runtime-cached by the service worker for offline use). */
  threeCdn: {
    core: 'https://cdn.jsdelivr.net/npm/three@0.170.0/+esm',
    orbitControls: 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js/+esm',
    roomEnvironment: 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js/+esm',
  },

  /** Process specification limits and alarm thresholds. */
  limits: {
    /** Sales gas water-content specification ceiling (lb H2O / MMscf). */
    salesGasSpecLbMMscf: 7.0,
    /** TEG thermal decomposition threshold (°C). */
    reboilerMaxTempC: 204,
    /** Reboiler cold temperature warning threshold (°C). */
    reboilerLowTempWarnC: 188,
    /** Absorber high-pressure alarm threshold (bar). */
    absorberHighPressureBar: 80,
    /** Absorber ESD trip pressure threshold (bar). */
    absorberTripPressureBar: 98,
    /** Reboiler low liquid-level ESD trip threshold (%). */
    reboilerTripLevelPct: 18,
    /** Glycol loss high alarm threshold (gal TEG / MMscf). */
    glycolLossAlarmGalMMscf: 0.35,
    /** Filter differential-pressure high alarm threshold (bar). */
    filterDpAlarmBar: 1.0,
    /** Flash tank high-pressure alarm threshold (bar). */
    flashHighPressureBar: 7.0,
    /** BTEX emission limit alarm threshold (lb/day). */
    btexAlarmLbDay: 25,
  },

  /** Initial vessel liquid levels on fresh startup (%). */
  initialLevels: {
    flashTankLevelPct: 52,
    reboilerLevelPct: 62,
    surgeLevelPct: 58,
  },

  /** Starting simulation view settings. */
  defaults: {
    shiftHour: 8.0,
    speedMult: 1,
    xrayOpacity: 0.28,
    cutawayReboiler: true,
    hudIdleHideMs: 5000,
    qualityTier: 'balanced',
  },

  /** Live Exam durations (seconds), fault counts, and passing score thresholds. */
  exams: {
    quick: { faultCount: 3, durationSec: 600 },
    rank: { faultCount: 5, durationSec: 1200 },
    certification: { faultCount: 10, durationSec: 2700 },
    passScore: 70,
    maxSafetyViolationsToPass: 1,
  },

  /** localStorage key for student career progression and exam coverage. */
  saveKey: 'teg_rig_operator_save_v3',

  /** GitHub Issues URL linked by the Send Feedback button. */
  feedbackUrl: 'https://github.com/Opayeema/TEGDEHYDRATE/issues',
};

// =========================================================================
// COLOR PALETTE, EQUIPMENT SPECS & 3D STREAM PATHS (NO INDIGO/VIOLET/PURPLE)
// =========================================================================
const PALETTE = {
  base: 0x14181b,
  steel: 0x8e9aa0,
  steelDark: 0x454f55,
  wetGas: 0xd9a441,
  dryGas: 0x5fd0c4,
  richTeg: 0xb8642e,
  leanTeg: 0xe8c766,
  vapor: 0xe8e4d8,
  flue: 0x7a7f82,
  flame: 0xf26b21,
  healthy: 0x7bc96f,
  alarm: 0xe5533d,
};

const EQUIPMENT_SPECS = {
  'V-101': { name: 'TEG Absorber / Contactor', role: 'Counter-current wet gas contactor (trays/packing + mist extractor + scrubber boot).', anchor: [-6.8, 4.9, 0], cam: [-6.8, 3.8, 0], dist: 9.5 },
  'E-101': { name: 'Gas-Glycol Cooler', role: 'Shell-and-tube cooler trimming lean TEG with cold dry sales gas.', anchor: [-4.2, 2.3, -2.2], cam: [-4.2, 1.5, -2.2], dist: 6.2 },
  'V-102': { name: 'Glycol Flash Tank', role: '3-phase degasser flashing methane/BTEX out of rich TEG (~4 bar).', anchor: [-2.0, 2.4, 1.6], cam: [-2.0, 1.4, 1.6], dist: 5.8 },
  'F-101': { name: 'Solids & Carbon Filter', role: '5-micron solids cartridge & activated carbon bed protecting E-102/H-101.', anchor: [0.6, 2.2, 1.8], cam: [0.6, 1.3, 1.8], dist: 5.4 },
  'E-102': { name: 'Lean-Rich Exchanger', role: 'Plate/shell heat recovery exchanger preheating rich TEG.', anchor: [2.8, 2.1, 0.8], cam: [2.8, 1.2, 0.8], dist: 5.4 },
  'V-103': { name: 'Still Column & Reflux', role: 'Packed fractionation tower venting water vapor while condensing TEG.', anchor: [5.6, 4.6, 0.2], cam: [5.6, 3.2, 0.2], dist: 6.8 },
  'H-101': { name: 'Direct-Fired Reboiler', role: 'U-tube burner boiling water out of TEG at 196–202 °C (max 204 °C).', anchor: [6.2, 2.5, 0.2], cam: [6.0, 1.6, 0.2], dist: 7.2 },
  'V-104': { name: 'Glycol Surge Accumulator', role: 'Insulated buffer vessel under H-101 feeding pump suction.', anchor: [6.2, 1.3, 1.7], cam: [5.8, 1.2, 0.9], dist: 6.4 },
  'P-101': { name: 'Glycol Circulation Pump', role: 'High-head pump boosting lean TEG back to 55-bar absorber pressure.', anchor: [1.6, 1.8, -2.2], cam: [1.6, 1.1, -2.2], dist: 5.4 },
  'FL-101': { name: 'Flash Gas Flare Stack', role: 'Incinerates flash/relief hydrocarbons cleanly away from skid.', anchor: [-6.5, 5.2, -4.4], cam: [-6.5, 3.6, -4.4], dist: 9.0 },
  'LCV-101': { name: 'Absorber Level Valve', role: 'Throttles rich TEG out of V-101 base while keeping liquid seal.', anchor: [-4.4, 1.4, 1.6], cam: [-4.4, 1.0, 1.6], dist: 5.0 },
  'LCV-102': { name: 'Flash Level Valve', role: 'Holds V-102 flash tank level steady feeding F-101 filter.', anchor: [-0.7, 1.5, 1.8], cam: [-0.7, 1.1, 1.8], dist: 5.0 },
  'PCV-102': { name: 'Flash Backpressure Valve', role: 'Controls V-102 degassing pressure toward FL-101 flare.', anchor: [-3.8, 2.5, -1.8], cam: [-3.8, 1.8, -1.8], dist: 5.4 },
};

const STREAM_PATHS = [
  { id: 'wet_gas', label: 'Wet Gas Feed', color: PALETTE.wetGas, radius: 0.135, flowKey: 'gas', pts: [[-10.2, 1.0, 0.0], [-7.6, 1.0, 0.0], [-7.2, 1.0, 0.0]] },
  { id: 'dry_top', label: 'Dry Overhead Gas', color: PALETTE.dryGas, radius: 0.13, flowKey: 'gas', pts: [[-6.8, 6.25, 0.0], [-6.8, 6.55, 0.0], [-4.2, 6.55, -2.2], [-4.2, 1.75, -2.2]] },
  { id: 'sales_out', label: 'Dry Sales Gas', color: PALETTE.dryGas, radius: 0.135, flowKey: 'gas', pts: [[-4.2, 0.9, -2.2], [-4.2, 0.75, -3.6], [-8.8, 0.75, -3.6]] },
  { id: 'rich_v101', label: 'Rich TEG (V-101 -> V-102)', color: PALETTE.richTeg, radius: 0.092, flowKey: 'glycol', pts: [[-6.8, 0.45, 0.55], [-6.8, 0.45, 1.6], [-4.4, 0.45, 1.6], [-2.9, 0.45, 1.6], [-2.5, 1.1, 1.6]] },
  { id: 'flash_vent', label: 'Flash Vent to Flare', color: PALETTE.wetGas, radius: 0.082, flowKey: 'vent', pts: [[-2.0, 1.95, 1.6], [-2.0, 2.35, 1.6], [-2.0, 2.35, -1.8], [-5.9, 2.35, -4.4], [-6.45, 0.95, -4.4]] },
  { id: 'rich_f101', label: 'Rich TEG (V-102 -> F-101)', color: PALETTE.richTeg, radius: 0.092, flowKey: 'glycol', pts: [[-1.5, 0.7, 1.6], [-0.7, 0.7, 1.8], [0.25, 0.7, 1.8]] },
  { id: 'rich_e102', label: 'Rich TEG (F-101 -> E-102)', color: PALETTE.richTeg, radius: 0.092, flowKey: 'glycol', pts: [[0.95, 0.7, 1.8], [1.75, 0.7, 1.8], [1.75, 0.85, 0.8], [2.25, 0.85, 0.8]] },
  { id: 'rich_v103', label: 'Rich TEG (E-102 -> Still)', color: PALETTE.richTeg, radius: 0.092, flowKey: 'glycol', pts: [[3.35, 1.15, 0.8], [4.35, 1.15, 0.8], [4.35, 3.65, 0.2], [5.32, 3.65, 0.2]] },
  { id: 'lean_e102', label: 'Lean TEG (V-104 -> E-102)', color: PALETTE.leanTeg, radius: 0.092, flowKey: 'glycol', pts: [[5.2, 0.65, 1.55], [4.1, 0.65, 1.55], [3.35, 0.75, 0.55]] },
  { id: 'lean_p101', label: 'Lean TEG (E-102 -> P-101)', color: PALETTE.leanTeg, radius: 0.092, flowKey: 'glycol', pts: [[2.25, 0.75, 0.55], [1.6, 0.75, 0.55], [1.6, 0.62, -1.75]] },
  { id: 'lean_e101', label: 'Lean TEG (P-101 -> E-101)', color: PALETTE.leanTeg, radius: 0.092, flowKey: 'glycol', pts: [[1.6, 0.95, -2.55], [0.2, 0.95, -2.55], [-3.7, 0.95, -2.2]] },
  { id: 'lean_v101', label: 'Cooled Lean TEG -> V-101 Top', color: PALETTE.leanTeg, radius: 0.092, flowKey: 'glycol', pts: [[-4.7, 1.35, -2.2], [-5.8, 1.35, -2.2], [-5.8, 5.45, 0.0], [-6.28, 5.45, 0.0]] },
];

// =========================================================================
// DEFAULT OPERATING PARAMETERS (BASELINE NOMINAL CASE)
// =========================================================================
const DEFAULT_PARAMS = {
  gasFlowMMscfd: 45,
  circRateGalPerLb: 3.0,
  reboilerTempC: 198,
  absorberPressureBar: 55,
  inletTempC: 32,
  inletWaterLbMMscf: 45,
  glycolInTempC: 37,
  numTrays: 6,
  internalsType: 'trays',
  leanPurityOverride: null,
  strippingGasBoost: 0,
  makeupBoost: 0,
  coolerOn: true,
  exchangerEffPct: 85,
  pumpTripped: false,
  lcv101ManualPct: null,
  lcv102ManualPct: null,
  pcv102ManualPct: null,
  faults: [],
};

// =========================================================================
// CAREER RANKS (1..6), 27 SHORT MISSIONS & FIELD ACTIONS
// =========================================================================
const CAREER_RANKS = [
  { rank: 1, title: 'Trainee', controlTier: 'basic', hintsMode: 'always', allowsLearnDrawer: true, maxOverlappingFaults: 1, failedGaugesCount: 0, desc: '4 core controls, always-on hints, spotlight tour.' },
  { rank: 2, title: 'Junior Operator', controlTier: 'main', hintsMode: 'free', allowsLearnDrawer: true, maxOverlappingFaults: 1, failedGaugesCount: 0, desc: 'Main loop + X-ray trays, single faults, free hints.' },
  { rank: 3, title: 'Operator', controlTier: 'full', hintsMode: 'paid', allowsLearnDrawer: true, maxOverlappingFaults: 1, failedGaugesCount: 0, desc: 'All controls, paid hints, field sampling & valves.' },
  { rank: 4, title: 'Senior Operator', controlTier: 'full', hintsMode: 'paid', allowsLearnDrawer: true, maxOverlappingFaults: 2, failedGaugesCount: 1, desc: 'Double overlapping faults, time pressure, 1 failed gauge.' },
  { rank: 5, title: 'Process Engineer', controlTier: 'full', hintsMode: 'paid', allowsLearnDrawer: true, maxOverlappingFaults: 2, failedGaugesCount: 1, desc: 'Fuel & TEG optimization under feed/weather swings.' },
  { rank: 6, title: 'TEG Expert', controlTier: 'full', hintsMode: 'none', allowsLearnDrawer: false, maxOverlappingFaults: 2, failedGaugesCount: 2, desc: 'No LEARN drawer, no hints, multi-fault emergencies.' },
];

const mDef = (id, rank, title, brief, durationSec, setup, faults, goalCheck, hint, goalLabel, fixSummary) => ({
  id, rank, title, brief, durationSec, setup, faults, goalCheck, hint, goalLabel, fixSummary,
});

const CAREER_MISSIONS = [
  // Rank 1 (4)
  mDef('r1_m1', 1, 'Dry the Morning Feed', 'Sales gas just slipped wet at 11 lb/MMscf. Raise circulation and boiler heat to hit <= 7.0 lb/MMscf.', 210, { circRateGalPerLb: 1.4, reboilerTempC: 182 }, [], (p, m) => m.specPass && m.dryWaterLbMMscf <= 6.2, 'Increase Glycol Circulation toward 3.0 gal/lb and Reboiler Temp to 198 °C.', 'dry gas ≤ 6.2 lb/MMscf', 'Higher glycol circulation boosted water pickup across the trays.\nReboiler heat near 198 °C boiled absorbed water out of the TEG.'),
  mDef('r1_m2', 1, 'Hold 204 °C Thermal Ceiling', 'Night operator pushed H-101 to 214 °C. Cool the bath safely before TEG decomposes.', 210, { reboilerTempC: 214 }, ['reg_overheat'], (p, m) => m.specPass && !m.decompositionActive && p.reboilerTempC <= 202, 'Drop Reboiler Temperature below 202 °C so TI-104 stays clear of the 204 °C cracking limit.', 'TI-104 ≤ 202 °C & dry gas ≤ 7 lb', 'Lowering H-101 below 204 °C stopped thermal TEG cracking.\nGas stayed dry on spec without degrading the glycol inventory.'),
  mDef('r1_m3', 1, 'High Well Flow Surge', 'Extra well tied in at 68 MMscfd. Add trays and boost TEG circulation to stay on spec.', 240, { gasFlowMMscfd: 68, numTrays: 4, circRateGalPerLb: 2.2 }, [], (p, m) => m.specPass && p.numTrays >= 6, 'Open V-101 trays to 8–10 and increase circulation to >= 3.2 gal/lb.', '≥ 6 trays & dry gas ≤ 7 lb', 'More contact trays increased gas–glycol equilibrium stages.\nHigher circulation handled the surge in total water mass load.'),
  mDef('r1_m4', 1, 'Rank 1 Checkride: Cold Wet Morning', 'Fix cold low-heat startup and dry out a wet morning slug below 5.5 lb/MMscf.', 240, { reboilerTempC: 179, circRateGalPerLb: 1.8, inletWaterLbMMscf: 58 }, ['ctl_wrong_sp'], (p, m, act) => m.specPass && m.dryWaterLbMMscf <= 5.5 && act.length === 0, 'Restore Reboiler Temp >= 198 °C and Glycol Circulation >= 3.0 gal/lb.', 'clear setpoint & dry gas ≤ 5.5 lb', 'Restoring nominal boiler heat regenerated lean TEG purity.\nBalanced circulation dried the wet morning slug well below 5.5 lb.'),
  // Rank 2 (5)
  mDef('r2_m1', 2, 'Plugged Filter Starvation', 'V-104 level is dropping fast and PDI-101 is flashing high ΔP. Tap F-101 in 3D and fix it.', 240, {}, ['flt_plugging'], (p, m, act) => act.length === 0 && m.specPass, 'Tap F-101 on the 3D skid and run Replace Filter Cartridge.', 'clear F-101 & dry gas ≤ 7 lb', 'Replacing the plugged F-101 cartridge dropped ΔP back to normal.\nSteady rich TEG flow refilled the reboiler loop and restored spec.'),
  mDef('r2_m2', 2, 'Contactor Foaming Out', 'Hydrocarbon slug caused white froth across V-101 X-ray trays. Stabilize the tower.', 240, {}, ['abs_foaming'], (p, m, act) => act.length === 0 && m.specPass, 'Turn on V-101 X-ray in Controls, then tap V-101 and inject Antifoam.', 'clear foam & dry gas ≤ 7 lb', 'Dosing antifoam collapsed the foam blanket across V-101 trays.\nClean vapor–liquid contact returned and cut glycol carryover.'),
  mDef('r2_m3', 2, 'Cooler E-101 Tripped Off', 'Sales gas dew point is drifting warm even though H-101 is at 198 °C. Restore E-101 cooling.', 240, { coolerOn: false }, ['pmp_cooler_fail'], (p, m, act) => act.length === 0 && m.specPass, 'Tap E-101 in 3D to toggle the Gas-Glycol Cooler back ON.', 'restore E-101 & dry gas ≤ 7 lb', 'Restarting E-101 trimmed lean TEG temperature entering V-101.\nCooler glycol sharply lowers equilibrium water content in sales gas.'),
  mDef('r2_m4', 2, 'Pump Gas-Lock After Workover', 'P-101 motor turns but flow is zero. Vent trapped vapor from the pump volute.', 240, {}, ['pmp_gas_lock'], (p, m, act) => act.length === 0 && m.specPass, 'Tap P-101 and choose Bleed / Vent Gas-Lock.', 'vent P-101 & dry gas ≤ 7 lb', 'Bleeding trapped vapor restored liquid prime in the P-101 volute.\nGlycol circulation resumed to dry gas rising up V-101.'),
  mDef('r2_m5', 2, 'Rank 2 Checkride: Scrubber & Mist', 'Bottom scrubber failed and mist pad fouled. Clear both in the field.', 270, {}, ['abs_scrubber_fail'], (p, m, act) => act.length === 0 && m.specPass, 'Tap V-101 and Drain Scrubber Boot immediately.', 'drain boot & dry gas ≤ 7 lb', 'Draining the V-101 scrubber boot stopped liquid carryover.\nLean glycol purity stabilized and sales gas returned on spec.'),
  // Rank 3 (5)
  mDef('r3_m1', 3, 'Dead-Leg Sample Trap', 'Control room thinks purity is 99.5%, yet gas is wet. Purge a real TEG sample at V-104.', 240, {}, ['ops_bad_sample'], (p, m, act) => act.length === 0 && m.specPass, 'Tap V-104 to pull a purged Sample TEG, then restore H-101 >= 198 °C.', 'sample V-104 & dry gas ≤ 7 lb', 'A purged sample exposed the true weak TEG behind the dead leg.\nCorrecting regeneration heat restored real lean glycol purity.'),
  mDef('r3_m2', 3, 'Bypass Left Open', 'Filter PDI-101 reads suspiciously flat near 0.02 bar while E-102 efficiency drops.', 240, {}, ['flt_bypass_open'], (p, m, act) => act.length === 0 && m.specPass, 'Tap F-101 and Close Filter Bypass.', 'close bypass & dry gas ≤ 7 lb', 'Closing the F-101 bypass routed dirty rich TEG back through media.\nFouling risk on E-102 and H-101 dropped immediately.'),
  mDef('r3_m3', 3, 'Strainer vs Low Level', 'Pump is cavitating, yet V-104 sight glass is full! Diagnose and clear suction.', 240, {}, ['pmp_strainer_plug'], (p, m, act) => act.length === 0 && m.specPass, 'Tap P-101 and Clean Suction Strainer.', 'clear strainer & dry gas ≤ 7 lb', 'Clearing the suction strainer stopped P-101 cavitation noise.\nFull suction head stabilized circulation rate across the loop.'),
  mDef('r3_m4', 3, 'Flash Backpressure Upsets', 'PCV-102 failed closed, driving V-102 pressure past 8 bar.', 270, {}, ['flt_pcv_fail'], (p, m, act) => act.length === 0 && m.specPass, 'Tap PCV-102 or V-102 and Stroke / Reset Valve.', 'reset PCV-102 & dry gas ≤ 7 lb', 'Stroking PCV-102 reopened the flare vent path from V-102.\nFlash pressure returned near 4 bar for clean gas degassing.'),
  mDef('r3_m5', 3, 'Rank 3 Checkride: Carbon Saturation', 'Normal filter ΔP yet TEG turned dark and BTEX climbed. Swap carbon media.', 270, {}, ['flt_carbon_sat'], (p, m, act) => act.length === 0 && m.specPass, 'Tap F-101 and Replace Filter / Carbon Bed.', 'swap carbon & dry gas ≤ 7 lb', 'Fresh activated carbon stripped dissolved hydrocarbons from TEG.\nDark foaming risk fell and dry gas held steady below 7 lb.'),
  // Rank 4 (4)
  mDef('r4_m1', 4, 'Frozen Gauge + Burner Drift', 'One gauge is frozen steady while H-101 quietly overheats! Verify locally and protect TEG.', 270, {}, ['ctl_frozen_gauge', 'gly_low_ph'], (p, m, act) => act.length === 0 && m.specPass, 'Check TI-104 locally on H-101 and neutralize acidic TEG on V-104.', 'clear faults & dry gas ≤ 7 lb', 'Local verification caught the frozen gauge before severe cracking.\nBuffering pH at V-104 protected steel walls from organic acid.'),
  mDef('r4_m2', 4, 'Blow-By Double Trouble', 'LCV-101 stuck open blowing 55-bar gas into V-102 alongside a salt-scaled fire tube.', 300, {}, ['abs_lcv_open', 'gly_salt'], (p, m, act) => act.length === 0 && m.specPass, 'Stroke LCV-101 first to seal the tower, then descale H-101.', 'seal LCV-101 & descale H-101', 'Stroking LCV-101 stopped high-pressure gas blow-by to V-102.\nDescaling the H-101 fire tube restored heat transfer safely.'),
  mDef('r4_m3', 4, 'Night Shift False Alarm + Cavitation', 'Ignore nothing blindly: verify PDI-101 locally and clear P-101 cavitation.', 300, {}, ['ctl_false_alarm', 'pmp_cavitation'], (p, m, act) => act.length === 0 && m.specPass, 'Verify PDI-101 on F-101 to clear nuisance alarm, and clean P-101 strainer.', 'clear alarm & cavitation', 'Checking PDI-101 cleared the nuisance transmitter alarm.\nFixing P-101 cavitation brought glycol flow back to target.'),
  mDef('r4_m4', 4, 'Rank 4 Checkride: Sour Gas & Seal Leak', 'H2S alarm triggered on V-102 while P-101 seal leaks TEG onto skid.', 300, {}, ['gas_sour_h2s', 'pmp_seal_leak'], (p, m, act) => act.length === 0 && m.specPass, 'Apply PPE safety check at V-102 and contain the seal spill at P-101.', 'PPE check & contain spill', 'H2S PPE procedures isolated the sour exposure at V-102.\nContaining the P-101 seal leak kept the skid safe and on spec.'),
  // Rank 5 (5)
  mDef('r5_m1', 5, 'BTEX Compliance Diet', 'Hold <= 5.5 lb/MMscf dry gas while keeping BTEX < 22 lb/d and fuel <= 42 Mscfd.', 270, { circRateGalPerLb: 5.5, reboilerTempC: 202 }, ['saf_btex'], (p, m, act) => act.length === 0 && m.specPass && m.btexLbDay <= 22 && m.fuelGasMscfd <= 45, 'Trim excess circulation <= 3.1 gal/lb and use modest stripping gas if needed.', 'BTEX ≤ 22 lb/d & dry gas ≤ 7 lb', 'Trimming over-circulation cut aromatic pickup and BTEX vent load.\nFuel gas use dropped while sales gas stayed comfortably dry.'),
  mDef('r5_m2', 5, 'Winter Cold Snap', 'Feed temperature plunged to 12 °C. Prevent cold viscosity and HC condensation without overheating.', 270, { inletTempC: 18, glycolInTempC: 19 }, ['gly_cold_visc', 'abs_hc_condensation'], (p, m, act) => act.length === 0 && m.specPass, 'Keep Lean TEG-in >= 35 °C (above wet gas + 5 °C) and Exchanger Eff >= 75%.', 'warm lean TEG & dry gas ≤ 7 lb', 'Keeping lean TEG warmer than feed gas stopped HC condensation.\nLower viscosity restored smooth tray hydraulics in winter cold.'),
  mDef('r5_m3', 5, 'Hot Summer Aftercooler Fail', 'Hot 52 °C wet gas arrived with exchanger fouled. Recover heat and hit <= 6.5 lb/MMscf.', 300, { gasFlowMMscfd: 52 }, ['gas_hot_inlet', 'pmp_exch_fouling'], (p, m, act) => act.length === 0 && m.specPass && m.dryWaterLbMMscf <= 6.5, 'Flush E-102 exchanger, keep E-101 ON, raise circulation >= 3.8 & add stripping gas.', 'flush E-102 & dry gas ≤ 6.5 lb', 'Flushing E-102 recovered heat exchange and protected H-101 duty.\nHigher circulation plus stripping gas handled the hot water load.'),
  mDef('r5_m4', 5, 'Still Reflux & Loss Control', 'Hold TEG loss below 0.25 gal/MMscf while handling excess stripping gas & flame efficiency.', 270, { strippingGasBoost: 0.9 }, ['reg_excess_strip', 'reg_poor_comb'], (p, m, act) => act.length === 0 && m.specPass && m.glycolLossGalMMscf <= 0.28, 'Tune H-101 combustion and trim stripping gas <= 0.45.', 'loss ≤ 0.28 gal/MMscf & spec', 'Tuning burner air/fuel restored clean heat inside the fire tube.\nTrimming excess stripping gas curbed glycol vapor carryover loss.'),
  mDef('r5_m5', 5, 'Rank 5 Checkride: Turnaround Efficiency', 'Recover from low-pressure feed drop with plugged still reflux and zero wasted glycol.', 300, { gasFlowMMscfd: 55 }, ['gas_press_drop', 'reg_reflux_fail'], (p, m, act) => act.length === 0 && m.specPass && m.glycolLossGalMMscf <= 0.35, 'Trim gas <= 40 MMscfd, raise circ >= 3.4, and inspect V-103 reflux.', 'loss ≤ 0.35 & dry gas ≤ 7 lb', 'Matching gas rate and circulation compensated for lower pressure.\nRestoring V-103 reflux kept overhead TEG losses within limits.'),
  // Rank 6 (4)
  mDef('r6_m1', 6, 'Reboiler Box Fire Emergency', 'Fire detected at H-101 while wrong startup killed P-101! Execute safe isolation and recovery.', 300, {}, ['saf_reboiler_fire', 'ops_bad_startup'], (p, m, act) => act.length === 0 && m.specPass && !m.plantTripped, 'Emergency lockout H-101, reset P-101 pump, and recover dry spec.', 'isolate fire & recover spec', 'Locking out H-101 isolated the fire source without an ESD trip.\nRestarting P-101 rebuilt glycol circulation back to dry spec.'),
  mDef('r6_m2', 6, 'LEL Flange Leak & Overpressure', 'Flammable gas leak detected alongside high contactor pressure heading toward PSV lift.', 300, { absorberPressureBar: 62 }, ['saf_gas_leak', 'abs_press_high'], (p, m, act) => act.length === 0 && m.specPass && !m.plantTripped, 'Leak-sniff FL-101 area to isolate leak and reduce tower pressure <= 75 bar.', 'clear leak & hold pressure', 'Detecting and isolating the flare-header leak removed LEL hazard.\nRelieving absorber pressure kept V-101 clear of PSV lift.'),
  mDef('r6_m3', 6, 'Chemical Dump Cascade', 'Wrong surfactant dosed into V-104 causing violent foaming and LCV-102 binding.', 300, {}, ['ops_wrong_chem', 'ctl_stuck_valve'], (p, m, act) => act.length === 0 && m.specPass, 'Add antifoam at V-101/V-104 and stroke LCV-102 valve.', 'stop foam & free LCV-102', 'Antifoam halted surfactant carryover from the surge vessel.\nStroking LCV-102 freed flash tank drain control cleanly.'),
  mDef('r6_m4', 6, 'Final Master Certification', 'Survive burner flame-out + plugged filter + failed gauges with NO hints and NO Learn drawer.', 330, {}, ['reg_flameout', 'flt_plugging'], (p, m, act) => act.length === 0 && m.specPass && !m.plantTripped, '', 'clear faults & dry gas ≤ 7 lb', 'Relighting H-101 and replacing F-101 broke the upset cascade.\nIndependent troubleshooting kept sales gas safe and on spec.'),
];

const FIELD_ACTIONS = {
  'V-101': [
    { id: 'drain_boot', label: 'Drain Boot', icon: '#ic-valve', costMin: 2 },
    { id: 'clean_mist', label: 'Clean Mist Pad', icon: '#ic-wrench', costMin: 4 },
    { id: 'add_antifoam', label: 'Dose Antifoam', icon: '#ic-flask', costMin: 2 },
    { id: 'inspect_unit', label: 'Inspect Trays', icon: '#ic-gauges', costMin: 3 },
  ],
  'E-101': [
    { id: 'toggle_cooler', label: 'Toggle Cooler', icon: '#ic-thermo', costMin: 1 },
    { id: 'flush_exchanger', label: 'Flush Tubes', icon: '#ic-wrench', costMin: 4 },
    { id: 'verify_gauge', label: 'Check TI-102', icon: '#ic-gauges', costMin: 1 },
  ],
  'V-102': [
    { id: 'read_sightglass', label: 'Sight Glass', icon: '#ic-gauges', costMin: 1 },
    { id: 'drain_boot', label: 'Skim / Drain', icon: '#ic-valve', costMin: 2 },
    { id: 'verify_gauge', label: 'Verify LC/PC', icon: '#ic-wrench', costMin: 2 },
    { id: 'apply_ppe_lockout', label: 'H2S PPE Check', icon: '#ic-flame', costMin: 2 },
  ],
  'F-101': [
    { id: 'replace_filter', label: 'Replace Filter', icon: '#ic-wrench', costMin: 5 },
    { id: 'close_bypass', label: 'Close Bypass', icon: '#ic-valve', costMin: 1 },
    { id: 'verify_gauge', label: 'Check PDI-101', icon: '#ic-gauges', costMin: 1 },
    { id: 'stroke_valve', label: 'Open Iso Valve', icon: '#ic-controls', costMin: 2 },
  ],
  'E-102': [
    { id: 'flush_exchanger', label: 'Flush / Clean', icon: '#ic-wrench', costMin: 4 },
    { id: 'verify_gauge', label: 'Check ΔT', icon: '#ic-thermo', costMin: 1 },
  ],
  'V-103': [
    { id: 'add_stripping', label: 'Strip Gas +', icon: '#ic-flame', costMin: 1 },
    { id: 'inspect_unit', label: 'Inspect Packing', icon: '#ic-gauges', costMin: 3 },
    { id: 'verify_gauge', label: 'Check TI-103', icon: '#ic-thermo', costMin: 1 },
  ],
  'H-101': [
    { id: 'restart_burner', label: 'Light Burner', icon: '#ic-flame', costMin: 2 },
    { id: 'tune_combustion', label: 'Tune Air/Fuel', icon: '#ic-wrench', costMin: 3 },
    { id: 'descale_tube', label: 'Descale Tube', icon: '#ic-controls', costMin: 5 },
    { id: 'apply_ppe_lockout', label: 'ESD / PPE Lock', icon: '#ic-valve', costMin: 2 },
  ],
  'V-104': [
    { id: 'sample_teg', label: 'Sample TEG', icon: '#ic-flask', costMin: 2 },
    { id: 'add_makeup', label: 'Add Makeup', icon: '#ic-pump', costMin: 2 },
    { id: 'neutralize_ph', label: 'Buffer pH', icon: '#ic-wrench', costMin: 2 },
    { id: 'clean_sightglass', label: 'Blow Glass', icon: '#ic-gauges', costMin: 1 },
  ],
  'P-101': [
    { id: 'reset_pump', label: 'Reset / Start', icon: '#ic-pump', costMin: 1 },
    { id: 'vent_gaslock', label: 'Vent Gas-Lock', icon: '#ic-valve', costMin: 2 },
    { id: 'clean_strainer', label: 'Clean Strainer', icon: '#ic-wrench', costMin: 3 },
    { id: 'contain_spill', label: 'Contain Spill', icon: '#ic-flask', costMin: 3 },
  ],
  'FL-101': [
    { id: 'leak_sniffer', label: 'Leak Sniffer', icon: '#ic-gauges', costMin: 2 },
    { id: 'verify_psv', label: 'Check PSV', icon: '#ic-valve', costMin: 2 },
    { id: 'stroke_valve', label: 'Check Header', icon: '#ic-wrench', costMin: 2 },
  ],
  'LCV-101': [
    { id: 'stroke_valve', label: 'Stroke LCV-101', icon: '#ic-valve', costMin: 2 },
    { id: 'verify_gauge', label: 'Check Travel', icon: '#ic-gauges', costMin: 1 },
  ],
  'LCV-102': [
    { id: 'stroke_valve', label: 'Stroke LCV-102', icon: '#ic-valve', costMin: 2 },
    { id: 'read_sightglass', label: 'Check V-102', icon: '#ic-gauges', costMin: 1 },
  ],
  'PCV-102': [
    { id: 'stroke_valve', label: 'Stroke PCV-102', icon: '#ic-valve', costMin: 2 },
    { id: 'verify_gauge', label: 'Check PC-102', icon: '#ic-gauges', costMin: 1 },
  ],
};

// =========================================================================
// LOCALSTORAGE PROGRESS PERSISTENCE
// =========================================================================
export const SAVE_KEY = LECTURER_CONFIG.saveKey;
function loadProgress() {
  const def = {
    rank: 1,
    missionStars: {},
    seenFaults: [],
    fixedFaults: [],
    examHistory: [],
    tutorialSeen: false,
  };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    return {
      rank: Math.min(6, Math.max(1, Number(parsed.rank) || 1)),
      missionStars: parsed.missionStars || {},
      seenFaults: Array.isArray(parsed.seenFaults) ? parsed.seenFaults : [],
      fixedFaults: Array.isArray(parsed.fixedFaults) ? parsed.fixedFaults : [],
      examHistory: Array.isArray(parsed.examHistory) ? parsed.examHistory : [],
      tutorialSeen: Boolean(parsed.tutorialSeen),
    };
  } catch {
    return def;
  }
}
function saveProgress(prog) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(prog)); } catch {}
}

export {
  PALETTE,
  EQUIPMENT_SPECS,
  STREAM_PATHS,
  DEFAULT_PARAMS,
  CAREER_RANKS,
  CAREER_MISSIONS,
  FIELD_ACTIONS,
  loadProgress,
  saveProgress,
};
