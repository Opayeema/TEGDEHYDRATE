# TEG Dehydration Unit Simulator

A free, browser-based 3D training game for petroleum and gas processing students. Learn how a triethylene glycol (TEG) gas dehydration unit works by watching it run, changing its settings, and fixing it when it breaks.

**Live demo:** https://dehydrationunitt.vercel.app/

> Best played on a phone held in landscape, or on a laptop. Works offline after the first load.

## Why I built this

Most students meet the glycol dehydration unit only as a flat diagram in a textbook. Commercial process simulators cost thousands of dollars and need powerful computers. This project is a free alternative that runs in any modern browser, including on low-end phones.

## What you can do

- **See inside the contactor tower**, tray by tray, and watch the glycol absorb water from the gas
- **Change the plant**: number of trays, glycol circulation rate, reboiler temperature, gas flow, contactor temperature and pressure
- **Watch the whole loop in 3D**: wet gas, dry gas, rich TEG, lean TEG, vent gas and flue gas, each with its own flow animation
- **Face real operating problems**, such as foaming, flooding, pump cavitation, contaminated glycol and burner flame-out, then fix them using the controls
- **Take a no-hints exam mode**, where you diagnose faults using only gauges, alarms and field checks
- **Progress from beginner to expert** through missions and ranks

## The process (how the unit works)

1. Wet gas enters the bottom of the absorber (contactor) and rises through trays or packing.
2. Lean TEG flows down from the top and absorbs water from the gas.
3. Dry gas leaves the top through the gas-glycol cooler.
4. Rich TEG leaves the bottom, goes to the flash tank, then through a filter and the lean-rich exchanger.
5. In the reboiler and still column, the water is boiled off and the TEG is regenerated.
6. A glycol pump sends lean TEG back to the absorber and the loop repeats.

## Run it locally

The app is a single HTML file with no build step.

1. Download or clone this repository.
2. Open `index.html` in a browser.

```bash
git clone https://github.com/Opayeema/TEGDEHYDRATE.git
cd TEGDEHYDRATE
```

## Tech

- HTML, CSS and JavaScript in a single file
- Three.js for the 3D scene
- Hosted on Vercel

## Roadmap

- More faults and better physics models
- Lecturer guide for classroom use
- More gas processing units: amine sweetening, three-phase separator, compressor station
- Performance improvements for low-end phones

## Contributing

Issues and pull requests are welcome. If you are a student or lecturer and something is confusing or technically wrong, please open an issue. Corrections from process engineers are especially appreciated.

## Disclaimer

This is an educational tool. The physics are simplified and the numbers are not suitable for real plant design or operation.

## License

Released under the [MIT License](LICENSE).

## Author

Built by **Buraimoh Josiah**, Petroleum Engineering, University of Ibadan.
[LinkedIn](https://www.linkedin.com/in/josiah-buraimoh-8baa77400)
