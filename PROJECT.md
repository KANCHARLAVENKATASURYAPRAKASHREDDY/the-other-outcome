# Project: THE OTHER OUTCOME

> *"What is reality when nobody is watching?"*

A first-person, scientifically accurate, offline-capable 3D educational quantum mechanics game built in `/home/antigravity/the-other-outcome` using Three.js, TypeScript, Vite (pure static build — NO Service Worker), Vanilla CSS, Web Audio API, and local Web Speech API.

Authoritative sources:
- `/home/antigravity/.agents/teamwork/ORIGINAL_REQUEST.md`
- `/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/1c2e65e8-dc6a-45ad-a8f7-e9f5b9e0b519/implementation_plan.md`

## Code Layout
```
/home/antigravity/the-other-outcome/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts (optional or in vite.config.ts)
├── PROGRESS.md
├── PROJECT.md
├── public/
│   ├── manifest.webmanifest (no Service Worker)
│   └── favicon.svg
├── src/
│   ├── main.ts
│   ├── styles/
│   │   └── main.css
│   ├── physics/          # Pure scientific engine (ZERO Three.js/DOM imports)
│   │   ├── decay.ts
│   │   ├── quantumState.ts
│   │   ├── doubleSlit.ts
│   │   ├── interpretations.ts
│   │   ├── references.ts
│   │   └── resultsDb.ts
│   ├── core/             # 3D engine & cross-cutting systems
│   │   ├── types.ts
│   │   ├── textures.ts
│   │   ├── firstPersonController.ts
│   │   ├── interactionManager.ts
│   │   ├── narrationManager.ts
│   │   ├── dialogueSystem.ts
│   │   ├── audioManager.ts
│   │   ├── graphicsManager.ts
│   │   ├── saveStore.ts
│   │   ├── chapterManager.ts
│   │   ├── gameApp.ts
│   │   └── roomHelpers.ts
│   ├── chapters/         # 4 playable chapters + cinematic intro hub ONLY
│   │   ├── IntroHub.ts
│   │   ├── Ch1Schrodinger.ts
│   │   ├── Ch2ManyWorlds.ts
│   │   ├── Ch3Copenhagen.ts
│   │   └── Ch4DoubleSlit.ts
│   └── ui/               # Vanilla DOM/CSS UI & SVG live diagrams
│       ├── notebook.ts
│       ├── diagrams.ts
│       ├── hud.ts
│       ├── mobileControls.ts
│       ├── settingsModal.ts
│       └── comparisonOverlay.ts
├── tests/
│   ├── physics/
│   │   ├── decay.test.ts
│   │   ├── quantumState.test.ts
│   │   ├── doubleSlit.test.ts
│   │   └── resultsDb.test.ts
│   └── e2e/              # Browser verification scripts & captured screenshots (in Phase 6)
└── screenshots/          # Captured desktop & mobile PNGs (created in Phase 6)
```

## Milestones
| # | Phase / Name | Scope | Dependencies | Status |
|---|--------------|-------|-------------|--------|
| 0 | Survey | Environment/tooling check, physics/citations spec, UX/architecture/interface contracts | none | DONE |
| 1 | Phase 1: Core Engine & Intro Hub | P1-A/1B + P1 Iter 2 fixes + Findings 1 & 2 fixed & verified (Finding 3 360px touch deferred to P6) | M0 | DONE |
| 2 | Phase 2: Ch 01 — The Unopened Box | Schrödinger's Cat (1935) 1930s study, 11-step sequence, seeded immutable outcome (`auditor_p2_ch1_1` CLEAN; mobile `--z-touch: 8` blocker fixed & verified by `reviewer_p3_ch2_1`) | M1 | DONE |
| 3 | Phase 3: Ch 02 — The Other Outcome | Many-Worlds (Everett 1957), identical moment from Ch 01, dual-branch laboratory reveal, Branch A/B replay, branching tree, disclaimers & exact ending question (`auditor_p3_ch2_1` CLEAN; `reviewer_p3_ch2_1` APPROVE) | M2 | DONE |
| 4 | Phase 4: Ch 03 — The Moment of Measurement | Copenhagen (Bohr/Heisenberg), early-20th-c lab, 8-step loop (Z/X/Y/γ basis), Born rule, collapse visualization, Ch 01 revisit, Copenhagen vs Many-Worlds comparison | M3 | IN_PROGRESS (`worker_p4_ch3_1`) |
| 5 | Phase 5: Ch 04 — The Disappearing Pattern | Modern optical lab, single-electron bench, real CDF-sampled hits, Scenarios A–F (single slit, both, which-path, recording w/o watching, watching w/o detection, partial D slider) | M4 | PLANNED |
| 6 | Phase 6: Final QA, Browser E2E, Polish | Full unit/build/typecheck, Python Playwright SwiftShader desktop (1280×720) & mobile (390×844) E2E testing across all 4 chapters, screenshots, FPS/perf checks, polish, independent Victory verification | M5 | PLANNED |

## Authoritative Step 0 Specifications (Cross-Checked: F-01–F-44, zero unassigned features)
1. **Environment & Tooling**: `/home/antigravity/.agents/teamwork/teamwork_preview_explorer_env_1/handoff.md`
   - Node `v22.23.5`, npm `12.2.2`, Python `3.12.16`, Python `playwright 1.65.2` + `/opt/ms-playwright/chromium-1255` + ANGLE SwiftShader Vulkan WebGL2 verified live (`maxTextureSize: 8192`).
   - Do **NOT** install npm `playwright` (reuse pre-installed Python `playwright`).
   - `speechSynthesis.getVoices().length === 0` in headless Linux → word-rate subtitle fallback required.
   - Bundle offline `@fontsource/cormorant-garamond`, `@fontsource/inter`, `@fontsource/jetbrains-mono` + `'Liberation Serif'/'Sans'/'Mono'` before `DejaVu` fallbacks.
   - Recommended versions: `three@^0.188.0`, `@types/three@^0.188.0`, `typescript@^5.9.3`, `vite@^7.3.8` or `^8.4.6` (smoke-tested in P1-A), `vitest@^5.1.2`.
2. **Physics, Epistemology, References & Forbidden Claims**: `/home/antigravity/.agents/teamwork/teamwork_preview_spec_miner_physics_1/handoff.md`
   - Exact equations, verified Node test vectors, 6 exact Section 10 epistemological labels, 6 verified citations per chapter (with Bach et al. 2013 `Sy-Hwang Liou` correction, Schlosshauer 2005/Oct 2004 note, Sakurai 2020/2021 note), and 18-item Forbidden Claims Checklist.
   - Ch 04 defaults: `λ_e = 50.0 pm` (~601.3 eV), `a = 50 nm`, `d = 250 nm (d/a=5)`, `L = 0.50 m`, `xHalf = 0.75 mm`, `256` bins, Taylor `sinc(0)` guard, signed `2V Re(ψ₁*ψ₂)`, even-`N` peak-finder caveat, envelope-normalized visibility.
3. **Feature Inventory (F-01–F-44), TypeScript Contracts, WCAG Palette, ID Registry & Dialogue Map**: `/home/antigravity/.agents/teamwork/teamwork_preview_spec_miner_ux_arch_1/handoff.md`
   - All 44 features mapped to M1–M6 with zero unassigned features.
   - Strict boundary: `src/physics/*` has ZERO Three.js/DOM imports.
   - WCAG fix: `#b08a47` ONLY on dark surfaces; use `--brass-ink: #7a5c28` (5.19:1), `--brass-deep: #6d4f1d` (6.31:1), `--brass-line: #9e8152` (3.08:1) on parchment.
   - 206 unique deterministic DOM / `obj-*` IDs, 58 unique first-person dialogue events, pure static Vite build (**NO Service Worker**).

## Feature Inventory Cross-Check
- M1 (Phase 1): F-01–F-20, F-37–F-44 (foundation, controls, audio, narration, notebook, IntroHub, design tokens, SEO, build/test)
- M2 (Phase 2): F-21–F-25 (Ch 01 Schrödinger's Cat, 11-step sequence, seeded immutable outcome)
- M3 (Phase 3): F-26–F-30 (Ch 02 Many-Worlds, dual-branch lab, Branch A/B replay, disclaimers, ending question)
- M4 (Phase 4): F-31–F-34 (Ch 03 Copenhagen, 8-step loop, Z/X/Y/γ, Ch 01 revisit, comparison modal)
- M5 (Phase 5): F-35–F-36 (Ch 04 Double-Slit, optical bench, Scenarios A–F, real CDF sampling)
- M6 (Phase 6): F-10, F-11, F-37–F-44 final verification, mobile/desktop browser E2E, screenshots, performance & polish.

## Interface Contracts
Canonical full TypeScript interfaces live in `/home/antigravity/.agents/teamwork/teamwork_preview_spec_miner_ux_arch_1/handoff.md §B` and are materialized directly in `src/physics/types.ts` and `src/core/types.ts`.
