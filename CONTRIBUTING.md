# Contributing to TEG Rig Operator

Thank you for helping improve **TEG Rig Operator**! This is an educational 3D triethylene glycol (TEG) gas dehydration simulator designed to run fast, cleanly, and offline in desktop and mobile browsers.

## Ways to Contribute

- Report simulation bugs, inaccurate gas-processing behavior, or visual/layout issues using the [Bug Report](.github/ISSUE_TEMPLATE/bug_report.yml) template.
- Propose new faults, missions, physics calibrations, or classroom features using the [Feature Request](.github/ISSUE_TEMPLATE/feature_request.yml) template.
- Improve documentation, especially [`docs/PHYSICS.md`](docs/PHYSICS.md) and [`docs/FAULTS.md`](docs/FAULTS.md).
- Submit focused pull requests for UI, 3D scene, physics, or offline PWA improvements.

## Local Development Setup

```bash
npm install
npm run dev
```

The dev server starts on `http://localhost:3000`.

### Checks Before Opening a Pull Request

Run all three checks and ensure they pass:

```bash
npm run lint                                # TypeScript type check (tsc --noEmit)
npm run build                               # Vite production + PWA service worker build
npx tsx --test src/tegSimulation.test.ts    # Simulation, fault & exam unit tests
```

## Architecture & Module Guidelines

- **`index.html`** — Keep minimal: semantic shell, SVG icon sprite, PWA meta tags, and module entry points.
- **`css/style.css`** — Keep all visual styling here. **Color palette rule:** do not introduce indigo, violet, or purple hues anywhere in the UI or 3D scene.
- **`js/config.js`** — Centralize instructor-editable defaults, operating limits, palette constants, equipment metadata, stream routes, ranks, missions, and field actions.
- **`js/faults.js`** — Keep fault definitions self-contained with accurate visual cues, gauge signatures, root causes, correct/wrong actions, optional cascades, and physics modifiers.
- **`js/physics.js`** — Keep pure and deterministic (no DOM or Three.js imports). Document every new equation, constant, and unit in [`docs/PHYSICS.md`](docs/PHYSICS.md).
- **`js/scene.js`** — Encapsulate Three.js WebGL geometry, shaders, animations, camera presets, and raycasting.
- **`js/ui.js`** — Encapsulate DOM rendering, drawers, modals, Web Audio synthesis, and PWA install controls.
- **`js/main.js`** — Wire shared state, module controllers, and the `requestAnimationFrame` loop.

### Keeping `src/tegSimulation.ts` and `docs/FAULTS.md` in Sync

If you change equations, limits, or faults in `js/physics.js` or `js/faults.js`, update the corresponding TypeScript mirror in `src/tegSimulation.ts` and unit tests in `src/tegSimulation.test.ts`, and regenerate `docs/FAULTS.md` so documentation never drifts from code.

## Coding Standards

- Prefer clear, small functions with JSDoc comments explaining parameters, return values, and engineering units.
- Preserve **offline PWA support**: avoid adding uncached external runtime dependencies.
- Never commit API keys, secrets, credentials, or fabricated metrics/data.
- Respect the landscape-first mobile layout (`640×360` up to `1920×1080`) with safe-area insets.

## Pull Request Process

1. Fork the repository and create a branch from `main` (e.g., `fix/filter-dp-alarm` or `docs/physics-units`).
2. Keep pull requests small and focused on one logical change.
3. Describe **what** changed, **why**, and **how you verified it** (tests run, screenshots if UI changed).
4. Ensure all checks listed above pass with zero errors.
