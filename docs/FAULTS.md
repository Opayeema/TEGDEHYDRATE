# Fault Reference Library

This document is generated directly from [`js/faults.js`](../js/faults.js) and lists all **85** faults across **9** process categories.

## Summary by Category

| Category | Count | Key Equipment |
| :--- | :---: | :--- |
| [Absorber / Contactor (`V-101`)](#absorber) | 18 | `V-101, LCV-101` |
| [Glycol Condition & Chemistry](#glycol) | 11 | `H-101, V-104, F-101, V-101, V-102, P-101` |
| [Regeneration, Still & Reboiler (`V-103`, `H-101`, `V-104`)](#regeneration) | 13 | `H-101, V-103, V-104` |
| [Flash Tank & Filtration (`V-102`, `F-101`)](#flash_filter) | 7 | `V-102, PCV-102, F-101, P-101` |
| [Pump, Cooler & Heat-Recovery Loop (`P-101`, `E-101`, `E-102`)](#pump_loop) | 10 | `P-101, E-102, E-101` |
| [Instrumentation, Valves & Controls](#controls) | 7 | `V-102, LCV-102, H-101, F-101, V-104` |
| [Feed Gas Upsets](#gas_upset) | 7 | `V-101, V-102` |
| [Process Safety & Environmental](#safety) | 7 | `FL-101, V-103, H-101, P-101` |
| [Human Factors & Operations](#operations) | 5 | `P-101, F-101, V-104` |

## Absorber / Contactor (`V-101`) <a id="absorber"></a>

### `abs_foaming` — Contactor Foaming (CRIT, `V-101`)

- **Visual symptom:** White/amber froth surging across V-101 trays and mist pad.
- **Gauge effect:** V-101 ΔP climbs ~0.9 bar, dry gas H2O spikes >7 lb/MMscf, TEG loss jumps.
- **Root cause:** Hydrocarbon liquids, salts, or treating chemicals stabilize foam on trays.
- **Fixes (correct actions):** Inject antifoam at V-101; Drain scrubber & check carbon filter
- **Avoid (wrong actions):** Crank glycol circulation up; Overheat reboiler >204°C
- **Required field action:** `add_antifoam`
- **Cascade:** escalates to `abs_carryover` after `40 s`
- **Physics modifiers:** `trayEffMult=0.52`, `carryoverAdd=4.8`, `lossAdd=1.45`, `absorberDpAdd=0.68`
- **Debrief note:** Foam fills vapor spaces on trays, destroying counter-current contact area and carrying TEG overhead.

### `abs_flooding` — Column Flooding (CRIT, `V-101`)

- **Visual symptom:** Liquid backs up between upper V-101 trays with heavy overhead mist.
- **Gauge effect:** V-101 ΔP > 1.3 bar, severe dry gas moisture spike & high TEG loss.
- **Root cause:** Excess gas velocity or excess glycol rate prevents downcomers from draining.
- **Fixes (correct actions):** Reduce gas flow rate <=50 MMscfd; Trim excess circulation <=3.5 gal/lb
- **Avoid (wrong actions):** Increase gas flow rate; Raise circulation higher
- **Physics modifiers:** `trayEffMult=0.45`, `carryoverAdd=6.2`, `lossAdd=1.85`, `absorberDpAdd=1.2`
- **Debrief note:** When vapor drag exceeds downcomer head, liquid bridges trays and exits overhead.

### `abs_weeping` — Tray Weeping / Dumping (WARN, `V-101`)

- **Visual symptom:** Liquid rains straight through tray caps instead of flowing across weirs.
- **Gauge effect:** V-101 ΔP abnormally low (<0.12 bar), tray levels <20%, sales gas wets up.
- **Root cause:** Deep turndown gas velocity cannot support liquid head on valve trays.
- **Fixes (correct actions):** Raise gas rate >=32 MMscfd into tray envelope
- **Avoid (wrong actions):** Lower gas rate further
- **Physics modifiers:** `trayEffMult=0.44`, `absorberDpAdd=-0.18`
- **Debrief note:** Low vapor ΔP lets TEG dump vertically through openings, slashing residence time.

### `abs_tray_damage` — Tray Damage / Plugging (CRIT, `V-101`)

- **Visual symptom:** Uneven dark froth & bypassed stages visible inside V-101 X-ray.
- **Gauge effect:** High V-101 ΔP (+0.55 bar) and sluggish moisture response despite lean TEG.
- **Root cause:** Uplifted valve tray or salt/FeS scale plugging active tray openings.
- **Fixes (correct actions):** Inspect V-101 internals & clear tray plugging
- **Avoid (wrong actions):** Overfire reboiler >204°C
- **Required field action:** `inspect_unit`
- **Physics modifiers:** `trayEffMult=0.56`, `absorberDpAdd=0.55`, `lossAdd=0.32`
- **Debrief note:** Damaged or plugged trays halve effective stages N in the Kremser equation.

### `abs_downcomer_block` — Downcomer Blockage (CRIT, `V-101`)

- **Visual symptom:** Liquid piles onto upper trays while lower trays look starved.
- **Gauge effect:** Rising V-101 ΔP and cyclic overhead slugging.
- **Root cause:** Scale or debris lodged in tray downcomer seal.
- **Fixes (correct actions):** Inspect & clear V-101 tray downcomer
- **Avoid (wrong actions):** Increase pump speed
- **Required field action:** `inspect_unit`
- **Cascade:** escalates to `abs_flooding` after `45 s`
- **Physics modifiers:** `trayEffMult=0.54`, `absorberDpAdd=0.72`, `carryoverAdd=2.6`
- **Debrief note:** A blocked downcomer forces liquid across the tray deck, triggering localized flooding.

### `abs_mist_plugged` — Mist Extractor Plugged / Damaged (CRIT, `V-101`)

- **Visual symptom:** Golden aerosol mist carried out V-101 overhead line into E-101.
- **Gauge effect:** Elevated tower ΔP and high glycol carryover loss (>0.9 gal/MMscf).
- **Root cause:** Wire-mesh demister pad fouled by wax/solids or dislodged by surge.
- **Fixes (correct actions):** Clean / service V-101 mist extractor
- **Avoid (wrong actions):** Increase gas throughput
- **Required field action:** `clean_mist`
- **Physics modifiers:** `absorberDpAdd=0.45`, `lossAdd=1.15`, `carryoverAdd=3.1`
- **Debrief note:** Without coalescing mesh at tower top, 5–20 μm TEG droplets exit with sales gas.

### `abs_carryover` — Liquid Carryover to Sales (CRIT, `V-101`)

- **Visual symptom:** Rich droplets streak upward into E-101 cooler and sales line.
- **Gauge effect:** Dry gas H2O fails spec & V-104 inventory drains steadily.
- **Root cause:** Foaming, flooding, or failed mist pad carries free liquid overhead.
- **Fixes (correct actions):** Clean V-101 mist extractor; Drain bottom boot
- **Avoid (wrong actions):** Ignore V-104 makeup alarm
- **Required field action:** `clean_mist`
- **Physics modifiers:** `carryoverAdd=5`, `lossAdd=1.35`, `trayEffMult=0.68`
- **Debrief note:** Entrained water and TEG bypass vapor-liquid equilibrium and spoil sales gas.

### `abs_scrubber_fail` — Inlet Scrubber Failure (CRIT, `V-101`)

- **Visual symptom:** V-101 bottom boot floods past Tray 1 with dark wet condensate.
- **Gauge effect:** Water/HC load spike; cascades to foaming if not drained.
- **Root cause:** Blocked scrubber boot dump sends free condensate onto Tray 1.
- **Fixes (correct actions):** Drain V-101 scrubber boot
- **Avoid (wrong actions):** Leave boot drain closed
- **Required field action:** `drain_boot`
- **Cascade:** escalates to `abs_foaming` after `38 s`
- **Physics modifiers:** `inletWaterMult=1.4`, `trayEffMult=0.65`, `lossAdd=0.4`
- **Debrief note:** Free hydrocarbons entering Tray 1 dilute TEG and trigger severe surfactant foaming.

### `abs_channeling` — Packing Channeling (WARN, `V-101`)

- **Visual symptom:** TEG distributor sprays unevenly down one side of packing.
- **Gauge effect:** Lower stage efficiency despite normal ΔP; gas exits >7 lb/MMscf.
- **Root cause:** Partially plugged liquid distributor leaves dry vapor bypass channels.
- **Fixes (correct actions):** Inspect/clear V-101 distributor
- **Avoid (wrong actions):** Drop glycol circulation
- **Required field action:** `inspect_unit`
- **Physics modifiers:** `trayEffMult=0.58`
- **Debrief note:** Maldistributed TEG lets rising wet gas bypass wetted structured packing.

### `abs_temp_high` — High Contactor Temperature (WARN, `V-101`)

- **Visual symptom:** Warm vapor haze rises through V-101; E-101 ΔT narrowed.
- **Gauge effect:** Elevated equilibrium dew point even with clean lean TEG.
- **Root cause:** Hot feed gas or poor lean TEG cooling pushes contactor >45 °C.
- **Fixes (correct actions):** Ensure E-101 cooler ON & trim lean TEG <=42°C
- **Avoid (wrong actions):** Shut off E-101 cooler
- **Physics modifiers:** `inletTempDeltaC=16`, `trayEffMult=0.85`
- **Debrief note:** Higher contactor temperature raises water vapor pressure over TEG exponentially.

### `abs_temp_low` — Low Contactor Temperature (Too Cold) (WARN, `V-101`)

- **Visual symptom:** Sluggish, thick syrupy TEG sheets slowly across V-101 trays.
- **Gauge effect:** High TEG viscosity, rising ΔP, and HC condensation risk (<12 °C).
- **Root cause:** Winter ambient overcooling chills contactor below operating window.
- **Fixes (correct actions):** Raise lean glycol-in temp >=30°C
- **Avoid (wrong actions):** Cool glycol further
- **Cascade:** escalates to `abs_hc_condensation` after `45 s`
- **Physics modifiers:** `inletTempDeltaC=-18`, `trayEffMult=0.72`, `absorberDpAdd=0.25`
- **Debrief note:** Below ~15 °C, TEG viscosity climbs sharply, hurting mass transfer and condensing heavies.

### `abs_press_high` — High Contactor Pressure (CRIT, `V-101`)

- **Visual symptom:** PI-101 alarm red; tower relief valve shudders.
- **Gauge effect:** PI-101 > 80 bar design limit; risks PSV lifting.
- **Root cause:** Downstream sales restriction or wellhead surge overpressures V-101.
- **Fixes (correct actions):** Reduce absorber pressure <=75 bar
- **Avoid (wrong actions):** Keep pressurizing tower
- **Cascade:** escalates to `saf_psv_lift` after `35 s`
- **Physics modifiers:** `pressureDeltaBar=28`
- **Debrief note:** Exceeding 80 bar design pressure challenges vessel MAWP and lifts safety relief.

### `abs_press_low` — Low Contactor Pressure (WARN, `V-101`)

- **Visual symptom:** High-velocity gas bubbles race rapidly through V-101 trays.
- **Gauge effect:** PI-101 < 32 bar; gas carries higher water/MMscf and ΔP climbs.
- **Root cause:** Gathering drop lowers contactor operating pressure.
- **Fixes (correct actions):** Restore pressure >=42 bar
- **Avoid (wrong actions):** Drop pressure lower
- **Physics modifiers:** `pressureDeltaBar=-24`, `trayEffMult=0.74`, `lossAdd=0.45`
- **Debrief note:** Lower gas pressure increases saturated water vapor content per MMscf and velocity.

### `abs_rate_turndown` — Gas Rate Turndown / Surge (WARN, `V-101`)

- **Visual symptom:** Flow chevrons stutter or surge erratically into V-101 base.
- **Gauge effect:** Gas rate outside stable tray hydraulic window.
- **Root cause:** Wellhead cycling swings gas flow past tray design envelope.
- **Fixes (correct actions):** Keep gas 32–65 MMscfd & circ >=2.5 gal/lb
- **Avoid (wrong actions):** Leave circulation mismatched
- **Physics modifiers:** `gasFlowMult=1.48`, `trayEffMult=0.68`, `absorberDpAdd=0.38`
- **Debrief note:** Extreme turndown causes weeping while surges cause entrainment and flooding.

### `abs_hydrate` — Hydrate Formation in Tower (CRIT, `V-101`)

- **Visual symptom:** Crystalline frost band plugs lower V-101 scrubber and Tray 1.
- **Gauge effect:** Steep V-101 ΔP (>1.1 bar) with cold temperature.
- **Root cause:** High pressure + cold gas + low TEG forms solid methane hydrates.
- **Fixes (correct actions):** Raise glycol-in >=36°C & circ >=2.5 gal/lb
- **Avoid (wrong actions):** Drop temp or stop pump
- **Physics modifiers:** `inletTempDeltaC=-20`, `pressureDeltaBar=16`, `absorberDpAdd=1.05`, `trayEffMult=0.42`
- **Debrief note:** Hydrates plug lower trays above 0 °C under high pressure unless inhibited by warm TEG.

### `abs_hc_condensation` — Hydrocarbon Condensation (WARN, `V-101`)

- **Visual symptom:** Oily sheen accumulates atop tray liquid inside V-101.
- **Gauge effect:** Rich glycol darkens; cascades to foaming if glycol stays cold.
- **Root cause:** Lean TEG entering V-101 cooler than wet gas condenses C5+ liquids.
- **Fixes (correct actions):** Keep lean TEG-in >= inlet gas + 4 °C
- **Avoid (wrong actions):** Cool glycol below gas temp
- **Cascade:** escalates to `abs_foaming` after `40 s`
- **Physics modifiers:** `trayEffMult=0.72`, `lossAdd=0.55`
- **Debrief note:** GPSA rule: keep lean TEG 5–8 °C warmer than wet gas to prevent hydrocarbon condensation.

### `abs_lcv_open` — LCV-101 Stuck Open (Blow-By) (CRIT, `LCV-101`)

- **Visual symptom:** LCV-101 wide open; 55-bar gas blows violently into V-102 flash tank.
- **Gauge effect:** V-102 pressure climbs toward PSV limit while V-101 sump drains.
- **Root cause:** Actuator failure holds LCV-101 open, losing bottom liquid seal.
- **Fixes (correct actions):** Stroke/reset LCV-101 valve
- **Avoid (wrong actions):** Close PCV-102 flare valve
- **Required field action:** `stroke_valve`
- **Cascade:** escalates to `flt_high_press` after `32 s`
- **Physics modifiers:** `flashPressAdd=4.5`, `lossAdd=0.5`
- **Debrief note:** Losing the absorber liquid seal blows 55-bar gas directly into the low-pressure flash drum.

### `abs_lcv_closed` — LCV-101 Stuck Closed (Overfill) (CRIT, `LCV-101`)

- **Visual symptom:** V-101 sump rises rapidly above inlet nozzle toward Tray 1.
- **Gauge effect:** V-102 & V-104 starve while V-101 ΔP climbs.
- **Root cause:** Plugged trim or instrument air loss locks LCV-101 shut.
- **Fixes (correct actions):** Stroke/free LCV-101 valve
- **Avoid (wrong actions):** Speed up P-101 pump
- **Required field action:** `stroke_valve`
- **Cascade:** escalates to `flt_suction_starved` after `36 s`
- **Physics modifiers:** `circMult=0.35`, `absorberDpAdd=0.65`, `trayEffMult=0.6`
- **Debrief note:** Trapping rich TEG in V-101 starves the regeneration loop and floods Tray 1.

## Glycol Condition & Chemistry <a id="glycol"></a>

### `gly_salt` — Salt Contamination (WARN, `H-101`)

- **Visual symptom:** White crystalline scale coats H-101 fire tube & sight glass.
- **Gauge effect:** Rising fuel burn, slow purity loss, higher ΔP.
- **Root cause:** Produced brine carried past inlet scrubber bakes onto fire tube.
- **Fixes (correct actions):** Descale H-101 fire tube
- **Avoid (wrong actions):** Raise reboiler past 204°C
- **Required field action:** `descale_tube`
- **Cascade:** escalates to `reg_fouling` after `42 s`
- **Physics modifiers:** `purityPenalty=0.45`, `fuelMult=1.22`, `reboilerDeltaC=-5`, `filterDpAdd=0.4`
- **Debrief note:** Dissolved salts cannot boil off; they plate onto H-101 fire tubes as insulating scale.

### `gly_hydrocarbon` — Hydrocarbon Contamination (WARN, `V-104`)

- **Visual symptom:** Dark oily layer floats in V-102 & V-104 sight glasses.
- **Gauge effect:** Sample reveals oil sheen; triggers foaming in V-101.
- **Root cause:** Entrained condensate carried through flash tank saturates TEG.
- **Fixes (correct actions):** Replace carbon filter F-101
- **Avoid (wrong actions):** Close flash tank vent
- **Required field action:** `replace_filter`
- **Cascade:** escalates to `abs_foaming` after `38 s`
- **Physics modifiers:** `purityPenalty=0.4`, `trayEffMult=0.72`, `lossAdd=0.35`
- **Debrief note:** Dissolved heavy aromatics lower surface tension and foul packing/exchangers.

### `gly_solids` — Solids & Iron Sulfide (WARN, `F-101`)

- **Visual symptom:** Black turbid glycol visible in V-104 & F-101 sight glass.
- **Gauge effect:** PDI-101 climbs; E-102 heat recovery degrades.
- **Root cause:** Pipe scale & FeS corrosion fines accumulate without filtration.
- **Fixes (correct actions):** Replace F-101 filter cartridge
- **Avoid (wrong actions):** Leave filter bypass open
- **Required field action:** `replace_filter`
- **Cascade:** escalates to `flt_plugging` after `36 s`
- **Physics modifiers:** `filterDpAdd=1.15`, `exchEffDrop=12`, `circMult=0.78`
- **Debrief note:** Suspended FeS particulates erode pump seals and pack exchanger tubes.

### `gly_degradation` — TEG Thermal Degradation (CRIT, `H-101`)

- **Visual symptom:** Dark charred glycol in V-104; TI-104 flashes red.
- **Gauge effect:** TI-104 > 204 °C, acidic pH <5.5, purity drops.
- **Root cause:** Operating H-101 above 204 °C cracks TEG into organic acids & tar.
- **Fixes (correct actions):** Lower reboiler <=202°C & add fresh makeup TEG
- **Avoid (wrong actions):** Raise boiler temp higher
- **Physics modifiers:** `reboilerDeltaC=10`, `purityPenalty=0.85`, `lossAdd=0.3`
- **Debrief note:** Above 204 °C (400 °F), TEG thermally decomposes exponentially into corrosive acids.

### `gly_oxidation` — Oxidation from O2 Ingress (WARN, `V-104`)

- **Visual symptom:** Rust-red oxidized foam & sludge in V-104 surge drum.
- **Gauge effect:** Acidic TEG pH (~4.9), foaming tendency, dark sight glass.
- **Root cause:** Air leaking into V-104 or pump suction oxidizes hot TEG.
- **Fixes (correct actions):** Neutralize pH & purge V-104 blanket
- **Avoid (wrong actions):** Leave V-104 hatch open
- **Required field action:** `neutralize_ph`
- **Physics modifiers:** `purityPenalty=0.5`, `trayEffMult=0.78`, `exchEffDrop=10`
- **Debrief note:** Even trace oxygen contacting hot TEG rapidly oxidizes glycol into acidic gums.

### `gly_low_ph` — Low pH / Acidic Glycol (WARN, `V-104`)

- **Visual symptom:** Dark tea-colored glycol with metallic corrosion haze.
- **Gauge effect:** Lab sample reads pH ~4.6 (target 6.8–7.8); solids climb.
- **Root cause:** Acid gas pickup or thermal cracking drops pH, corroding carbon steel.
- **Fixes (correct actions):** Neutralize TEG pH with buffer
- **Avoid (wrong actions):** Ignore pH sample
- **Required field action:** `neutralize_ph`
- **Cascade:** escalates to `gly_solids` after `45 s`
- **Physics modifiers:** `purityPenalty=0.38`, `filterDpAdd=0.55`
- **Debrief note:** Low pH accelerates iron corrosion, generating black FeS/oxide sludge.

### `gly_high_water` — High Water in Lean TEG (CRIT, `H-101`)

- **Visual symptom:** Pale watery film in V-104; sales gas fails dew point.
- **Gauge effect:** Lean TEG purity <97.8 wt%; dry gas > 9 lb/MMscf.
- **Root cause:** Weak reboiler heat or no stripping gas leaves water in lean TEG.
- **Fixes (correct actions):** Set H-101 >=196°C & add stripping gas >=0.25
- **Avoid (wrong actions):** Lower H-101 temp
- **Physics modifiers:** `reboilerDeltaC=-18`, `purityPenalty=1.4`
- **Debrief note:** Residual water in lean TEG caps the driest dew point the absorber top can reach.

### `gly_chemical` — Chemical Contamination (CRIT, `V-101`)

- **Visual symptom:** Thick soapy foam & milky emulsion surge in V-101 & V-102.
- **Gauge effect:** Sharp foaming ΔP and degraded stage efficiency.
- **Root cause:** Wellbore surfactants, methanol, or inhibitor carried into V-101.
- **Fixes (correct actions):** Add antifoam & bleed/replace filter
- **Avoid (wrong actions):** Pump contaminated TEG faster
- **Required field action:** `add_antifoam`
- **Cascade:** escalates to `abs_foaming` after `30 s`
- **Physics modifiers:** `trayEffMult=0.58`, `lossAdd=1`, `purityPenalty=0.45`
- **Debrief note:** Surfactant well chemicals slash surface tension and increase TEG vaporization.

### `gly_emulsion` — Glycol-HC Emulsion (WARN, `V-102`)

- **Visual symptom:** Milky unsettled brown emulsion fills V-102 sight glass.
- **Gauge effect:** F-101 ΔP climbs, poor separation, foaming risk.
- **Root cause:** High shear through LCV-101 emulsifies condensate into rich TEG.
- **Fixes (correct actions):** Drain V-102 emulsion & replace F-101 filter
- **Avoid (wrong actions):** Raise flash pressure
- **Required field action:** `drain_boot`
- **Physics modifiers:** `trayEffMult=0.72`, `filterDpAdd=0.75`, `lossAdd=0.55`
- **Debrief note:** Emulsified oil reaches H-101 and causes violent steam-distillation foaming.

### `gly_cold_visc` — High Viscosity (Cold TEG) (WARN, `P-101`)

- **Visual symptom:** Slow syrupy flow arrows in lean loop; pump shudders.
- **Gauge effect:** Pump suction starved, low GPM, absorber trays slug.
- **Root cause:** Cold ambient chills TEG lines below 15 °C, spiking viscosity >100 cP.
- **Fixes (correct actions):** Keep glycol-in >=35°C & exchanger >=75%
- **Avoid (wrong actions):** Turn off exchanger heat
- **Cascade:** escalates to `pmp_cavitation` after `40 s`
- **Physics modifiers:** `circMult=0.52`, `inletTempDeltaC=-15`, `trayEffMult=0.74`
- **Debrief note:** Cold viscous TEG chokes pump NPSH and spreads poorly across contactor trays.

### `gly_low_inventory` — Low Glycol Inventory (CRIT, `V-104`)

- **Visual symptom:** V-104 sight glass falls into bottom red zone (<20%).
- **Gauge effect:** LC-104 low alarm, impending pump cavitation & fire-tube exposure.
- **Root cause:** Cumulative losses depleted loop TEG volume.
- **Fixes (correct actions):** Add fresh makeup TEG to V-104
- **Avoid (wrong actions):** Run pump faster with dry drum
- **Required field action:** `add_makeup`
- **Cascade:** escalates to `pmp_cavitation` after `34 s`
- **Physics modifiers:** `circMult=0.65`
- **Debrief note:** Low surge level drops pump NPSHa and risks exposing submerged H-101 fire tubes.

## Regeneration, Still & Reboiler (`V-103`, `H-101`, `V-104`) <a id="regeneration"></a>

### `reg_overheat` — Reboiler Overheating (>204°C) (CRIT, `H-101`)

- **Visual symptom:** H-101 burner roars white-orange; TI-104 alarm flashes red.
- **Gauge effect:** TI-104 > 205 °C; fuel gas high; cracking risk.
- **Root cause:** Fuel temperature controller set past 204 °C TEG limit.
- **Fixes (correct actions):** Lower reboiler temp to 196–202 °C
- **Avoid (wrong actions):** Push temp higher
- **Cascade:** escalates to `reg_thermal_decomp` after `35 s`
- **Physics modifiers:** `reboilerDeltaC=11`, `fuelMult=1.25`
- **Debrief note:** 204 °C is the thermal ceiling for TEG; higher temperatures crack glycol rapidly.

### `reg_fouling` — Fire-Tube Fouling (WARN, `H-101`)

- **Visual symptom:** Crusty scale patches coat submerged H-101 U-tube.
- **Gauge effect:** High fuel gas burn alongside weak TEG purity (~97.9%).
- **Root cause:** Salt and iron sulfide baked onto fire tube insulate the bath.
- **Fixes (correct actions):** Descale H-101 fire tube
- **Avoid (wrong actions):** Overfire burner >204°C
- **Required field action:** `descale_tube`
- **Cascade:** escalates to `reg_hotspot` after `45 s`
- **Physics modifiers:** `reboilerDeltaC=-9.5`, `fuelMult=1.28`, `purityPenalty=0.45`
- **Debrief note:** Scale forces fire-tube metal much hotter for less bath heat transfer, scorching TEG.

### `reg_hotspot` — Fire-Tube Hot Spots (CRIT, `H-101`)

- **Visual symptom:** Cherry-orange glowing hot band on H-101 fire tube.
- **Gauge effect:** Erratic TI-104 spikes, dark stack wisps, severe cracking.
- **Root cause:** Heavy scale or low level exposes tube wall to direct flame heat.
- **Fixes (correct actions):** Descale & inspect H-101 tube immediately
- **Avoid (wrong actions):** Increase burner firing
- **Required field action:** `descale_tube`
- **Physics modifiers:** `reboilerDeltaC=8`, `purityPenalty=0.7`, `fuelMult=1.32`, `lossAdd=0.35`
- **Debrief note:** Local hot spots above 450 °C crack glycol and can rupture the fire tube.

### `reg_flameout` — Burner Flame-Out (CRIT, `H-101`)

- **Visual symptom:** H-101 burner flame is completely OUT; still vapor cold.
- **Gauge effect:** TI-104 plunges <175 °C, TEG purity sinks <96.5%, gas fails spec.
- **Root cause:** Wet fuel slug or tripped thermocouple snuffed main burner.
- **Fixes (correct actions):** Purge & restart H-101 burner
- **Avoid (wrong actions):** Open fuel without pilot
- **Required field action:** `restart_burner`
- **Physics modifiers:** `burnerOut=true`, `reboilerDeltaC=-34`, `purityPenalty=1.8`
- **Debrief note:** Without reboiler boil-up, water stays in circulating TEG and dehydration fails.

### `reg_poor_comb` — Poor Air/Fuel Combustion (WARN, `H-101`)

- **Visual symptom:** Dark soot smoke pours from H-101 flue stack; lazy orange flame.
- **Gauge effect:** Fuel gas demand +35% while bath temperature drops.
- **Root cause:** Plugged air shutter starves burner of combustion oxygen.
- **Fixes (correct actions):** Tune burner air/fuel register
- **Avoid (wrong actions):** Shut off stripping gas
- **Required field action:** `tune_combustion`
- **Physics modifiers:** `reboilerDeltaC=-11`, `fuelMult=1.38`
- **Debrief note:** Incomplete combustion wastes fuel, coats tubes in soot, and raises CO risk.

### `reg_still_flood` — Still Column Flooding (CRIT, `V-103`)

- **Visual symptom:** Amber glycol foam spurts from V-103 overhead steam vent.
- **Gauge effect:** TI-103 > 112 °C, high TEG loss, H-101 level swings.
- **Root cause:** Excessive boil-up or stripping gas blows liquid up V-103 packing.
- **Fixes (correct actions):** Lower reboiler <=200°C & stripping <=0.4
- **Avoid (wrong actions):** Add more stripping gas
- **Physics modifiers:** `lossAdd=1.1`, `fuelMult=1.15`
- **Debrief note:** Excess vapor velocity in V-103 lifts TEG straight out the atmospheric vent.

### `reg_still_plug` — Still Packing Plugged (CRIT, `V-103`)

- **Visual symptom:** Choked steam from V-103 vent; H-101 relief shudders.
- **Gauge effect:** Poor TEG purity (steam trapped), rising H-101 pressure.
- **Root cause:** Coked tar or salt crust bridged ceramic packing in V-103.
- **Fixes (correct actions):** Inspect & clear V-103 packing
- **Avoid (wrong actions):** Seal still overhead
- **Required field action:** `inspect_unit`
- **Cascade:** escalates to `reg_still_flood` after `40 s`
- **Physics modifiers:** `purityPenalty=1.05`, `lossAdd=0.45`
- **Debrief note:** Trapped steam raises water partial pressure in H-101, blocking deep regeneration.

### `reg_excess_strip` — Excess Stripping Gas (WARN, `V-103`)

- **Visual symptom:** Strong white vapor/glycol jet blasts out V-103 top.
- **Gauge effect:** TI-103 > 108 °C, high TEG vapor loss & wasted fuel.
- **Root cause:** Stripping gas valve over-opened, sweeping TEG overhead.
- **Fixes (correct actions):** Trim stripping gas <=0.45
- **Avoid (wrong actions):** Overheat reboiler
- **Physics modifiers:** `lossAdd=0.92`, `fuelMult=1.18`
- **Debrief note:** Excess stripping gas saturates vent vapor with TEG and floods the reflux condenser.

### `reg_no_strip` — No Stripping Gas Flow (WARN, `V-103`)

- **Visual symptom:** Weak lazy steam from V-103; purity stalls below target.
- **Gauge effect:** TEG purity stuck ~98.3% while dry gas fails dew-point spec.
- **Root cause:** Stripping gas supply blocked or closed during high load.
- **Fixes (correct actions):** Add stripping gas >=0.35 wt% boost
- **Avoid (wrong actions):** Push reboiler >204°C
- **Physics modifiers:** `purityPenalty=0.78`
- **Debrief note:** Stripping gas lowers water partial pressure in H-101 so purity reaches >99.3% safely.

### `reg_vapor_loss` — High Still Vapor Loss (CRIT, `V-103`)

- **Visual symptom:** Dense golden-white mist plume pours from V-103 stack.
- **Gauge effect:** TI-103 > 115 °C, V-104 surge level drifts downward.
- **Root cause:** Uncondensed TEG vapor escapes overhead without reflux cooling.
- **Fixes (correct actions):** Inspect V-103 reflux & rich feed coil
- **Avoid (wrong actions):** Raise reboiler heat
- **Required field action:** `inspect_unit`
- **Physics modifiers:** `lossAdd=1.25`, `reboilerDeltaC=4`
- **Debrief note:** Cool rich TEG passing through V-103 reflux coil normally knocks TEG mist back down.

### `reg_reflux_fail` — Still Reflux Coil Failure (WARN, `V-103`)

- **Visual symptom:** V-103 top section runs hot; heavy overhead mist plume.
- **Gauge effect:** TI-103 > 112 °C; TEG loss climbs >0.8 gal/MMscf.
- **Root cause:** Top reflux condenser coil bypassed or scaled.
- **Fixes (correct actions):** Inspect V-103 reflux coil
- **Avoid (wrong actions):** Add stripping gas only
- **Required field action:** `inspect_unit`
- **Cascade:** escalates to `reg_vapor_loss` after `36 s`
- **Physics modifiers:** `lossAdd=0.85`, `fuelMult=1.12`
- **Debrief note:** Loss of top reflux breaks fractionation between rising steam (100°C) and TEG (285°C).

### `reg_surge_level` — Surge Tank V-104 Level Upset (CRIT, `V-104`)

- **Visual symptom:** V-104 sight glass critically low (<18%) or flooded.
- **Gauge effect:** LC-104 alarm active; P-101 suction threatened.
- **Root cause:** Unbalanced loop valves or unreplenished losses drained V-104.
- **Fixes (correct actions):** Add makeup TEG to V-104
- **Avoid (wrong actions):** Ignore LC-104 alarm
- **Required field action:** `add_makeup`
- **Cascade:** escalates to `pmp_cavitation` after `38 s`
- **Physics modifiers:** `circMult=0.72`
- **Debrief note:** V-104 holds buffer volume; dropping below 20% starves pump suction and drains H-101.

### `reg_thermal_decomp` — TEG Thermal Decomposition (CRIT, `H-101`)

- **Visual symptom:** Blackened tarry liquid in V-104 & pungent brown smoke.
- **Gauge effect:** TI-104 > 205 °C, severe purity loss, F-101 plugging rising.
- **Root cause:** Sustained >204 °C operation thermally cracked glycol polymers.
- **Fixes (correct actions):** Cut reboiler <=200°C immediately
- **Avoid (wrong actions):** Leave TI-104 >204°C
- **Physics modifiers:** `reboilerDeltaC=9`, `purityPenalty=1.15`, `filterDpAdd=0.7`, `lossAdd=0.45`
- **Debrief note:** Cracking is irreversible; lower heat, neutralize acids, filter solids, and top up.

## Flash Tank & Filtration (`V-102`, `F-101`) <a id="flash_filter"></a>

### `flt_high_press` — High Flash Tank Pressure (CRIT, `V-102`)

- **Visual symptom:** PCV-102 choked shut; V-102 beacon flashes red.
- **Gauge effect:** PC-102 > 8.5 bar; poor flashing cascades to foaming.
- **Root cause:** PCV-102 pinched or plugged traps dissolved gas in rich TEG.
- **Fixes (correct actions):** Stroke/open PCV-102 valve
- **Avoid (wrong actions):** Close PCV-102 tighter
- **Required field action:** `stroke_valve`
- **Cascade:** escalates to `abs_foaming` after `42 s`
- **Physics modifiers:** `flashPressAdd=5.2`, `trayEffMult=0.78`
- **Debrief note:** High flash pressure holds methane/BTEX in solution until it flashes inside H-101.

### `flt_level_upset` — Flash Tank Level Upset (WARN, `V-102`)

- **Visual symptom:** V-102 sight glass climbs >85% or falls near empty (<15%).
- **Gauge effect:** LC-102 alarm active; flare carryover or blow-by risk.
- **Root cause:** Sticky LCV-102 unbalances V-102 liquid inventory.
- **Fixes (correct actions):** Stroke LCV-102 valve
- **Avoid (wrong actions):** Lock LCV-102 shut
- **Required field action:** `stroke_valve`
- **Physics modifiers:** `circMult=0.76`, `lossAdd=0.45`
- **Debrief note:** Too high floods the flare; too low blows hydrocarbon vapor into filter F-101.

### `flt_pcv_fail` — PCV-102 Valve Failure (CRIT, `PCV-102`)

- **Visual symptom:** PCV-102 stem frozen while FL-101 flare dims or roars.
- **Gauge effect:** V-102 pressure drifts high (>8 bar) or collapses (<1.2 bar).
- **Root cause:** Positioner/diaphragm fault froze PCV-102 trim.
- **Fixes (correct actions):** Stroke/reset PCV-102 actuator
- **Avoid (wrong actions):** Ignore V-102 pressure
- **Required field action:** `stroke_valve`
- **Physics modifiers:** `flashPressAdd=4.8`, `flareSurge=true`
- **Debrief note:** PCV-102 controls residence pressure (~4 bar) for clean gas/oil/TEG separation.

### `flt_plugging` — Cartridge Filter F-101 Plugging (CRIT, `F-101`)

- **Visual symptom:** F-101 glows amber/red; downstream flow shrinks.
- **Gauge effect:** PDI-101 > 1.8 bar; V-104 surge level drops <22%.
- **Root cause:** Accumulated FeS, wax, and scale plugged the 5-micron filter bed.
- **Fixes (correct actions):** Replace F-101 filter cartridge
- **Avoid (wrong actions):** Leave plugged & crank pump
- **Required field action:** `replace_filter`
- **Cascade:** escalates to `flt_suction_starved` after `38 s`
- **Physics modifiers:** `filterDpAdd=1.65`, `circMult=0.52`
- **Debrief note:** Excessive ΔP across F-101 starves regeneration and threatens cartridge collapse.

### `flt_carbon_sat` — Carbon Filter Saturation (WARN, `F-101`)

- **Visual symptom:** Amber-brown discoloration slips past F-101 toward V-104.
- **Gauge effect:** Normal ΔP, yet TEG darkens & V-101 foams + BTEX climbs.
- **Root cause:** Activated carbon exhausted; hydrocarbons break through.
- **Fixes (correct actions):** Replace F-101 carbon/filter bed
- **Avoid (wrong actions):** Trust clean ΔP gauge
- **Required field action:** `replace_filter`
- **Cascade:** escalates to `abs_foaming` after `40 s`
- **Physics modifiers:** `trayEffMult=0.74`, `purityPenalty=0.35`, `btexHigh=true`
- **Debrief note:** Carbon saturation does not raise ΔP—only TEG color sampling or foaming reveals it.

### `flt_bypass_open` — Filter Bypass Left Open (WARN, `F-101`)

- **Visual symptom:** Bypass line open around F-101; zero pressure drop.
- **Gauge effect:** Suspiciously flat PDI-101 (~0.02 bar) while exchanger fouls.
- **Root cause:** Manual filter bypass left open after prior maintenance.
- **Fixes (correct actions):** Close F-101 bypass valve
- **Avoid (wrong actions):** Leave bypass open
- **Required field action:** `close_bypass`
- **Cascade:** escalates to `reg_fouling` after `45 s`
- **Physics modifiers:** `filterDpAdd=-0.24`, `exchEffDrop=14`, `trayEffMult=0.86`
- **Debrief note:** An open bypass routes unfiltered solids straight into E-102 and H-101 fire tubes.

### `flt_suction_starved` — Pump Suction Starved (CRIT, `P-101`)

- **Visual symptom:** V-104 sight glass near empty; P-101 vibrates harshly.
- **Gauge effect:** Low V-104 level (<20%), erratic P-101 discharge PI-102.
- **Root cause:** Upstream blockage or low inventory drops NPSHa below NPSHr.
- **Fixes (correct actions):** Clean strainer & clear upstream flow
- **Avoid (wrong actions):** Run pump dry at max flow
- **Required field action:** `clean_strainer`
- **Cascade:** escalates to `pmp_cavitation` after `28 s`
- **Physics modifiers:** `circMult=0.42`, `pumpCavitate=true`
- **Debrief note:** Starved pump suction flashes vapor pockets inside the impeller eye.

## Pump, Cooler & Heat-Recovery Loop (`P-101`, `E-101`, `E-102`) <a id="pump_loop"></a>

### `pmp_cavitation` — Glycol Pump P-101 Cavitation (CRIT, `P-101`)

- **Visual symptom:** P-101 shudders violently; erratic lean flow pulses.
- **Gauge effect:** PI-102 swings 22–44 bar; circulation falls 55%.
- **Root cause:** Low NPSHa from plugged strainer, hot TEG, or low V-104 level.
- **Fixes (correct actions):** Clean P-101 suction strainer
- **Avoid (wrong actions):** Raise circulation demand
- **Required field action:** `clean_strainer`
- **Physics modifiers:** `circMult=0.45`, `pumpCavitate=true`
- **Debrief note:** Collapsing cavitation bubbles pit impeller blades and destroy seal faces.

### `pmp_gas_lock` — Pump Gas-Lock (CRIT, `P-101`)

- **Visual symptom:** P-101 motor spins smoothly, yet lean TEG chevrons are stalled.
- **Gauge effect:** PI-102 stuck near suction pressure; dry gas fails spec fast.
- **Root cause:** Trapped gas pocket in P-101 volute prevents liquid pumping.
- **Fixes (correct actions):** Bleed/vent gas-lock at P-101
- **Avoid (wrong actions):** Spin dry pump unvented
- **Required field action:** `vent_gaslock`
- **Physics modifiers:** `pumpZero=true`
- **Debrief note:** Compressible gas trapped in the volute blocks pump discharge check lift.

### `pmp_seal_leak` — Pump Mechanical Seal Leak (CRIT, `P-101`)

- **Visual symptom:** Amber glycol puddle forms beneath P-101 shaft seal.
- **Gauge effect:** V-104 level drifts down; TEG loss climbs.
- **Root cause:** Worn seal face from solids or prior cavitation.
- **Fixes (correct actions):** Contain spill & repair P-101 seal
- **Avoid (wrong actions):** Ignore deck puddle
- **Required field action:** `contain_spill`
- **Cascade:** escalates to `gly_low_inventory` after `40 s`
- **Physics modifiers:** `lossAdd=0.85`, `circMult=0.85`, `spillHazard=true`
- **Debrief note:** Seal leaks waste glycol, create slip hazards, and drain V-104 surge volume.

### `pmp_trip` — Glycol Pump P-101 Trip (CRIT, `P-101`)

- **Visual symptom:** P-101 motor halted; lean TEG pipes completely static.
- **Gauge effect:** PI-102 = 0 bar, 0.0 GPM circulation, sales gas wets immediately.
- **Root cause:** Overload relay or VFD fault tripped P-101 motor.
- **Fixes (correct actions):** Reset / restart P-101 pump
- **Avoid (wrong actions):** Keep H-101 firing at max
- **Required field action:** `reset_pump`
- **Physics modifiers:** `pumpZero=true`
- **Debrief note:** With zero TEG circulation, wet gas passes straight through V-101 untreated.

### `pmp_stroke_wrong` — Pump Stroke / Speed Low (WARN, `P-101`)

- **Visual symptom:** Pump turns slowly; lean circulation under 1.5 gal/lb.
- **Gauge effect:** Low GPM; dry gas moisture climbs past 7 lb/MMscf.
- **Root cause:** Stroke dial left low after maintenance.
- **Fixes (correct actions):** Raise circulation >=2.8 gal/lb
- **Avoid (wrong actions):** Drop circulation lower
- **Physics modifiers:** `circMult=0.46`
- **Debrief note:** At least 2–3 gal TEG/lb water keeps Kremser absorption factor A > 1.

### `pmp_strainer_plug` — Suction Strainer Plugged (CRIT, `P-101`)

- **Visual symptom:** P-101 rattles harshly while V-104 sight glass stays FULL.
- **Gauge effect:** Cavitation alarm & low GPM despite healthy V-104 level.
- **Root cause:** Scale debris choked P-101 basket strainer.
- **Fixes (correct actions):** Clean P-101 suction strainer
- **Avoid (wrong actions):** Add TEG to full V-104
- **Required field action:** `clean_strainer`
- **Physics modifiers:** `circMult=0.48`, `pumpCavitate=true`
- **Debrief note:** Full V-104 level + pump cavitation pinpoints blockage between drum and pump.

### `pmp_check_fail` — Discharge Check Valve Fail (CRIT, `P-101`)

- **Visual symptom:** 55-bar gas/TEG leaks backward through discharge check.
- **Gauge effect:** PI-102 unstable, net GPM drops, flash pressure climbs.
- **Root cause:** Stuck check flapper lets tower pressure blow back toward P-101.
- **Fixes (correct actions):** Inspect/stroke check valve at P-101
- **Avoid (wrong actions):** Stop pump open-header
- **Required field action:** `stroke_valve`
- **Physics modifiers:** `circMult=0.56`, `flashPressAdd=1.5`
- **Debrief note:** Check valve leakage causes forward slip and dangerous reverse backflow on stop.

### `pmp_low_circ` — Low Glycol Circulation (WARN, `P-101`)

- **Visual symptom:** Slow lean chevrons; upper trays lightly wetted.
- **Gauge effect:** Kremser A < 1.0; sales moisture > 8 lb/MMscf.
- **Root cause:** Circulation setpoint undersized for current gas water load.
- **Fixes (correct actions):** Raise circulation >=2.8 gal/lb
- **Avoid (wrong actions):** Lower circulation rate
- **Physics modifiers:** `circMult=0.5`
- **Debrief note:** Low L/G pinches the absorber bottom/middle stages in the Kremser equation.

### `pmp_exch_fouling` — Exchanger E-102 Fouling / Leak (WARN, `E-102`)

- **Visual symptom:** E-102 shell glows hot toward pump; heat recovery slumped.
- **Gauge effect:** Fuel gas jumps +30%, lean TEG hits P-101 hot, purity dips.
- **Root cause:** Fouled channels or internal gasket leak mixes rich into lean TEG.
- **Fixes (correct actions):** Flush/service E-102 exchanger
- **Avoid (wrong actions):** Switch E-101 cooler off
- **Required field action:** `flush_exchanger`
- **Physics modifiers:** `exchEffDrop=38`, `fuelMult=1.32`, `purityPenalty=0.45`
- **Debrief note:** Fouling wastes reboiler fuel and overheats pump suction; leaks contaminate lean TEG.

### `pmp_cooler_fail` — Gas-Glycol Cooler E-101 Fail (WARN, `E-101`)

- **Visual symptom:** E-101 shell hot; warm lean TEG streams into V-101 top.
- **Gauge effect:** Glycol-in temp >60 °C; equilibrium dew point degrades.
- **Root cause:** E-101 trim cooler bypassed or fouled.
- **Fixes (correct actions):** Restore / toggle E-101 cooler ON
- **Avoid (wrong actions):** Switch E-101 off
- **Required field action:** `toggle_cooler`
- **Physics modifiers:** `coolerForcedOff=true`
- **Debrief note:** Hot lean TEG warms V-101 top tray where final gas water equilibrium occurs.

## Instrumentation, Valves & Controls <a id="controls"></a>

### `ctl_lt_drift` — Level Transmitter Drift (LC-102) (WARN, `V-102`)

- **Visual symptom:** Physical V-102 sight glass reads >84% while panel stays ~52%!
- **Gauge effect:** Panel LC-102 disagrees sharply with true vessel level.
- **Root cause:** Plugged impulse leg or zero-shift on DP level transmitter.
- **Fixes (correct actions):** Verify gauge & read V-102 sight glass
- **Avoid (wrong actions):** Trust frozen panel reading
- **Required field action:** `verify_gauge`
- **Physics modifiers:** `driftGaugeTag="LC-102"`, `lossAdd=0.35`
- **Debrief note:** Always cross-check panel level against the local sight glass during upsets.

### `ctl_stuck_valve` — Stuck Control Valve (LCV-102) (CRIT, `LCV-102`)

- **Visual symptom:** LCV-102 valve stem frozen in low position.
- **Gauge effect:** V-102 floods while V-104 surge drum drains.
- **Root cause:** Packing friction seized LCV-102 actuator stem.
- **Fixes (correct actions):** Stroke / free LCV-102 valve
- **Avoid (wrong actions):** Speed up P-101
- **Required field action:** `stroke_valve`
- **Physics modifiers:** `circMult=0.58`
- **Debrief note:** Stroking a binding valve frees stem travel and restores level balance.

### `ctl_frozen_gauge` — Frozen Panel Gauge (TI-104) (WARN, `H-101`)

- **Visual symptom:** H-101 burner roars abnormally while TI-104 panel stays locked at 198°C!
- **Gauge effect:** TI-104 frozen while true bath drifts past 206 °C.
- **Root cause:** Seized transmitter card masks dangerous overheating.
- **Fixes (correct actions):** Verify local TI-104 gauge in field
- **Avoid (wrong actions):** Assume 198°C is real
- **Required field action:** `verify_gauge`
- **Physics modifiers:** `frozenGaugeTag="TI-104"`, `reboilerDeltaC=9`, `purityPenalty=0.35`
- **Debrief note:** Compare fuel gas, still overhead temp, and field dial to catch frozen transmitters.

### `ctl_false_alarm` — False Instrument Alarm (PDI-101) (WARN, `F-101`)

- **Visual symptom:** PDI-101 alarm lamp lit, yet F-101 flow & V-104 level are steady.
- **Gauge effect:** Panel shows high ΔP alarm despite clean field differential.
- **Root cause:** Chattering ΔP switch triggers nuisance alarm.
- **Fixes (correct actions):** Verify PDI-101 gauge locally
- **Avoid (wrong actions):** Emergency shutdown plant
- **Required field action:** `verify_gauge`
- **Physics modifiers:** `falseAlarmTag="PDI-101"`
- **Debrief note:** Verify single isolated alarms locally before taking disruptive actions.

### `ctl_pc_fail` — Failed Pressure Controller (PC-102) (CRIT, `V-102`)

- **Visual symptom:** PCV-102 hunts erratically; FL-101 flare pulses.
- **Gauge effect:** V-102 pressure swings high (>7.5 bar).
- **Root cause:** Failed transducer or PID controller on flash drum.
- **Fixes (correct actions):** Stroke/stabilize PCV-102
- **Avoid (wrong actions):** Ignore pressure swings
- **Required field action:** `stroke_valve`
- **Physics modifiers:** `flashPressAdd=4.1`, `flareSurge=true`
- **Debrief note:** Stabilizing PCV-102 prevents flash overpressure and downstream foaming.

### `ctl_wrong_sp` — Wrong Reboiler / Circ Setpoint (WARN, `H-101`)

- **Visual symptom:** H-101 flame weak; lean TEG under-concentrated.
- **Gauge effect:** TI-104 holds wrong 182 °C setpoint; dry gas >8 lb/MMscf.
- **Root cause:** Prior shift left reboiler setpoint too low after turndown.
- **Fixes (correct actions):** Restore H-101 >=195°C & circ >=2.8
- **Avoid (wrong actions):** Leave H-101 at 182°C
- **Physics modifiers:** `reboilerDeltaC=-16`, `purityPenalty=1.1`
- **Debrief note:** Reboiler temp below 188 °C leaves too much water in lean TEG.

### `ctl_sight_fouled` — Sight Glass Fouled (WARN, `V-104`)

- **Visual symptom:** V-104 sight glass coated dark opaque tar, hiding level.
- **Gauge effect:** Visual level ambiguous; contamination likely.
- **Root cause:** Degraded glycol and heavy oil stained gauge glass interior.
- **Fixes (correct actions):** Flush / clean V-104 sight glass
- **Avoid (wrong actions):** Drain drum blindly
- **Required field action:** `clean_sightglass`
- **Physics modifiers:** `purityPenalty=0.25`
- **Debrief note:** Blowing down sight glasses restores physical level verification.

## Feed Gas Upsets <a id="gas_upset"></a>

### `gas_hot_inlet` — Inlet Gas Hotter Than Design (CRIT, `V-101`)

- **Visual symptom:** Hot wet gas line shudders into V-101; warm vapor haze rises.
- **Gauge effect:** TI-101 > 50 °C; inlet water load jumps; sales gas >9 lb.
- **Root cause:** Upstream gas aftercooler failed, overheating feed gas.
- **Fixes (correct actions):** Keep E-101 ON & raise circ >=3.8 + strip/trays
- **Avoid (wrong actions):** Turn E-101 cooler off
- **Physics modifiers:** `inletTempDeltaC=20`, `inletWaterMult=1.45`
- **Debrief note:** Every +10 °C in saturated feed gas roughly doubles incoming water vapor load.

### `gas_water_rise` — Sudden Inlet Water Spike (CRIT, `V-101`)

- **Visual symptom:** Dense wet-gas chevrons enter V-101; rich TEG darkens.
- **Gauge effect:** Water load jumps to ~75 lb/MMscf; H-101 duty climbs.
- **Root cause:** Well water breakthrough increases saturated moisture feed.
- **Fixes (correct actions):** Raise circ >=3.6 gal/lb & H-101 >=198°C
- **Avoid (wrong actions):** Lower circulation rate
- **Physics modifiers:** `inletWaterMult=1.65`
- **Debrief note:** Higher water load requires higher GPM (gal/lb × lb/hr) and stronger boil-up.

### `gas_wet_slug` — Wet Gas Slug Arrival (CRIT, `V-101`)

- **Visual symptom:** V-101 boot surges; V-102 flash level shoots >84%.
- **Gauge effect:** High V-102 level, ΔP bump, dry gas spike.
- **Root cause:** Pipeline pigging or slug dumped free water into V-101.
- **Fixes (correct actions):** Drain V-101 scrubber boot quickly
- **Avoid (wrong actions):** Shut off P-101 pump
- **Required field action:** `drain_boot`
- **Physics modifiers:** `inletWaterMult=1.65`, `carryoverAdd=3.6`, `lossAdd=0.65`
- **Debrief note:** Liquid slugs must be dumped at the inlet boot before flooding the TEG loop.

### `gas_sour_h2s` — Sour Gas Breakthrough (H2S) (CRIT, `V-102`)

- **Visual symptom:** Toxic yellow H2S warning plume near V-102 & FL-101.
- **Gauge effect:** AT-102 H2S > 25 ppm alarm; TEG pH drops corrosive.
- **Root cause:** Sour well tied into header flashes toxic H2S at V-102 & still.
- **Fixes (correct actions):** Apply PPE safety check & verify flare
- **Avoid (wrong actions):** Vent sour gas without PPE
- **Required field action:** `apply_ppe_lockout`
- **Cascade:** escalates to `gly_low_ph` after `42 s`
- **Physics modifiers:** `sourH2s=true`, `purityPenalty=0.3`
- **Debrief note:** H2S dissolves in rich TEG and concentrates in flash/still vents—requires SCBA PPE & flaring.

### `gas_comp_oil` — Compressor Oil Carryover (WARN, `V-101`)

- **Visual symptom:** Oily film coats V-101 lower trays & darkens V-102 glass.
- **Gauge effect:** Rising ΔP and rapid onset of contactor foaming.
- **Root cause:** Upstream compressor blow-by injects synthetic lube oil.
- **Fixes (correct actions):** Replace F-101 carbon bed & drain scrubber
- **Avoid (wrong actions):** Ignore rising ΔP
- **Required field action:** `replace_filter`
- **Cascade:** escalates to `abs_foaming` after `34 s`
- **Physics modifiers:** `trayEffMult=0.66`, `filterDpAdd=0.65`, `lossAdd=0.6`
- **Debrief note:** Compressor lube oil stabilizes foam in TEG and exhausts activated carbon.

### `gas_prod_surge` — Production Surge (+50% Flow) (CRIT, `V-101`)

- **Visual symptom:** High-speed gas chevrons race up V-101; trays churn.
- **Gauge effect:** Gas flow +50%; ΔP & sales water climb sharply.
- **Root cause:** Extra wells opened without advance plant notice.
- **Fixes (correct actions):** Raise circ >=3.3 & ensure >=7 trays
- **Avoid (wrong actions):** Lower tower pressure
- **Physics modifiers:** `gasFlowMult=1.5`, `absorberDpAdd=0.45`, `trayEffMult=0.78`
- **Debrief note:** Higher gas throughput requires proportional GPM and stages to stay on spec.

### `gas_press_drop` — Upstream Pressure Drop (CRIT, `V-101`)

- **Visual symptom:** High-volume gas races through V-101 trays.
- **Gauge effect:** PI-101 drops to ~29 bar; tower nears flooding & wets up.
- **Root cause:** Upstream compressor trip drops contactor pressure.
- **Fixes (correct actions):** Trim gas <=40 MMscfd & raise circ >=3.4
- **Avoid (wrong actions):** Push max gas at 29 bar
- **Physics modifiers:** `pressureDeltaBar=-26`, `trayEffMult=0.7`, `absorberDpAdd=0.45`
- **Debrief note:** Lower pressure boosts gas velocity and nearly doubles saturated water/MMscf.

## Process Safety & Environmental <a id="safety"></a>

### `saf_psv_lift` — PSV Relief Valve Lifting (CRIT, `FL-101`)

- **Visual symptom:** FL-101 flare roars tall bright orange; relief vapor surges.
- **Gauge effect:** High vessel pressure alarm; PSV venting to flare.
- **Root cause:** Blocked outlet or stuck control valve lifted safety relief.
- **Fixes (correct actions):** Verify PSV reseated & relieve pressure
- **Avoid (wrong actions):** Clamp PSV shut
- **Required field action:** `verify_psv`
- **Physics modifiers:** `pressureDeltaBar=22`, `flareSurge=true`, `lossAdd=0.4`
- **Debrief note:** Never gag a lifting PSV—remove the overpressure source so it reseats.

### `saf_flare_op` — Flare / Vent Over-Pressure (CRIT, `FL-101`)

- **Visual symptom:** Massive smoky flame towers above FL-101 stack.
- **Gauge effect:** High flare load, V-102 backpressure climbing.
- **Root cause:** Gas blow-by overloads flare header backpressure.
- **Fixes (correct actions):** Stroke PCV-102 / check LCV-101 blow-by
- **Avoid (wrong actions):** Block flare root valve
- **Required field action:** `stroke_valve`
- **Physics modifiers:** `flareSurge=true`, `flashPressAdd=2.5`
- **Debrief note:** Excess flare backpressure blocks V-102 degassing and threatens flame stability.

### `saf_btex` — BTEX Emission Limit Exceeded (CRIT, `V-103`)

- **Visual symptom:** Hazy yellowish vapor plume vents off V-103 still top.
- **Gauge effect:** BTEX > 25 lb/day regulatory ceiling!
- **Root cause:** Excess TEG circulation absorbs aromatic BTEX and vents it at V-103.
- **Fixes (correct actions):** Trim circulation <=3.2 gal/lb
- **Avoid (wrong actions):** Over-pump glycol at 6 gal/lb
- **Physics modifiers:** `btexHigh=true`
- **Debrief note:** BTEX absorption scales linearly with glycol GPM; keep circulation lean and flash hot.

### `saf_reboiler_fire` — Fire at Reboiler H-101 (CRIT, `H-101`)

- **Visual symptom:** External flames & black smoke erupt around H-101 burner box!
- **Gauge effect:** CRITICAL FIRE ALARM; ESD fuel trip & fire safety required!
- **Root cause:** Leaking fuel flange or spilled glycol ignited on H-101 fire box.
- **Fixes (correct actions):** Apply ESD / safety lockout immediately
- **Avoid (wrong actions):** Leave burner firing
- **Required field action:** `apply_ppe_lockout`
- **Physics modifiers:** `reboilerFire=true`, `reboilerDeltaC=14`, `burnerOut=true`
- **Debrief note:** External fired-equipment fires require immediate ESD fuel isolation and lockout.

### `saf_gas_leak` — Hydrocarbon Gas Leak Near Skid (CRIT, `FL-101`)

- **Visual symptom:** Translucent vapor jets from flange near flash piping.
- **Gauge effect:** LEL gas detector alarm active; ignition risk near H-101!
- **Root cause:** Failed flange gasket or tubing fitting leaking methane.
- **Fixes (correct actions):** Run leak sniffer & isolate leaking flange
- **Avoid (wrong actions):** Ignore LEL alarm near burner
- **Required field action:** `leak_sniffer`
- **Physics modifiers:** `gasLeak=true`, `pressureDeltaBar=-6`
- **Debrief note:** Flammable gas leaks near direct-fired heaters demand immediate pinpointing and isolation.

### `saf_spill` — Glycol Spill & Containment Issue (WARN, `P-101`)

- **Visual symptom:** Golden-brown liquid slick spreads across skid deck.
- **Gauge effect:** V-104 level falling; environmental containment alarm.
- **Root cause:** Open drain or seal leak spilled TEG onto pad.
- **Fixes (correct actions):** Contain & clean spill on deck
- **Avoid (wrong actions):** Wash spill to storm drain
- **Required field action:** `contain_spill`
- **Physics modifiers:** `spillHazard=true`, `lossAdd=0.7`
- **Debrief note:** TEG spills require containment and source isolation rather than washdown.

### `saf_hot_ppe` — Hot-Surface / PPE Violation (WARN, `H-101`)

- **Visual symptom:** Missing insulation blanket on 200 °C H-101 head; caution marker.
- **Gauge effect:** Safety compliance flag active until PPE & lockout verified.
- **Root cause:** Missing thermal shield or sampling 200 °C TEG without thermal PPE.
- **Fixes (correct actions):** Verify thermal PPE & lockout at H-101
- **Avoid (wrong actions):** Sample 200°C TEG bare-handed
- **Required field action:** `apply_ppe_lockout`
- **Physics modifiers:** `fuelMult=1.08`
- **Debrief note:** 200 °C glycol causes instant severe burns; thermal PPE and insulation are mandatory.

## Human Factors & Operations <a id="operations"></a>

### `ops_bad_startup` — Wrong Startup Sequence (CRIT, `P-101`)

- **Visual symptom:** H-101 fires hot while P-101 pump is dead and wet gas flows!
- **Gauge effect:** TI-104 spikes >204 °C with zero circulation & wet gas.
- **Root cause:** Operator fired burner and opened gas before priming P-101 pump.
- **Fixes (correct actions):** Reset/start P-101 pump first
- **Avoid (wrong actions):** Crank H-101 with pump off
- **Required field action:** `reset_pump`
- **Physics modifiers:** `pumpZero=true`, `reboilerDeltaC=10`
- **Debrief note:** Correct startup: establish surge level -> circulate TEG -> warm reboiler -> feed gas.

### `ops_valve_left` — Isolation Valve Left Closed (CRIT, `F-101`)

- **Visual symptom:** Manual block valve shut ahead of F-101; flow stalled.
- **Gauge effect:** Massive ΔP spike & low loop GPM right after shift handover.
- **Root cause:** Maintenance isolation valve left shut before plant restart.
- **Fixes (correct actions):** Stroke/open left-closed valve
- **Avoid (wrong actions):** Deadhead pump against valve
- **Required field action:** `stroke_valve`
- **Physics modifiers:** `circMult=0.25`, `filterDpAdd=1.5`
- **Debrief note:** Pre-start line walks prevent deadheading pumps against closed isolation valves.

### `ops_wrong_chem` — Wrong Chemical Added (CRIT, `V-104`)

- **Visual symptom:** Violent soapy froth fills V-101 & V-102 after wrong drum dosed.
- **Gauge effect:** Severe foaming ΔP & high glycol loss.
- **Root cause:** Surfactant detergent poured into V-104 instead of TEG/buffer.
- **Fixes (correct actions):** Add antifoam & bleed dirty stock
- **Avoid (wrong actions):** Add more unknown chemical
- **Required field action:** `add_antifoam`
- **Cascade:** escalates to `abs_foaming` after `25 s`
- **Physics modifiers:** `trayEffMult=0.52`, `lossAdd=1.4`, `purityPenalty=0.6`
- **Debrief note:** Incompatible surfactants destroy tray surface tension immediately.

### `ops_skipped_insp` — Skipped Shift Inspection (WARN, `F-101`)

- **Visual symptom:** Stacked minor symptoms: high F-101 ΔP, low glass, warm E-101.
- **Gauge effect:** Combined drift pushes sales gas past 7 lb/MMscf.
- **Root cause:** Skipped field round let filter cake and exchanger fouling stack.
- **Fixes (correct actions):** Replace dirty F-101 cartridge & inspect
- **Avoid (wrong actions):** Ignore field gauges
- **Required field action:** `replace_filter`
- **Cascade:** escalates to `flt_plugging` after `40 s`
- **Physics modifiers:** `filterDpAdd=0.95`, `exchEffDrop=14`, `circMult=0.78`
- **Debrief note:** Routine skid rounds catch creeping ΔP long before emergency shutdowns.

### `ops_bad_sample` — Incorrect Glycol Sampling (WARN, `V-104`)

- **Visual symptom:** Dead-leg sample bomb unpurged; hidden weak 97.6% TEG purity.
- **Gauge effect:** False confidence while sales gas runs wet; true sample shows weak TEG.
- **Root cause:** Water condensate in unpurged sample valve masked poor purity.
- **Fixes (correct actions):** Take purged TEG sample at V-104
- **Avoid (wrong actions):** Trust unpurged sample
- **Required field action:** `sample_teg`
- **Physics modifiers:** `purityPenalty=0.9`, `reboilerDeltaC=-12`
- **Debrief note:** Always flush sample lines 3x volume and cool hot TEG before density/refractometer tests.
