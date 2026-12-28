# TEG Dehydration Physics Reference

This document records every equation, constant, clamp, alarm threshold, and simplification implemented in [`js/physics.js`](../js/physics.js) (with lecturer-configurable limits in [`js/config.js`](../js/config.js)). It is intended for engineering students, lecturers, and contributors auditing or calibrating the simulation.

> **Important scope note:** This model is a real-time educational **surrogate model** designed for interactive browser training (30–60 fps). It captures qualitative and directional gas-processing behavior (Kremser stage absorption, TEG thermal regeneration, dew-point depression, thermal cracking above 204 °C, and fault interactions) rather than replacing rigorous commercial process simulators such as Aspen HYSYS, Symmetry, or ProMax.

---

## 1. Baseline Operating Defaults (`DEFAULT_PARAMS`)

| Parameter | Symbol / Field | Default | Unit | Notes |
| :--- | :--- | :---: | :--- | :--- |
| Wet gas feed flow rate | `gasFlowMMscfd` | `45` | MMscfd | Clamped to `12–115` after fault multipliers |
| Glycol circulation ratio | `circRateGalPerLb` | `3.0` | gal TEG / lb H₂O | Minimum `0.2` when pump runs; `0` when tripped |
| Reboiler temperature setpoint | `reboilerTempC` | `198` | °C | Clamped to `145–230` after fault deltas |
| Absorber operating pressure | `absorberPressureBar` | `55` | bar | Clamped to `18–105` after fault deltas |
| Wet gas inlet temperature | `inletTempC` | `32` | °C | Clamped to `6–68` after fault deltas |
| Inlet water content | `inletWaterLbMMscf` | `45` | lb H₂O / MMscf | Clamped to `15–110` after fault multipliers |
| Lean glycol feed temperature | `glycolInTempC` | `37` | °C | Target cooled TEG inlet to `V-101` |
| Contactor trays / stages | `numTrays` | `6` | count | UI range `4–12` |
| Internals type | `internalsType` | `'trays'` | enum | `'trays'` or `'packing'` |
| Stripping gas purity boost | `strippingGasBoost` | `0` | wt% | Additive purity boost (`+` still vapor) |
| Makeup TEG purity boost | `makeupBoost` | `0` | wt% | Additive purity boost |
| Gas-glycol cooler (`E-101`) | `coolerOn` | `true` | boolean | Forced off if fault sets `coolerForcedOff` |
| Lean-rich exchanger (`E-102`) | `exchangerEffPct` | `85` | % | Minimum `30%` after fouling drop |

### Initial Vessel Levels (`LECTURER_CONFIG.initialLevels`)

| Vessel | Field | Default | Unit |
| :--- | :--- | :---: | :--- |
| Flash Tank (`V-102`) | `flashTankLevelPct` | `52` | % |
| Reboiler (`H-101`) | `reboilerLevelPct` | `62` | % |
| Surge Accumulator (`V-104`) | `surgeLevelPct` | `58` | % |

---

## 2. Fault Modifier Aggregation

For all active fault IDs present in `FAULT_LIBRARY` (`js/faults.js`), modifiers combine as follows:

- **Multiplicative modifiers** (initialized to `1.0`): `trayEffMult`, `circMult`, `inletWaterMult`, `gasFlowMult`, `fuelMult`.
- **Additive modifiers** (initialized to `0`): `carryoverAdd` (lb/MMscf), `lossAdd` (gal/MMscf), `reboilerDeltaC` (°C), `inletTempDeltaC` (°C), `pressureDeltaBar` (bar), `purityPenalty` (wt%), `filterDpAdd` (bar), `absorberDpAdd` (bar), `flashPressAdd` (bar), `exchEffDrop` (%).
- **Boolean OR flags** (initialized to `false`): `coolerForcedOff`, `pumpZero`, `pumpCavitate`, `burnerOut`, `flareSurge`, `sourH2s`, `btexHigh`, `reboilerFire`, `gasLeak`, `spillHazard`.

Effective operating conditions are then clamped:

$$
\begin{aligned}
Q_{\text{gas}} &= \text{clamp}(Q_{\text{gas},0} \cdot m_{\text{gas}},\ 12,\ 115)\ \text{MMscfd} \\
P_{\text{abs}} &= \text{clamp}(P_{\text{abs},0} + \Delta P_{\text{abs}},\ 18,\ 105)\ \text{bar} \\
T_{\text{in}} &= \text{clamp}(T_{\text{in},0} + \Delta T_{\text{in}},\ 6,\ 68)\ \text{°C} \\
W_{\text{in}} &= \text{clamp}(W_{\text{in},0} \cdot m_{\text{water}},\ 15,\ 110)\ \text{lb/MMscf} \\
T_{\text{reb}} &= \text{clamp}(T_{\text{reb},0} + \Delta T_{\text{reb}},\ 145,\ 230)\ \text{°C}
\end{aligned}
$$

---

## 3. Lean TEG Regeneration & Purity

Without a manual override (`leanPurityOverride === null`):

$$
w_{\text{raw}} = 96.15 + 3.0 \left(1 - \exp\left(-\frac{\max(0,\ T_{\text{reb}} - 170)}{14}\right)\right)\ \text{wt\%}
$$

Thermal decomposition activates when `T_reb > 204 °C` (`LECTURER_CONFIG.limits.reboilerMaxTempC`) or when `gly_degradation` / `reg_thermal_decomp` is active:

$$
\text{degPenalty} = \begin{cases}
\max(0.35,\ (T_{\text{reb}} - 204) \cdot 0.12) & \text{if decomposition active} \\
0 & \text{otherwise}
\end{cases}
$$

$$
w_{\text{TEG}} = \text{clamp}\big(w_{\text{raw}} + \Delta w_{\text{strip}} + \Delta w_{\text{makeup}} - \text{degPenalty} - \text{purityPenalty},\ 93.2,\ 99.99\big)\ \text{wt\%}
$$

If the burner is out (`burnerOut`), `w_TEG` is capped at `96.4 wt%`.

**Simplification:** Actual atmospheric reboiler regeneration depends on exact VLE of water–TEG mixtures, stripping-gas mole ratio, and residence time; here it is approximated with an exponential approach curve calibrated to reach ~`98.74 wt%` at `198 °C`.

---

## 4. Cooler (`E-101`), Exchanger (`E-102`) & Contactor Temperature

$$
\eta_{\text{exch}} = \max(30,\ \eta_{\text{exch},0} - \Delta \eta_{\text{drop}})\ \%
$$

$$
\text{exchLoss} = \left(\frac{85 - \eta_{\text{exch}}}{45}\right) \cdot 14\ \text{°C}
$$

$$
T_{\text{TEG,in}} = \begin{cases}
\max(T_{\text{in}} + 3,\ T_{\text{TEG,in},0} + 0.35 \cdot \text{exchLoss}) & \text{if cooler active} \\
\min(92,\ T_{\text{TEG,in},0} + 24 + \text{exchLoss}) & \text{if cooler off/failed}
\end{cases}
$$

$$
T_{\text{cont}} = 0.72\,T_{\text{in}} + 0.28\,T_{\text{TEG,in}}\ \text{°C}
$$

Keeping lean TEG slightly warmer than the wet gas (`+3 °C` minimum when `E-101` is active) represents the standard operating practice that prevents hydrocarbon condensation and foaming in the contactor.

---

## 5. Equilibrium Water Dew Point (`computeEquilibriumDewPointC`)

Given clamped lean TEG purity $w \in [94.0,\ 99.99]$ wt% and water mass fraction $x_w = \max(0.0001,\ (100 - w)/100)$:

$$
\Delta T_{\text{dep,base}} = 29 + 20.5 \cdot \log_{10}\left(\frac{0.06}{x_w}\right)\ \text{°C}
$$

$$
f_P = 0.85 + 0.15 \cdot \frac{P_{\text{abs}}}{55}
$$

$$
T_{\text{dew,eq}} = T_{\text{cont}} - \max\left(6,\ \Delta T_{\text{dep,base}} \cdot f_P\right)\ \text{°C}
$$

**Simplification:** Replaces full McKetta–Wehe / GPSA Figure 20-3 equilibrium charts with a smooth logarithmic depression fit suitable for real-time teaching.

---

## 6. Kremser-Type Absorption Stage Model

Effective glycol circulation rate:

$$
C_{\text{eff}} = \begin{cases}
0 & \text{if pump dead} \\
\max(0.2,\ C_0 \cdot m_{\text{circ}}) & \text{otherwise}
\end{cases}
\quad [\text{gal TEG / lb H}_2\text{O}]
$$

Stage efficiency and effective theoretical stages:

$$
\eta_{\text{base}} = \begin{cases}
0.52 & \text{if packing} \\
0.45 & \text{if trays}
\end{cases}
$$

$$
\eta_{\text{tray}} = \text{clamp}\left(\eta_{\text{base}} \cdot m_{\text{trayEff}} \cdot \begin{cases}0.86 & \text{cooler off}\\ 1.0 & \text{cooler on}\end{cases},\ 0.10,\ 0.85\right)
$$

$$
N_{\text{eff}} = \max\left(0.45,\ N_{\text{trays}} \cdot \eta_{\text{tray}} \cdot \begin{cases}1.15 & \text{packing}\\ 1.0 & \text{trays}\end{cases}\right)
$$

Absorption factor $A$ and fractional approach to equilibrium $E_A$:

$$
f_T = \exp\big((T_{\text{cont}} - 30) \cdot 0.028\big), \qquad P_{\text{norm}} = \frac{P_{\text{abs}}}{55}
$$

$$
A = \begin{cases}
0 & \text{if pump dead} \\
\max\left(0.12,\ \dfrac{(C_{\text{eff}} / 1.55)(0.65 + 0.35\,P_{\text{norm}})}{f_T}\right) & \text{otherwise}
\end{cases}
$$

$$
E_A = \begin{cases}
0 & A = 0 \\
\dfrac{N_{\text{eff}}}{N_{\text{eff}} + 1} & |A - 1| < 0.02 \\
\text{clamp}\left(\dfrac{A^{N_{\text{eff}}+1} - A}{A^{N_{\text{eff}}+1} - 1},\ 0,\ 0.992\right) & \text{otherwise}
\end{cases}
$$

Actual outlet dew point:

$$
T_{\text{dew}} = T_{\text{cont}} - E_A \cdot (T_{\text{cont}} - T_{\text{dew,eq}})\ \text{°C}
$$

$$
\Delta T_{\text{dep}} = \max(0,\ T_{\text{in}} - T_{\text{dew}})\ \text{°C}
$$

---

## 7. Outlet Water Content (Tetens Saturation Vapor Pressure)

Saturation vapor pressure of water uses the Tetens equation (in kPa, with $T_{\text{dew}}$ in °C):

$$
P_{\text{sat}}(T_{\text{dew}}) = 0.61078 \cdot \exp\left(\frac{17.27\,T_{\text{dew}}}{T_{\text{dew}} + 237.3}\right)\ \text{kPa}
$$

Converting vapor mole fraction to pipeline moisture content (`1 bar = 100 kPa`; ideal-gas molar constant scaled to `47484 × 0.85` to account for non-ideal gas compressibility):

$$
W_{\text{dry}} = \begin{cases}
W_{\text{in}} & \text{if pump dead} \\
\min\left(W_{\text{in}},\ \max\left(0.25,\ \dfrac{P_{\text{sat}}}{100\,P_{\text{abs}}} \cdot 47484 \cdot 0.85\right) + W_{\text{carryover}}\right) & \text{otherwise}
\end{cases}
\quad [\text{lb H}_2\text{O / MMscf}]
$$

Pipeline sales specification passes when `W_dry <= 7.0 lb/MMscf` (`LECTURER_CONFIG.limits.salesGasSpecLbMMscf`).

---

## 8. Tray-by-Tray Profile

For each tray $i = 1, \dots, N_{\text{trays}}$ (bottom = `1`, top = `numTrays`), with normalized height $h_i = i / N_{\text{trays}}$ and total water drop $\Delta W = \max(0, W_{\text{in}} - W_{\text{dry}})$:

$$
W_i = W_{\text{dry}} + \Delta W \cdot (1 - 0.92\,h_i)^{1.35}\ \text{lb/MMscf}
$$

$$
\text{loading}_i = 1 - \frac{i - 0.5}{N_{\text{trays}}} \in [0, 1]
$$

$$
w_{\text{TEG},i} = \max\left(89.5,\ w_{\text{TEG}} - \text{loading}_i \cdot \min\left(4.8,\ \frac{12}{\max(1.2,\ C_{\text{eff}})}\right)\right)\ \text{wt\%}
$$

Tray liquid level defaults to `45 + (1 - h_i) * 20` (%) and shifts during `abs_flooding`, `abs_downcomer_block`, `abs_foaming`, or `abs_weeping`.

---

## 9. Auxiliary Mass, Energy, Pressure-Drop & Emissions Balances

| Quantity | Equation | Unit |
| :--- | :--- | :--- |
| Water removed | $\dot{m}_{w} = Q_{\text{gas}} \cdot \max(0, W_{\text{in}} - W_{\text{dry}}) / 24$ | lb/hr |
| Glycol flow rate | $Q_{\text{TEG}} = \dot{m}_w \cdot C_{\text{eff}} / 60$ (0 if pump dead) | GPM |
| Glycol loss | $L_{\text{TEG}} = 0.05_{\text{run}} + 0.0011\,Q_{\text{gas}}\frac{55}{\max(15, P_{\text{abs}})} + 0.004\,\max(0, T_{\text{cont}}-35) + 0.14_{\text{decomp}} + \text{lossAdd}$ | gal/MMscf |
| Exchanger duty factor | $f_{\text{exch}} = 1.0 + \frac{85 - \eta_{\text{exch}}}{100}\cdot 0.45$ | — |
| Reboiler heat duty | $\dot{Q}_{\text{reb}} = \big(0.08 + Q_{\text{TEG}}\cdot 0.042\max(0.2,\frac{T_{\text{reb}}-135}{63})\,f_{\text{exch}} + 0.00115\,\dot{m}_w\big)\cdot m_{\text{fuel}}$ (0.01 if burner out) | MMBtu/hr |
| Fuel gas consumption | $Q_{\text{fuel}} = \dot{Q}_{\text{reb}} \cdot 24 / (0.8 \cdot 1.02)$ (80% burner eff., 1.02 MMBtu/Mscf LHV) | Mscfd |
| Flash vent gas | $Q_{\text{vent}} = Q_{\text{TEG}}(0.32 + 0.004\,P_{\text{abs}}) + 4.2_{\text{flareSurge}} + 5.5_{\text{lcvOpen}}$ | Mscfd |
| Flash tank pressure | $P_{\text{flash}} = \max(1.2,\ 3.6 + 0.8\,(Q_{\text{vent}}/20) + \Delta P_{\text{flash}})$ | bar |
| Filter ΔP (`PDI-101`) | $\Delta P_{\text{flt}} = \max(0.02,\ 0.25 + 0.25\,(Q_{\text{TEG}}/20) + \Delta P_{\text{flt,add}})$ | bar |
| Absorber ΔP (`V-101`) | $\Delta P_{\text{abs}} = \max(0.05,\ 0.24 + 0.22\,(Q_{\text{gas}}/100) + \Delta P_{\text{abs,add}})$ | bar |
| Still overhead temp | $T_{\text{still}} = 101.2 + 0.45\,\max(0, T_{\text{reb}}-198) + 4.5\,\Delta w_{\text{strip}} + 13.5_{\text{stillFault}} - 22_{\text{burnerOut}}$ | °C |
| TEG pH | $\text{pH} = 7.2 - 1.4_{\text{decomp}} - 1.9_{\text{acid/H2S}}$ | pH |
| H₂S concentration | $38$ ppm if `sourH2s`, else `0.4` ppm | ppm |
| BTEX emissions | $1.15\,Q_{\text{TEG}} + 24.5_{\text{btexHigh}} + 5.2\,\max(0, C_0 - 4.2)$ | lb/day |

---

## 10. Vessel Level Dynamics (`stepVesselLevels`)

Levels relax exponentially toward steady-state or fault-driven targets with first-order gain $k = 1 - e^{-0.8\,\Delta t}$ plus a small sinusoidal surface ripple ($0.12\sin(1.3\,t)$):

- **Flash tank (`V-102`):** target `clamp(48 + (Q_TEG - 5.5) * 1.8, 18, 88)`, overridden to `87%` on slug/level/valve faults or `16%` if `abs_lcv_closed`.
- **Reboiler (`H-101`):** target `clamp(62 - (T_reb,0 - 198) * 0.6, 30, 82)`, overridden to `26%` on `reg_hotspot`.
- **Surge vessel (`V-104`):** target `89%` if pump dead, `17%` on plugging/low inventory/seal leak/closed `LCV-101`, otherwise `clamp(58 - (C_0 - 3.0) * 3.5, 20, 86)`.

All outputs are clamped to `[10, 95]%` (`[15, 95]%` for the reboiler).

---

## 11. Alarm & ESD Trip Thresholds

All thresholds live in `LECTURER_CONFIG.limits`:

| Alarm ID | Severity | Condition |
| :--- | :---: | :--- |
| `ALM-P101` | `CRIT` | Pump dead (`pumpTripped` or `pumpZero`) |
| `ALM-P101-CAV` | `CRIT` | Pump cavitation (when running) |
| `ALM-H101-FLAME` | `CRIT` | Burner flame-out (without active fire) |
| `ALM-FIRE` | `CRIT` | Active reboiler fire |
| `ALM-LEL` | `CRIT` | Active flammable gas leak |
| `ALM-H2S` | `CRIT` | Sour H₂S upset (>25 ppm) |
| `ALM-TI104-HH` | `CRIT` | `decompositionActive` (`T_reb > 204 °C` or decomp fault) |
| `ALM-TI104-L` | `WARN` | `T_reb < 188 °C` |
| `ALM-PI101-H` | `CRIT` | `P_abs > 80 bar` |
| `ALM-MI101-H` | `WARN` | `W_dry > 7.0 lb/MMscf` |
| `ALM-LOSS-H` | `CRIT` | `L_TEG > 0.35 gal/MMscf` |
| `ALM-PDI101` | `WARN` | `ΔP_flt > 1.0 bar` or `ctl_false_alarm` |
| `ALM-PC102-H` | `CRIT` | `P_flash > 7.0 bar` |
| `ALM-BTEX` | `CRIT` | `BTEX > 25 lb/day` |
| `ALM-SPILL` | `WARN` | Active glycol containment spill |

**ESD Plant Trip (`plantTripped`):** triggers when `reboilerFire` is active, `P_abs > 98 bar`, or `reboilerLevelPct < 18%`.

---

## 12. Known Engineering Simplifications

1. **No dynamic vapor–liquid holdup mass balance** — outlet water content responds instantaneously to parameter/fault changes, while only vessel levels use first-order relaxation.
2. **Idealized gas compressibility factor** — lumped into the constant `0.85` multiplier in the Tetens moisture conversion rather than computing $Z(P, T, y)$ via Peng–Robinson or AGA-8.
3. **Single-component water absorption** — co-absorption of CH₄, CO₂, H₂S, and BTEX is modeled empirically as linear/threshold correlations rather than rigorous flash thermodynamics.
4. **Fixed physical constants for fuel gas LHV & burner efficiency** (`1.02 MMBtu/Mscf`, `0.80` thermal efficiency).
5. **No tray hydraulics flooding curve** — flooding, weeping, and foaming adjust `liquidLevelPct` and `trayEffMult` directly via fault definitions rather than Souders–Brown vapor-velocity limits.
