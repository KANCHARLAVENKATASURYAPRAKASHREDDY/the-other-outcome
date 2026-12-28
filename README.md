# THE OTHER OUTCOME

> *"What is reality when nobody is watching?"*

An interactive, scientifically grounded, first-person 3D educational game exploring four foundational quantum mechanics experiments and interpretations — built with **Three.js**, **TypeScript**, **Vite**, **Vanilla CSS**, **Web Audio API**, and local **Web Speech API** narration.

> **Made using Gemini** — designed, coded, tested, and polished with **Google Gemini** in Antigravity.

---

## Included Experiences

Strictly four complete, independently launchable experiences (no unfinished placeholder chapters):

1. **01 — The Unopened Box** *(Schrödinger's Cat, 1935)*
   A warm 1930s Vienna study with rain-streaked glass, pendulum clock, chalkboards, vintage Geiger detector, blown-glass simulated radioactive atom, and an 11-step interactive sequence. Uses exact exponential half-life probability ($P(\text{decay}) = 1 - 2^{-t/T_{1/2}}$) with deterministic `mulberry32` sealed-box immutability so reopening the same box always returns the identical result. Includes a clear thought-experiment framing (never performed on a real cat) and non-graphic woodcut symbolic plates.
2. **02 — The Other Outcome** *(Many-Worlds Interpretation, Everett 1957)*
   Returns to your exact sealed-box moment from Chapter 01, then reveals two mirrored, physically consistent 1930s studies across a frosted glass threshold with a sculptural brass branching tree weighted by Born probabilities ($|\alpha|^2, |\beta|^2$). Lets you step into **Branch A** and **Branch B** separately as an explicitly labeled educational visualization where each observer remembers only their own outcome. Ends with: *"If every version of you remembers only one outcome, how could you ever know that another version exists?"*
3. **03 — The Moment of Measurement** *(Copenhagen Interpretation, Bohr & Heisenberg tradition)*
   An early-20th-century apparatus bench with a rotatable Bloch armillary sphere, Stern–Gerlach-inspired analyzer ring, analog Born-rule probability meters, and vacuum-tube counter console. Prepare states, choose bases (`Z`, `X`, `Y`, or arbitrary `γ`), observe definite outcomes, verify 100% same-basis repeatability, switch to complementary bases, revisit your exact saved Chapter 01 outcome, and open a direct side-by-side **Copenhagen vs. Many-Worlds** comparison modal.
4. **04 — The Disappearing Pattern** *(Single-Electron Double-Slit Experiment)*
   A modern precision electron-optics bench featuring a ceramic-ringed 601 eV cathode emitter, animated mechanical slit shutters, retracting copper which-path detector coils, a toggleable display monitor, live phosphor detection screen, digital counter, and Duality Wall Board. Every impact dot is genuinely sampled via inverse-transform CDF sampling from the exact cylindrical-wavefront equation in `src/physics/doubleSlit.ts` across all six scenarios:
   - **A** — Single Slit diffraction baseline
   - **B** — Both Slits Open (coherent interference buildup)
   - **C** — Which-Path Measurement (detector ON, monitor ON)
   - **D** — Recording Without Watching (monitor **OFF**, detector stays coupled → interference remains absent while hits silently log)
   - **E** — Watching Without Path Detection (detector removed → interference returns)
   - **F** — Partial Measurement (continuous distinguishability $D \in [0,1]$ obeying $V^2 + D^2 = 1$)

---

## Screenshots

| Intro Hub (Open Notebook Menu) | 01 — The Unopened Box |
|---|---|
| ![Intro Hub](screenshots/phase1_intro_desktop.png) | ![Schrödinger's Cat outcome](screenshots/ch1_desktop_outcome.png) |

| 02 — The Other Outcome (Many-Worlds) | 03 — The Moment of Measurement (Copenhagen) |
|---|---|
| ![Many-Worlds dual branch view](screenshots/ch2_desktop_split.png) | ![Copenhagen collapsed state](screenshots/ch3_desktop_collapsed.png) |

| 04 — Double-Slit Optical Bench (Scenario B) | 04 — Live Interference Fringes |
|---|---|
| ![Double-Slit Scenario B bench](screenshots/ch4_desktop_bench_b.png) | ![Double-Slit phosphor interference pattern](screenshots/ch4_desktop_screen_b.png) |

| 04 — Scenario D (Monitor OFF, Coil Active) | Mobile View (`390×844`) |
|---|---|
| ![Double-Slit Scenario D monitor off](screenshots/ch4_desktop_monitor_off_d.png) | ![Double-Slit mobile layout](screenshots/ch4_mobile_bench.png) |

---

## Key Features

- **Pure Physics Layer (`src/physics/`):** Strictly decoupled from Three.js, DOM, and UI (`decay.ts`, `quantumState.ts`, `doubleSlit.ts`, `interpretations.ts`, `references.ts`, `resultsDb.ts`).
- **First-Person & Accessible Controls:** WASD movement, Pointer Lock + click-and-drag fallback, mobile touch virtual thumbstick/look pad, and **Seated Mode** viewpoint stations.
- **Dynamic First-Person Narration:** 58 canonical dialogue events with local Web Speech API voice synthesis, synchronized subtitles, anti-overlap/anti-repeat queueing, pause/replay/mute/speed controls, and timed-subtitle fallback when no system voices are available.
- **Collapsible Live Educational Notebook:** Dynamic plain-language explanations, live SVG diagrams (`intro-map`, `decay-curve`, `branch-tree`, `bloch-born`, `double-slit-pdf`, `cat-revisit`), live readings, equations, **Go Deeper** expansions, and 24 verified academic citations.
- **100% Offline Static Assets:** Procedural PBR `CanvasTexture` materials, synthesized Web Audio foley/ambience, bundled `@fontsource` fonts (`Cormorant Garamond`, `Inter`, `JetBrains Mono`), `localStorage` persistence — zero paid APIs, zero external CDNs, zero API keys, and no Service Worker.
- **Graphics Presets:** `Low`, `Medium`, `High`, and `Auto` tuned for integrated graphics (Intel Iris Xe) and mobile devices.

---

## Scientific Integrity

This project explicitly distinguishes between **experimentally established phenomena**, **mathematical predictions**, **thought experiments**, **interpretations**, **educational visualizations**, and **unresolved scientific questions**. It rejects claims that human consciousness or eyesight causes wave function collapse, that Many-Worlds has been experimentally confirmed, that human decisions magically spawn universes, or that inter-branch communication/travel is possible.

---

## Running Locally

```bash
npm install
npm run dev       # Development server
npm test          # Vitest physics & persistence suite (35 tests)
npm run build     # TypeScript check + production static bundle (dist/)
npm run preview   # Preview production build locally
```

---

## Attribution

**Made using Gemini** (Google Gemini via Antigravity).
