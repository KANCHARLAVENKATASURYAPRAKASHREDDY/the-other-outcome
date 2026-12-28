// Chapter 04 — Double-Slit Experiment ("The Disappearing Pattern").
// Modern precision electron-optics laboratory with all 6 interactive scenarios (A-F),
// exact cylindrical-wavefront inverse-CDF sampling from src/physics/doubleSlit.ts,
// physically movable slits & which-path detector coils, and toggleable display monitor.

import * as THREE from 'three';
import { mulberry32 } from '../physics/decay';
import {
  DEFAULT_SLIT_PARAMS,
  buildDistribution,
  electronKineticEnergyEV,
  helstromGuessAccuracy,
  sampleElectronImpact,
  scenarioToConfig,
  type DoubleSlitDistribution,
  type SlitConfig,
} from '../physics/doubleSlit';
import { getEpistemicBadge } from '../physics/interpretations';
import { getReferencesForChapter } from '../physics/references';
import type { DoubleSlitScenarioId } from '../physics/resultsDb';
import {
  createDustMotes,
  createSoftContactShadow,
  disposeObjectTree,
} from '../core/roomHelpers';
import {
  createBrassPlaqueTexture,
  createBrushedBrassTextureSet,
  createCh4WallBoardTexture,
  createCleanroomFloorTextureSet,
  createContactShadowTexture,
  createDustMoteTexture,
  createOpticalBreadboardTextureSet,
  drawCh4CounterCanvas,
  drawCh4MonitorCanvas,
  resetCh4PhosphorCanvas,
} from '../core/textures';
import type {
  ChapterContext,
  ChapterModule,
  Interactable,
  NotebookState,
  RoomBounds,
  StationDefinition,
} from '../core/types';

type EmissionRate = 1 | 10 | 50 | 250;

const SCENARIO_META: Readonly<
  Record<
    DoubleSlitScenarioId,
    { label: string; shortTitle: string; objective: string; explanation: string }
  >
> = {
  A: {
    label: 'A · Single Slit',
    shortTitle: 'Single Slit',
    objective: 'Fire electrons through one open slit to establish the diffraction baseline.',
    explanation:
      'With only one mechanical slit open, electrons spread into a single smooth sinc² diffraction mound. Toggle Left/Right slit shutters directly on the bench to see the peak shift slightly.',
  },
  B: {
    label: 'B · Both Slits Open',
    shortTitle: 'Both Slits Open',
    objective: 'Accumulate individual electrons (120+ or +200 burst) with no path detector.',
    explanation:
      'Even fired one at a time, each electron interferes with its own possible paths through both slits. Bright and dark fringes emerge gradually from discrete localized impacts.',
  },
  C: {
    label: 'C · Which-Path Detector',
    shortTitle: 'Which-Path ON',
    objective: 'Engage the which-path coils on the beamline and observe interference disappear.',
    explanation:
      'The inductive coil assembly becomes physically correlated with which slit each electron traverses (D = 1). The interference cross term vanishes (V = 0), leaving the classical sum |ψ₁|² + |ψ₂|².',
  },
  D: {
    label: 'D · Recording Without Watching',
    shortTitle: 'Monitor OFF',
    objective: 'Keep the detector active with its display OFF; fire 80+ hits, then turn the monitor ON.',
    explanation:
      'Switching off the display monitor removes human observation of the path record—yet the physical coil remains coupled to the beam. Interference stays completely absent, and turning the screen back ON proves the hits were recorded.',
  },
  E: {
    label: 'E · Watching Without Detection',
    shortTitle: 'No Path Detector',
    objective: 'Disconnect the path coils while keeping your eyes on the final phosphor screen.',
    explanation:
      'Staring at the final detection screen does not destroy interference. Once the which-path detector is physically removed (D = 0), coherence is restored and fringes return.',
  },
  F: {
    label: 'F · Partial Measurement',
    shortTitle: 'Partial D',
    objective: 'Sweep distinguishability D from 0 to 1 and track fringe visibility V = √(1 − D²).',
    explanation:
      'Weakly coupled path detectors yield partial slit information D ∈ [0, 1] with Helstrom accuracy (1 + D)/2. Every gain in path knowledge reduces fringe visibility along V² + D² = 1.',
  },
};

const SCENARIO_ORDER: readonly DoubleSlitScenarioId[] = ['A', 'B', 'C', 'D', 'E', 'F'];

const STATIONS: StationDefinition[] = [
  {
    id: 'ch4-overview',
    label: 'Optical Bench',
    position: [-0.26, 1.76, 2.66],
    lookAt: [0.02, 1.14, -0.35],
    fov: 50,
    hint: 'Full double-slit electron beamline, slits, coils, monitor, and phosphor screen.',
  },
  {
    id: 'ch4-slits',
    label: 'Slits & Coils',
    position: [-0.36, 1.48, 0.92],
    lookAt: [-0.38, 1.12, -0.35],
    fov: 46,
    hint: 'Toggle left/right mechanical shutters and engage or retract the path coils.',
  },
  {
    id: 'ch4-screen',
    label: 'Phosphor Screen',
    position: [0.08, 1.38, 0.24],
    lookAt: [1.24, 1.18, -0.35],
    fov: 42,
    hint: 'Inspect individual electron impacts building the real-time pattern.',
  },
  {
    id: 'ch4-monitor',
    label: 'Detector Monitor',
    position: [-0.62, 1.38, 1.38],
    lookAt: [-0.98, 1.12, 0.42],
    fov: 44,
    hint: 'Switch monitor display power OFF or ON while keeping the detector running.',
  },
  {
    id: 'ch4-wall',
    label: 'Duality Board',
    position: [-0.05, 1.68, 1.5],
    lookAt: [0.0, 1.98, -2.55],
    fov: 50,
    hint: 'Englert duality inequality V² + D² ≤ 1 and de Broglie electron parameters.',
  },
];

export function createCh4DoubleSlit(): ChapterModule {
  let ctx: ChapterContext | null = null;
  let root: THREE.Group | null = null;
  let interactables: Interactable[] = [];
  let controlsEl: HTMLElement | null = null;
  let dustHandle: ReturnType<typeof createDustMotes> | null = null;

  // Dynamic 3D references
  let shutterLeftMesh: THREE.Mesh | null = null;
  let shutterRightMesh: THREE.Mesh | null = null;
  let detectorCarriage: THREE.Group | null = null;
  let detectorLedMat: THREE.MeshStandardMaterial | null = null;
  let monitorLedMat: THREE.MeshStandardMaterial | null = null;
  let emitterGlowMat: THREE.MeshStandardMaterial | null = null;
  let flightBead: THREE.Mesh | null = null;
  let flightBeadProgress = -1;
  let flightBeadTargetY = 1.12;
  let flightBeadTargetZ = -0.35;

  // Live procedural canvases
  let phosphorCanvas: HTMLCanvasElement | null = null;
  let phosphorCtx: CanvasRenderingContext2D | null = null;
  let phosphorTex: THREE.CanvasTexture | null = null;
  let monitorCanvas: HTMLCanvasElement | null = null;
  let monitorCtx: CanvasRenderingContext2D | null = null;
  let monitorTex: THREE.CanvasTexture | null = null;
  let counterCanvas: HTMLCanvasElement | null = null;
  let counterCtx: CanvasRenderingContext2D | null = null;
  let counterTex: THREE.CanvasTexture | null = null;

  // Physics & experiment state
  const energyInfo = electronKineticEnergyEV(DEFAULT_SLIT_PARAMS.wavelengthM);
  let config: SlitConfig = scenarioToConfig('B');
  let singleSlitSide: 'L' | 'R' = 'L';
  let distribution: DoubleSlitDistribution = buildDistribution(config, DEFAULT_SLIT_PARAMS);
  let emissionRate: EmissionRate = 10;
  let beamActive = true;
  let totalHits = 0;
  let leftSlitRecorded = 0;
  let rightSlitRecorded = 0;
  let binCounts = new Int32Array(DEFAULT_SLIT_PARAMS.numBins);
  let recentEvents: string[] = [];
  let recordedWithoutWatchingConfirmed = false;
  let watchingWithoutDetectionConfirmed = false;
  let emissionAccumulator = 0;
  let uiSyncTimer = 0;
  let saveDirty = false;
  let saveTimer = 0;
  let audioPingCooldown = 0;
  let rng = mulberry32(4042026);
  let scenarioSeeds = new Map<DoubleSlitScenarioId, number>();

  // Quick UI element refs
  let scenarioBtns = new Map<DoubleSlitScenarioId, HTMLButtonElement>();
  let beamBtn: HTMLButtonElement | null = null;
  let monitorBtn: HTMLButtonElement | null = null;
  let detectorBtn: HTMLButtonElement | null = null;
  let slitLeftBtn: HTMLButtonElement | null = null;
  let slitRightBtn: HTMLButtonElement | null = null;
  let dSlider: HTMLInputElement | null = null;
  let dLabel: HTMLSpanElement | null = null;
  let rateBtns = new Map<EmissionRate, HTMLButtonElement>();
  let readoutPill: HTMLSpanElement | null = null;

  const ROOM_W = 7.4;
  const ROOM_D = 5.6;
  const ROOM_H = 3.35;
  const TABLE_Y = 0.88;
  const BEAM_Y = 1.15;
  const BEAM_Z = -0.35;
  const SCREEN_X = 1.24;
  const SCREEN_W = 1.22; // mapped onto -0.75mm .. +0.75mm along world Z (facing -X!)
  const SCREEN_H = 0.56;

  const getRoomBounds = (): RoomBounds => ({
    minX: -ROOM_W / 2 + 0.55,
    maxX: ROOM_W / 2 - 0.55,
    minZ: -ROOM_D / 2 + 0.55,
    maxZ: ROOM_D / 2 - 0.55,
    floorY: 0,
    eyeHeight: 1.56,
    obstacles: [
      new THREE.Box3(
        new THREE.Vector3(-2.05, 0, -1.0),
        new THREE.Vector3(1.62, 1.55, 0.72),
      ),
    ],
  });

  const drawPhosphorDot = (normX: number, slitRecord: 'L' | 'R' | null): void => {
    if (!phosphorCtx || !phosphorCanvas || !phosphorTex) return;
    const w = phosphorCanvas.width;
    const h = phosphorCanvas.height;
    const activeH = h - 38;
    const px = ((normX + 1) * 0.5) * (w - 24) + 12;
    // Slight deterministic Gaussian-like vertical spread across the strip.
    const ySpread = (rng() + rng() + rng()) / 3;
    const py = 16 + ySpread * (activeH - 32);

    // Subtle soft glow + crisp bright impact core (pale phosphor mint/ivory, no garish neon).
    const rOuter = slitRecord === 'L' ? 5.2 : slitRecord === 'R' ? 5.2 : 4.8;
    if (totalHits < 1200) {
      phosphorCtx.fillStyle = 'rgba(182, 232, 206, 0.16)';
      phosphorCtx.beginPath();
      phosphorCtx.arc(px, py, rOuter, 0, Math.PI * 2);
      phosphorCtx.fill();
    }
    phosphorCtx.fillStyle =
      totalHits < 1800 ? 'rgba(228, 248, 236, 0.78)' : 'rgba(218, 244, 228, 0.56)';
    phosphorCtx.beginPath();
    phosphorCtx.arc(px, py, 1.65, 0, Math.PI * 2);
    phosphorCtx.fill();
    phosphorTex.needsUpdate = true;
  };

  const redrawPhosphorFull = (): void => {
    if (!phosphorCtx || !phosphorCanvas || !phosphorTex) return;
    resetCh4PhosphorCanvas(phosphorCtx, phosphorCanvas.width, phosphorCanvas.height);
    // Re-plot impacts faithfully from stored histogram bins so reload/restore never fakes a pattern.
    const numBins = binCounts.length;
    const w = phosphorCanvas.width;
    const activeH = phosphorCanvas.height - 38;
    const drawRng = mulberry32((scenarioSeeds.get(config.scenarioId) ?? 404) ^ 0x55aa);
    for (let i = 0; i < numBins; i += 1) {
      const count = binCounts[i];
      if (count <= 0) continue;
      // Cap per-bin dots drawn during rebuild for fast Iris Xe frame times.
      const toPlot = Math.min(count, 42);
      const binLeft = (i / numBins) * (w - 24) + 12;
      const binW = (w - 24) / numBins;
      for (let k = 0; k < toPlot; k += 1) {
        const px = binLeft + drawRng() * binW;
        const ySpread = (drawRng() + drawRng() + drawRng()) / 3;
        const py = 16 + ySpread * (activeH - 32);
        phosphorCtx.fillStyle = count > 8 ? 'rgba(220, 246, 230, 0.65)' : 'rgba(224, 246, 232, 0.72)';
        phosphorCtx.beginPath();
        phosphorCtx.arc(px, py, 1.6, 0, Math.PI * 2);
        phosphorCtx.fill();
      }
    }
    phosphorTex.needsUpdate = true;
  };

  const refreshMonitorCanvas = (): void => {
    if (!monitorCtx || !monitorCanvas || !monitorTex) return;
    drawCh4MonitorCanvas(monitorCtx, monitorCanvas.width, monitorCanvas.height, {
      monitorOn: config.monitorOn,
      detectorConnected: config.detectorConnected,
      scenarioId: config.scenarioId,
      leftCount: leftSlitRecorded,
      rightCount: rightSlitRecorded,
      totalHits,
      distinguishabilityD: distribution.distinguishabilityD,
      visibilityV: distribution.visibilityV,
      recentEvents,
    });
    monitorTex.needsUpdate = true;
  };

  const refreshCounterCanvas = (): void => {
    if (!counterCtx || !counterCanvas || !counterTex) return;
    drawCh4CounterCanvas(counterCtx, counterCanvas.width, counterCanvas.height, {
      scenarioId: config.scenarioId,
      totalHits,
      emissionRate,
      visibilityV: distribution.visibilityV,
      distinguishabilityD: distribution.distinguishabilityD,
      beamActive,
    });
    counterTex.needsUpdate = true;
  };

  const persistSnapshot = (): void => {
    if (!ctx) return;
    ctx.resultsDb.saveCh4ScenarioSnapshot({
      scenarioId: config.scenarioId,
      slitLeftOpen: config.slitLeftOpen,
      slitRightOpen: config.slitRightOpen,
      detectorConnected: config.detectorConnected,
      monitorOn: config.monitorOn,
      distinguishabilityD: distribution.distinguishabilityD,
      visibilityV: distribution.visibilityV,
      emissionRate,
      totalHits,
      leftSlitRecorded,
      rightSlitRecorded,
      binCounts: Array.from(binCounts),
      recordedWithoutWatchingConfirmed,
      watchingWithoutDetectionConfirmed,
      updatedAtIso: new Date().toISOString(),
    });
    if (ctx.resultsDb.getState().ch4.completedScenarios.length >= 4) {
      ctx.resultsDb.markChapterCompleted('ch4');
    }
    ctx.saveStore.save();
    saveDirty = false;
  };

  const checkMilestonesAndDialogue = (): void => {
    if (!ctx) return;
    if (config.scenarioId === 'B' && totalHits >= 120) {
      ctx.narration.trigger('ch4.scenario_b_buildup');
    }
    if (config.scenarioId === 'D' && config.detectorConnected && !config.monitorOn && totalHits >= 80) {
      if (!recordedWithoutWatchingConfirmed) {
        recordedWithoutWatchingConfirmed = true;
        saveDirty = true;
      }
      ctx.narration.trigger('ch4.scenario_d_reveal');
    }
    if (
      config.scenarioId === 'E' &&
      !config.detectorConnected &&
      config.slitLeftOpen &&
      config.slitRightOpen &&
      totalHits >= 40
    ) {
      if (!watchingWithoutDetectionConfirmed) {
        watchingWithoutDetectionConfirmed = true;
        saveDirty = true;
      }
    }
    if (
      config.scenarioId === 'F' &&
      distribution.distinguishabilityD >= 0.35 &&
      distribution.distinguishabilityD <= 0.75 &&
      totalHits >= 40
    ) {
      ctx.narration.trigger('ch4.scenario_f_mid');
    }
  };

  const fireElectrons = (count: number, allowAudio = true): void => {
    if (!config.slitLeftOpen && !config.slitRightOpen) return;
    let lastSampleNormX = 0;
    for (let i = 0; i < count; i += 1) {
      const sample = sampleElectronImpact(distribution, rng);
      if (!sample) break;
      totalHits += 1;
      binCounts[sample.binIndex] += 1;
      lastSampleNormX = sample.normX;
      if (config.detectorConnected) {
        if (sample.slitRecord === 'L') leftSlitRecorded += 1;
        if (sample.slitRecord === 'R') rightSlitRecorded += 1;
        if (sample.slitRecord && (i >= count - 4 || count <= 8)) {
          recentEvents.push(
            `#${String(totalHits).padStart(4, '0')} · SLIT ${sample.slitRecord} · x=${(
              sample.xM * 1000
            ).toFixed(2)} mm`,
          );
          if (recentEvents.length > 6) recentEvents.shift();
        }
      }
      drawPhosphorDot(sample.normX, sample.slitRecord);
      if (count === 1) {
        flightBeadProgress = 0;
        flightBeadTargetZ = BEAM_Z + sample.normX * (SCREEN_W * 0.44);
        flightBeadTargetY = BEAM_Y + (rng() - 0.5) * 0.14;
      }
    }
    saveDirty = true;
    checkMilestonesAndDialogue();
    if (allowAudio && ctx && audioPingCooldown <= 0 && count > 0) {
      ctx.audio.playElectronPing(lastSampleNormX);
      audioPingCooldown = emissionRate >= 250 ? 0.14 : emissionRate >= 50 ? 0.08 : 0.03;
    }
  };

  const buildNotebookState = (): NotebookState => {
    const meta = SCENARIO_META[config.scenarioId];
    const completedScenarios = ctx?.resultsDb.getState().ch4.completedScenarios ?? [];
    const totalGlobal = ctx?.resultsDb.getState().ch4.totalElectronsFired ?? totalHits;
    const dVal = distribution.distinguishabilityD;
    const vVal = distribution.visibilityV;
    const helstrom = helstromGuessAccuracy(dVal);

    return {
      chapterId: 'ch4',
      chapterNumber: '04',
      title: 'The Disappearing Pattern',
      subtitle: 'Single-Electron Double-Slit Interferometry',
      era: 'Modern Quantum Optics Lab',
      badge: getEpistemicBadge('established-phenomenon'),
      secondaryBadges: [getEpistemicBadge('mathematical-prediction')],
      disclaimerBanner: {
        kind: 'no-consciousness',
        text: 'Every phosphor dot is sampled live from the exact wavefront CDF. Human eyesight never removes fringes—only physical which-path correlation does.',
      },
      objective: meta.objective,
      stepProgress: {
        current: completedScenarios.length,
        total: 6,
        label: `${completedScenarios.length}/6 scenarios tested`,
      },
      explanation: meta.explanation,
      diagram: {
        kind: 'double-slit-pdf',
        scenario: config.scenarioId,
        theoreticalPdf: Array.from(distribution.pmf),
        histogramCounts: Array.from(binCounts),
        distinguishabilityD: dVal,
        visibilityV: vVal,
        totalHits,
        monitorOn: config.monitorOn,
      },
      readings: [
        {
          id: 'ch4-read-scenario',
          label: 'Scenario',
          value: meta.shortTitle,
          tone: 'amber',
        },
        {
          id: 'ch4-read-hits',
          label: 'Screen Impacts',
          value: String(totalHits),
          mono: true,
        },
        {
          id: 'ch4-read-v-d',
          label: 'Visibility / Disting.',
          value: `V=${vVal.toFixed(2)} · D=${dVal.toFixed(2)}`,
          mono: true,
        },
        {
          id: 'ch4-read-duality',
          label: 'Englert Sum V²+D²',
          value: (vVal * vVal + dVal * dVal).toFixed(2),
          mono: true,
        },
        {
          id: 'ch4-read-lr',
          label: 'Detector Log (L / R)',
          value: config.detectorConnected
            ? `${leftSlitRecorded} / ${rightSlitRecorded}${config.monitorOn ? '' : ' (hidden)'}`
            : 'Offline',
          mono: true,
          tone: config.detectorConnected && !config.monitorOn ? 'slate' : 'neutral',
        },
        {
          id: 'ch4-read-energy',
          label: 'Electron Energy',
          value: `${energyInfo.kineticEnergyRelEV.toFixed(1)} eV`,
          mono: true,
        },
      ],
      discoveries: [
        {
          id: 'ch4-disc-single',
          label: 'Single-slit diffraction baseline (A)',
          unlocked: completedScenarios.includes('A') || (config.scenarioId === 'A' && totalHits > 0),
          category: 'established-phenomenon',
        },
        {
          id: 'ch4-disc-fringes',
          label: 'Single-electron interference buildup (B)',
          unlocked: completedScenarios.includes('B') && (config.scenarioId !== 'B' || totalHits >= 120),
          category: 'established-phenomenon',
        },
        {
          id: 'ch4-disc-whichpath',
          label: 'Which-path correlation removes fringes (C)',
          unlocked: completedScenarios.includes('C') || (config.scenarioId === 'C' && totalHits > 0),
          category: 'mathematical-prediction',
        },
        {
          id: 'ch4-disc-mon-off',
          label: 'Recording without watching keeps fringes absent (D)',
          unlocked: recordedWithoutWatchingConfirmed,
          category: 'mathematical-prediction',
        },
        {
          id: 'ch4-disc-no-det',
          label: 'Watching screen without detector restores fringes (E)',
          unlocked: watchingWithoutDetectionConfirmed,
          category: 'established-phenomenon',
        },
        {
          id: 'ch4-disc-partial',
          label: 'Partial measurement obeys V² + D² = 1 (F)',
          unlocked: completedScenarios.includes('F') || (config.scenarioId === 'F' && totalHits > 0),
          category: 'mathematical-prediction',
        },
      ],
      equations: [
        {
          id: 'ch4-eq-intensity',
          label: 'Wavefront Intensity',
          expression: 'I(x) = |ψ₁(x)|² + |ψ₂(x)|² + 2V Re(ψ₁*(x)ψ₂(x))',
          plainMeaning: 'Interference arises solely from the cross term weighted by coherence visibility V.',
          optional: false,
        },
        {
          id: 'ch4-eq-duality',
          label: 'Englert–Greenberger–Yasin Duality',
          expression: 'V² + D² ≤ 1   (here V = √(1 − D²))',
          plainMeaning: 'You cannot obtain both full slit information (D = 1) and full fringe contrast (V = 1).',
          optional: false,
        },
        {
          id: 'ch4-eq-debroglie',
          label: 'de Broglie Wavelength',
          expression: 'λ = h / p ≈ 50.0 pm  (K ≈ 601.3 eV)',
          plainMeaning: `Helstrom readout accuracy at current D: ${(helstrom * 100).toFixed(1)}%.`,
          optional: true,
        },
      ],
      reflectionQuestion:
        'When the monitor goes dark in Scenario D, nothing in your eyes changes—yet the pattern stays gone. What physical change actually happened inside the apparatus?',
      goDeeper: [
        {
          id: 'ch4-deep-decoherence',
          heading: 'Why Path Information Kills Interference',
          body: 'When an electron becomes entangled with an orthogonal detector state |χ_L⟩ and |χ_R⟩, the cross term gets multiplied by the inner product ⟨χ_L|χ_R⟩. When ⟨χ_L|χ_R⟩ = 0 (D = 1), interference vanishes regardless of whether anyone prints, reads, or switches off the monitor.',
          badge: 'mathematical-prediction',
          equation: 'I(x) = |ψ₁|² + |ψ₂|² + 2 Re(ψ₁*ψ₂ ⟨χ_L|χ_R⟩)',
        },
        {
          id: 'ch4-deep-real-exp',
          heading: 'How Real Single-Electron Labs Work',
          body: 'Tonomura et al. (1989) built up interference fringes dot-by-dot using an electron biprism. Bach et al. (2013) used 600 eV electrons and a movable mechanical mask to open/close slits cleanly (this lab adds an idealized tunable which-path coil visualization for Scenarios C, D, and F).',
          badge: 'established-phenomenon',
        },
        {
          id: 'ch4-deep-cumulative',
          heading: 'Session Cumulative Record',
          body: `Total electrons sampled across all scenarios in your saved ledger: ${totalGlobal.toLocaleString()}.`,
          badge: 'educational-visualization',
        },
      ],
      references: [...getReferencesForChapter('ch4')],
      actions: [
        {
          id: 'ch4-action-compare',
          label: 'Compare Interpretations',
          variant: 'secondary',
          onClick: () => ctx?.openComparisonModal('empirical'),
        },
        {
          id: 'ch4-action-study',
          label: 'Return to Study',
          variant: 'subtle',
          onClick: () => {
            void ctx?.navigateToChapter('intro');
          },
        },
      ],
    };
  };

  const syncUi = (): void => {
    for (const [id, btn] of scenarioBtns) {
      btn.setAttribute('aria-pressed', String(config.scenarioId === id));
    }
    if (beamBtn) {
      beamBtn.textContent = beamActive ? 'Pause Beam' : 'Fire Beam';
      beamBtn.setAttribute('aria-pressed', String(beamActive));
    }
    if (monitorBtn) {
      monitorBtn.textContent = config.monitorOn ? 'Monitor: ON' : 'Monitor: OFF';
      monitorBtn.setAttribute('aria-pressed', String(config.monitorOn));
    }
    if (detectorBtn) {
      detectorBtn.textContent = config.detectorConnected ? 'Detector: ON' : 'Detector: OFF';
      detectorBtn.setAttribute('aria-pressed', String(config.detectorConnected));
    }
    if (slitLeftBtn) {
      slitLeftBtn.setAttribute('aria-pressed', String(config.slitLeftOpen));
    }
    if (slitRightBtn) {
      slitRightBtn.setAttribute('aria-pressed', String(config.slitRightOpen));
    }
    if (dSlider) {
      dSlider.value = String(Math.round(distribution.distinguishabilityD * 100));
    }
    if (dLabel) {
      dLabel.textContent = `D=${distribution.distinguishabilityD.toFixed(2)} V=${distribution.visibilityV.toFixed(2)}`;
    }
    for (const [r, btn] of rateBtns) {
      btn.setAttribute('aria-pressed', String(emissionRate === r));
    }
    if (readoutPill) {
      readoutPill.textContent = `SCEN ${config.scenarioId} · n=${totalHits}`;
    }
    refreshMonitorCanvas();
    refreshCounterCanvas();
    ctx?.updateNotebook(buildNotebookState());
  };

  const applyConfig = (
    next: SlitConfig,
    opts?: { resetCounts?: boolean; silent?: boolean },
  ): void => {
    config = { ...next };
    distribution = buildDistribution(config, DEFAULT_SLIT_PARAMS);
    if (opts?.resetCounts) {
      totalHits = 0;
      leftSlitRecorded = 0;
      rightSlitRecorded = 0;
      binCounts = new Int32Array(DEFAULT_SLIT_PARAMS.numBins);
      recentEvents = [];
      redrawPhosphorFull();
      saveDirty = true;
    }
    syncUi();
    if (!opts?.silent) {
      persistSnapshot();
    }
  };

  const selectScenario = (id: DoubleSlitScenarioId, resetCounts = true): void => {
    // Persist outgoing scenario cleanly before switching.
    if (saveDirty) persistSnapshot();
    const changed = id !== config.scenarioId;

    const nextCfg = scenarioToConfig(id, {
      singleSlitSide,
      distinguishabilityD: id === 'F' ? 0.55 : undefined,
      monitorOn: id === 'D' ? false : id === 'C' || id === 'F',
    });

    if (!resetCounts) {
      const saved = ctx?.resultsDb.getState().ch4.scenarios[id];
      if (saved && saved.binCounts.length === DEFAULT_SLIT_PARAMS.numBins) {
        totalHits = saved.totalHits;
        leftSlitRecorded = saved.leftSlitRecorded;
        rightSlitRecorded = saved.rightSlitRecorded;
        binCounts = Int32Array.from(saved.binCounts);
        recordedWithoutWatchingConfirmed = saved.recordedWithoutWatchingConfirmed;
        watchingWithoutDetectionConfirmed = saved.watchingWithoutDetectionConfirmed;
        emissionRate = saved.emissionRate;
        applyConfig(
          {
            ...nextCfg,
            slitLeftOpen: saved.slitLeftOpen,
            slitRightOpen: saved.slitRightOpen,
            detectorConnected: saved.detectorConnected,
            monitorOn: id === 'D' ? false : saved.monitorOn,
            distinguishabilityD: saved.distinguishabilityD,
          },
          { resetCounts: false, silent: true },
        );
        redrawPhosphorFull();
        syncUi();
      } else {
        applyConfig(nextCfg, { resetCounts: true });
      }
    } else {
      const seed = (scenarioSeeds.get(id) ?? 4040 + id.charCodeAt(0) * 17) + 1;
      scenarioSeeds.set(id, seed);
      rng = mulberry32(seed);
      applyConfig(nextCfg, { resetCounts: true });
    }

    ctx?.audio.playSwitchClack(true);
    if (changed) {
      ctx?.narration.clearQueue(true);
    }
    if (id === 'A') ctx?.narration.trigger('ch4.scenario_a_single');
    if (id === 'B') ctx?.narration.trigger('ch4.scenario_b_both');
    if (id === 'C') ctx?.narration.trigger('ch4.scenario_c_detector');
    if (id === 'D') ctx?.narration.trigger('ch4.scenario_d_monitor_off');
    if (id === 'E') {
      watchingWithoutDetectionConfirmed = true;
      saveDirty = true;
      persistSnapshot();
      ctx?.narration.trigger('ch4.scenario_e_watch_no_det');
    }
    if (id === 'F') ctx?.narration.trigger('ch4.scenario_f_partial');
  };

  const toggleMonitor = (): void => {
    const turningOn = !config.monitorOn;
    ctx?.audio.playSwitchClack(false);
    applyConfig({ ...config, monitorOn: turningOn }, { resetCounts: false });
    if (!turningOn && config.detectorConnected) {
      ctx?.narration.trigger('ch4.scenario_d_monitor_off');
      ctx?.showToast('Monitor OFF — detector coil remains physically active and recording.', 'warm');
    } else if (turningOn && config.detectorConnected && config.scenarioId === 'D' && totalHits > 0) {
      recordedWithoutWatchingConfirmed = true;
      saveDirty = true;
      persistSnapshot();
      ctx?.narration.trigger('ch4.scenario_d_reveal');
      ctx?.showToast(
        `Monitor ON — revealed ${leftSlitRecorded} L / ${rightSlitRecorded} R hits recorded in the dark.`,
        'info',
      );
    }
  };

  const toggleDetector = (): void => {
    const connect = !config.detectorConnected;
    ctx?.audio.playCableLatch();
    const nextScenario: DoubleSlitScenarioId = connect
      ? config.monitorOn
        ? 'C'
        : 'D'
      : config.slitLeftOpen && config.slitRightOpen
        ? 'E'
        : 'A';
    applyConfig(
      {
        ...config,
        scenarioId: nextScenario,
        detectorConnected: connect,
        distinguishabilityD: connect ? 1 : 0,
      },
      { resetCounts: true },
    );
    if (connect) {
      ctx?.narration.trigger(config.monitorOn ? 'ch4.scenario_c_detector' : 'ch4.scenario_d_monitor_off');
      ctx?.showToast('Which-path coil engaged on beamline — interference suppressed.', 'warm');
    } else {
      if (config.slitLeftOpen && config.slitRightOpen) {
        watchingWithoutDetectionConfirmed = true;
        saveDirty = true;
        persistSnapshot();
        ctx?.narration.trigger('ch4.scenario_e_watch_no_det');
      }
      ctx?.showToast('Which-path coil retracted — coherent interference restored.', 'info');
    }
  };

  const toggleSlit = (side: 'L' | 'R'): void => {
    const nextL = side === 'L' ? !config.slitLeftOpen : config.slitLeftOpen;
    const nextR = side === 'R' ? !config.slitRightOpen : config.slitRightOpen;
    if (!nextL && !nextR) {
      ctx?.showToast('Keep at least one slit open so electrons can reach the screen.', 'warn');
      return;
    }
    ctx?.audio.playSwitchClack(false);
    if (nextL && !nextR) singleSlitSide = 'L';
    if (!nextL && nextR) singleSlitSide = 'R';
    const nextScenario: DoubleSlitScenarioId =
      nextL && nextR ? (config.detectorConnected ? (config.monitorOn ? 'C' : 'D') : 'B') : 'A';
    applyConfig(
      {
        ...config,
        scenarioId: nextScenario,
        slitLeftOpen: nextL,
        slitRightOpen: nextR,
        detectorConnected: nextL && nextR ? config.detectorConnected : false,
        distinguishabilityD: nextL && nextR && config.detectorConnected ? config.distinguishabilityD : 0,
      },
      { resetCounts: true },
    );
    if (nextScenario === 'A') ctx?.narration.trigger('ch4.scenario_a_single');
    if (nextScenario === 'B') ctx?.narration.trigger('ch4.scenario_b_both');
  };

  const setDistinguishability = (val: number): void => {
    const clamped = Math.max(0, Math.min(1, val));
    applyConfig(
      {
        ...config,
        scenarioId: 'F',
        slitLeftOpen: true,
        slitRightOpen: true,
        detectorConnected: clamped > 0.001,
        distinguishabilityD: clamped,
      },
      { resetCounts: true },
    );
    ctx?.narration.trigger('ch4.scenario_f_partial');
  };

  const buildQuickControls = (): HTMLElement => {
    const wrap = document.createElement('div');
    wrap.id = 'ch4-controls';
    wrap.className = 'exp-controls ch3-controls-grid';

    const row1 = document.createElement('div');
    row1.className = 'ch3-row';
    readoutPill = document.createElement('span');
    readoutPill.id = 'ch4-readout-pill';
    readoutPill.className = 'exp-step-pill';
    row1.appendChild(readoutPill);

    scenarioBtns.clear();
    for (const sid of SCENARIO_ORDER) {
      const btn = document.createElement('button');
      btn.id = `ch4-scen-${sid.toLowerCase()}-btn`;
      btn.type = 'button';
      btn.className = 'exp-btn';
      btn.textContent = sid;
      btn.title = SCENARIO_META[sid].label;
      btn.setAttribute('aria-label', SCENARIO_META[sid].label);
      btn.addEventListener('click', () => selectScenario(sid, true));
      scenarioBtns.set(sid, btn);
      row1.appendChild(btn);
    }

    const burstBtn = document.createElement('button');
    burstBtn.id = 'ch4-burst-btn';
    burstBtn.type = 'button';
    burstBtn.className = 'exp-btn exp-btn-primary';
    burstBtn.textContent = '+200 e⁻';
    burstBtn.title = 'Sample 200 individual electrons from current CDF';
    burstBtn.addEventListener('click', () => {
      fireElectrons(200, true);
      syncUi();
      persistSnapshot();
    });
    row1.appendChild(burstBtn);

    const clearBtn = document.createElement('button');
    clearBtn.id = 'ch4-clear-btn';
    clearBtn.type = 'button';
    clearBtn.className = 'exp-btn';
    clearBtn.textContent = 'Clear';
    clearBtn.addEventListener('click', () => {
      ctx?.resultsDb.resetCh4Scenario(config.scenarioId);
      applyConfig(config, { resetCounts: true });
      ctx?.showToast(`Scenario ${config.scenarioId} screen cleared.`, 'info');
    });
    row1.appendChild(clearBtn);

    const row2 = document.createElement('div');
    row2.className = 'ch3-row';

    beamBtn = document.createElement('button');
    beamBtn.id = 'ch4-beam-toggle-btn';
    beamBtn.type = 'button';
    beamBtn.className = 'exp-btn';
    beamBtn.addEventListener('click', () => {
      beamActive = !beamActive;
      ctx?.audio.playSwitchClack(false);
      syncUi();
    });
    row2.appendChild(beamBtn);

    slitLeftBtn = document.createElement('button');
    slitLeftBtn.id = 'ch4-slit-left-btn';
    slitLeftBtn.type = 'button';
    slitLeftBtn.className = 'exp-btn';
    slitLeftBtn.textContent = 'Slit L';
    slitLeftBtn.addEventListener('click', () => toggleSlit('L'));
    row2.appendChild(slitLeftBtn);

    slitRightBtn = document.createElement('button');
    slitRightBtn.id = 'ch4-slit-right-btn';
    slitRightBtn.type = 'button';
    slitRightBtn.className = 'exp-btn';
    slitRightBtn.textContent = 'Slit R';
    slitRightBtn.addEventListener('click', () => toggleSlit('R'));
    row2.appendChild(slitRightBtn);

    detectorBtn = document.createElement('button');
    detectorBtn.id = 'ch4-detector-toggle-btn';
    detectorBtn.type = 'button';
    detectorBtn.className = 'exp-btn';
    detectorBtn.addEventListener('click', toggleDetector);
    row2.appendChild(detectorBtn);

    monitorBtn = document.createElement('button');
    monitorBtn.id = 'ch4-monitor-toggle-btn';
    monitorBtn.type = 'button';
    monitorBtn.className = 'exp-btn';
    monitorBtn.addEventListener('click', toggleMonitor);
    row2.appendChild(monitorBtn);

    const sliderLabel = document.createElement('label');
    sliderLabel.className = 'exp-label';
    sliderLabel.setAttribute('for', 'ch4-d-slider');
    dLabel = document.createElement('span');
    dLabel.id = 'ch4-d-readout';
    dLabel.className = 'exp-mono';
    dSlider = document.createElement('input');
    dSlider.id = 'ch4-d-slider';
    dSlider.type = 'range';
    dSlider.min = '0';
    dSlider.max = '100';
    dSlider.step = '5';
    dSlider.className = 'exp-slider';
    dSlider.setAttribute('aria-label', 'Path distinguishability D');
    dSlider.addEventListener('input', () => {
      setDistinguishability(Number(dSlider!.value) / 100);
    });
    sliderLabel.appendChild(dSlider);
    sliderLabel.appendChild(dLabel);
    row2.appendChild(sliderLabel);

    rateBtns.clear();
    for (const rate of [1, 10, 50, 250] as EmissionRate[]) {
      const rb = document.createElement('button');
      rb.id = `ch4-rate-${rate}-btn`;
      rb.type = 'button';
      rb.className = 'exp-btn';
      rb.textContent = `${rate}×`;
      rb.title = `Emission rate: ${rate} electrons per second`;
      rb.addEventListener('click', () => {
        emissionRate = rate;
        ctx?.audio.playSwitchClack(false);
        syncUi();
      });
      rateBtns.set(rate, rb);
      row2.appendChild(rb);
    }

    wrap.appendChild(row1);
    wrap.appendChild(row2);
    return wrap;
  };

  const buildModernLab = (chapterCtx: ChapterContext): THREE.Group => {
    const group = new THREE.Group();
    group.name = 'ch4-modern-lab';

    const quality = chapterCtx.getEffectiveQuality();
    const shadowsEnabled = quality !== 'low';
    const floorTex = createCleanroomFloorTextureSet([5, 4]);
    const breadboardTex = createOpticalBreadboardTextureSet([5, 3]);
    const brassTex = createBrushedBrassTextureSet();
    const shadowTex = createContactShadowTexture();
    const dustTex = createDustMoteTexture();

    // Clean neutral cleanroom floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM_W, ROOM_D),
      new THREE.MeshStandardMaterial({
        map: floorTex.map,
        bumpMap: floorTex.bumpMap,
        bumpScale: 0.01,
        roughnessMap: floorTex.roughnessMap,
        roughness: 0.78,
        metalness: 0.08,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    // Architectural matte slate-grey cleanroom walls (warm-neutral, zero neon)
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#343c44',
      roughness: 0.9,
      metalness: 0.04,
    });
    const dadoMat = new THREE.MeshStandardMaterial({
      color: '#252b31',
      roughness: 0.72,
      metalness: 0.25,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#798591',
      roughness: 0.36,
      metalness: 0.78,
    });

    const addWall = (w: number, h: number, pos: [number, number, number], rotY: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.y = rotY;
      m.receiveShadow = true;
      group.add(m);

      const d = new THREE.Mesh(new THREE.BoxGeometry(w, 0.96, 0.03), dadoMat);
      d.position.set(pos[0], 0.48, pos[2]);
      d.rotation.y = rotY;
      group.add(d);

      const r = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.05), trimMat);
      r.position.set(pos[0], 0.97, pos[2]);
      r.rotation.y = rotY;
      group.add(r);
    };

    addWall(ROOM_W, ROOM_H, [0, ROOM_H / 2, -ROOM_D / 2], 0);
    addWall(ROOM_W, ROOM_H, [0, ROOM_H / 2, ROOM_D / 2], Math.PI);
    addWall(ROOM_D, ROOM_H, [-ROOM_W / 2, ROOM_H / 2, 0], Math.PI / 2);
    addWall(ROOM_D, ROOM_H, [ROOM_W / 2, ROOM_H / 2, 0], -Math.PI / 2);

    // Ceiling & linear cleanroom diffuser panels
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(ROOM_W, ROOM_D),
      new THREE.MeshStandardMaterial({ color: '#272e35', roughness: 0.95 }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = ROOM_H;
    group.add(ceiling);

    const diffuserMat = new THREE.MeshBasicMaterial({ color: '#e6edf2' });
    for (const dx of [-1.5, 1.5]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.04, 0.42), diffuserMat);
      panel.position.set(dx, ROOM_H - 0.03, -0.3);
      group.add(panel);
    }

    // Lighting — single crisp shadow-casting key light + neutral fill + warm cathode accent
    const hemi = new THREE.HemisphereLight('#d6e2ec', '#2e3338', 0.92);
    group.add(hemi);

    const keyLight = new THREE.DirectionalLight('#f4f7fa', 1.35);
    keyLight.position.set(2.1, 3.1, 2.4);
    keyLight.castShadow = shadowsEnabled;
    if (shadowsEnabled) {
      keyLight.shadow.mapSize.setScalar(chapterCtx.graphics.getShadowMapSize() || 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 10;
      keyLight.shadow.camera.left = -3.4;
      keyLight.shadow.camera.right = 3.4;
      keyLight.shadow.camera.top = 2.6;
      keyLight.shadow.camera.bottom = -2.2;
      keyLight.shadow.bias = -0.0005;
    }
    group.add(keyLight);

    const warmFill = new THREE.PointLight('#ffd299', 1.2, 4.5, 1.8);
    warmFill.position.set(-1.55, 1.35, -0.15);
    group.add(warmFill);

    // Reference Wall Board behind the bench
    const boardTex = createCh4WallBoardTexture(energyInfo.kineticEnergyRelEV);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.7),
      new THREE.MeshStandardMaterial({
        map: boardTex,
        roughness: 0.52,
        metalness: 0.08,
      }),
    );
    board.position.set(0.0, 2.02, -ROOM_D / 2 + 0.05);
    group.add(board);

    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(3.52, 1.82, 0.04), trimMat);
    boardFrame.position.set(0.0, 2.02, -ROOM_D / 2 + 0.02);
    group.add(boardFrame);

    // ── Precision Optical Table & Vibration-Isolation Legs ──────────────────
    const tableW = 3.65;
    const tableD = 1.62;
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#a3aeb8',
      roughness: 0.34,
      metalness: 0.84,
    });
    const anodizedMat = new THREE.MeshStandardMaterial({
      color: '#1f242a',
      roughness: 0.48,
      metalness: 0.65,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      map: brassTex.map,
      bumpMap: brassTex.bumpMap,
      bumpScale: 0.006,
      roughnessMap: brassTex.roughnessMap,
      roughness: 0.36,
      metalness: 0.88,
    });

    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(tableW, 0.1, tableD),
      new THREE.MeshStandardMaterial({
        map: breadboardTex.map,
        bumpMap: breadboardTex.bumpMap,
        bumpScale: 0.008,
        roughnessMap: breadboardTex.roughnessMap,
        roughness: 0.42,
        metalness: 0.72,
      }),
    );
    tableTop.position.set(-0.08, TABLE_Y - 0.05, -0.14);
    tableTop.receiveShadow = true;
    tableTop.castShadow = shadowsEnabled;
    group.add(tableTop);

    // Chamfered matte black perimeter trim
    const railFB = new THREE.BoxGeometry(tableW + 0.04, 0.11, 0.04);
    const frontRail = new THREE.Mesh(railFB, anodizedMat);
    frontRail.position.set(-0.08, TABLE_Y - 0.055, -0.14 + tableD / 2 + 0.01);
    group.add(frontRail);
    const backRail = frontRail.clone();
    backRail.position.z = -0.14 - tableD / 2 - 0.01;
    group.add(backRail);

    // 4 Pneumatic isolation legs + soft contact shadow
    const legGeo = new THREE.CylinderGeometry(0.085, 0.095, TABLE_Y - 0.1, 16);
    const collarGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16);
    for (const lx of [-1.62, 1.46]) {
      for (const lz of [-0.72, 0.44]) {
        const leg = new THREE.Mesh(legGeo, anodizedMat);
        leg.position.set(lx, (TABLE_Y - 0.1) / 2, lz);
        leg.castShadow = shadowsEnabled;
        group.add(leg);
        const col = new THREE.Mesh(collarGeo, steelMat);
        col.position.set(lx, TABLE_Y - 0.18, lz);
        group.add(col);
      }
    }
    const tableShadow = createSoftContactShadow(tableW + 0.45, tableD + 0.45, 0.52, shadowTex);
    tableShadow.position.set(-0.08, 0.004, -0.14);
    group.add(tableShadow);

    // Twin optical alignment rails along beam axis
    const railGeo = new THREE.BoxGeometry(3.05, 0.032, 0.045);
    for (const rz of [BEAM_Z - 0.22, BEAM_Z + 0.22]) {
      const rMesh = new THREE.Mesh(railGeo, anodizedMat);
      rMesh.position.set(-0.18, TABLE_Y + 0.016, rz);
      group.add(rMesh);
    }

    // ── 1. Single-Electron Cathode Emitter (x = -1.58) ──────────────────────
    const emitterGroup = new THREE.Group();
    emitterGroup.name = 'ch4-emitter';
    emitterGroup.position.set(-1.54, TABLE_Y, BEAM_Z);

    const emitBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.48), anodizedMat);
    emitBase.position.y = 0.06;
    emitterGroup.add(emitBase);

    const emitBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.42, 24), steelMat);
    emitBody.rotation.z = Math.PI / 2;
    emitBody.position.set(0.0, BEAM_Y - TABLE_Y, 0);
    emitBody.castShadow = shadowsEnabled;
    emitterGroup.add(emitBody);

    // Ceramic high-voltage cooling rings
    const ceramicMat = new THREE.MeshStandardMaterial({ color: '#d8d2c7', roughness: 0.42, metalness: 0.05 });
    for (const fx of [-0.14, -0.07, 0.0, 0.07]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.022, 20), ceramicMat);
      ring.rotation.z = Math.PI / 2;
      ring.position.set(fx, BEAM_Y - TABLE_Y, 0);
      emitterGroup.add(ring);
    }

    // Warm cathode exit aperture
    emitterGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffce86',
      emissive: '#f5a94e',
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    const aperture = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.05, 16), emitterGlowMat);
    aperture.rotation.z = Math.PI / 2;
    aperture.position.set(0.22, BEAM_Y - TABLE_Y, 0);
    emitterGroup.add(aperture);

    const emitPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.08),
      new THREE.MeshStandardMaterial({ map: createBrassPlaqueTexture('ELECTRON SOURCE', '601 eV · 50 pm') }),
    );
    emitPlaque.position.set(0, 0.07, 0.245);
    emitterGroup.add(emitPlaque);
    group.add(emitterGroup);

    // ── 2. Adjustable Double-Slit Aperture Barrier (x = -0.50) ──────────────
    const slitGroup = new THREE.Group();
    slitGroup.name = 'ch4-slit-barrier';
    slitGroup.position.set(-0.5, TABLE_Y, BEAM_Z);

    const slitMount = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.62), anodizedMat);
    slitMount.position.y = 0.05;
    slitGroup.add(slitMount);

    // Frame posts & header holding the double-slit plate
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.06), steelMat);
    frameL.position.set(0, 0.36, -0.26);
    slitGroup.add(frameL);
    const frameR = frameL.clone();
    frameR.position.z = 0.26;
    slitGroup.add(frameR);
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.58), steelMat);
    frameTop.position.set(0, 0.64, 0);
    slitGroup.add(frameTop);

    // Central septum dividing left slit (z=-0.09) and right slit (z=+0.09)
    const septum = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.44, 0.06), anodizedMat);
    septum.position.set(0, BEAM_Y - TABLE_Y, 0);
    slitGroup.add(septum);

    // Movable brass shutter blades (animated smoothly along Y!)
    const bladeGeo = new THREE.BoxGeometry(0.016, 0.34, 0.12);
    shutterLeftMesh = new THREE.Mesh(bladeGeo, brassMat);
    shutterLeftMesh.position.set(0, BEAM_Y - TABLE_Y + 0.2, -0.095);
    slitGroup.add(shutterLeftMesh);

    shutterRightMesh = new THREE.Mesh(bladeGeo, brassMat);
    shutterRightMesh.position.set(0, BEAM_Y - TABLE_Y + 0.2, 0.095);
    slitGroup.add(shutterRightMesh);

    // Brass micrometer knobs on outer sides
    const microGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.08, 16);
    const microL = new THREE.Mesh(microGeo, brassMat);
    microL.rotation.x = Math.PI / 2;
    microL.position.set(0, BEAM_Y - TABLE_Y, -0.32);
    slitGroup.add(microL);
    const microR = microL.clone();
    microR.position.z = 0.32;
    slitGroup.add(microR);

    const slitPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.075),
      new THREE.MeshStandardMaterial({ map: createBrassPlaqueTexture('DOUBLE SLIT', 'a=50nm · d=250nm') }),
    );
    slitPlaque.position.set(0.0, 0.055, 0.315);
    slitGroup.add(slitPlaque);
    group.add(slitGroup);

    // ── 3. Sliding Which-Path Detector Coil Assembly (x = -0.24) ────────────
    detectorCarriage = new THREE.Group();
    detectorCarriage.name = 'ch4-detector-carriage';
    detectorCarriage.position.set(-0.24, TABLE_Y, BEAM_Z - 0.34);

    const coilArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.06), anodizedMat);
    coilArm.position.set(0, 0.18, 0);
    detectorCarriage.add(coilArm);

    const coilMat = new THREE.MeshStandardMaterial({
      color: '#b87643',
      roughness: 0.3,
      metalness: 0.85,
    });
    const coilRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 12, 24), coilMat);
    coilRing.rotation.y = Math.PI / 2;
    coilRing.position.set(0, BEAM_Y - TABLE_Y, 0.1);
    detectorCarriage.add(coilRing);

    const coilSensorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.1), steelMat);
    coilSensorHousing.position.set(0, BEAM_Y - TABLE_Y + 0.12, 0.1);
    detectorCarriage.add(coilSensorHousing);

    detectorLedMat = new THREE.MeshStandardMaterial({
      color: '#50585e',
      emissive: '#000000',
      emissiveIntensity: 0,
      roughness: 0.25,
    });
    const detLed = new THREE.Mesh(new THREE.SphereGeometry(0.015, 12, 12), detectorLedMat);
    detLed.position.set(0.048, BEAM_Y - TABLE_Y + 0.12, 0.1);
    detectorCarriage.add(detLed);
    group.add(detectorCarriage);

    // Subtle braided coaxial cable running from detector bench zone to the Display Monitor
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.24, TABLE_Y + 0.04, BEAM_Z + 0.02),
      new THREE.Vector3(-0.55, TABLE_Y + 0.02, 0.08),
      new THREE.Vector3(-0.92, TABLE_Y + 0.04, 0.34),
    ]);
    const cableMesh = new THREE.Mesh(
      new THREE.TubeGeometry(cableCurve, 20, 0.011, 8, false),
      new THREE.MeshStandardMaterial({ color: '#3b332c', roughness: 0.82 }),
    );
    group.add(cableMesh);

    // Subtle animated electron flight bead (visible cue at low emission rates)
    flightBead = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 12, 12),
      new THREE.MeshBasicMaterial({ color: '#e6f8ee' }),
    );
    flightBead.visible = false;
    group.add(flightBead);

    // ── 4. Live Phosphor Detection Screen (x = +1.24) ───────────────────────
    const screenGroup = new THREE.Group();
    screenGroup.name = 'ch4-phosphor-screen';
    screenGroup.position.set(SCREEN_X, TABLE_Y, BEAM_Z);

    const screenStand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, SCREEN_W + 0.12), anodizedMat);
    screenStand.position.y = 0.07;
    screenGroup.add(screenStand);

    const screenHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, SCREEN_H + 0.1, SCREEN_W + 0.12),
      anodizedMat,
    );
    screenHousing.position.set(0.02, BEAM_Y - TABLE_Y + 0.06, 0);
    screenHousing.castShadow = shadowsEnabled;
    screenGroup.add(screenHousing);

    phosphorCanvas = document.createElement('canvas');
    phosphorCanvas.width = 1024;
    phosphorCanvas.height = 480;
    phosphorCtx = phosphorCanvas.getContext('2d')!;
    resetCh4PhosphorCanvas(phosphorCtx, phosphorCanvas.width, phosphorCanvas.height);
    phosphorTex = new THREE.CanvasTexture(phosphorCanvas);
    phosphorTex.colorSpace = THREE.SRGBColorSpace;
    phosphorTex.anisotropy = 4;

    const screenFace = new THREE.Mesh(
      new THREE.PlaneGeometry(SCREEN_W, SCREEN_H),
      new THREE.MeshStandardMaterial({
        map: phosphorTex,
        emissiveMap: phosphorTex,
        emissive: new THREE.Color('#ccebe0'),
        emissiveIntensity: 0.72,
        roughness: 0.25,
        metalness: 0.05,
      }),
    );
    screenFace.rotation.y = -Math.PI / 2;
    screenFace.position.set(-0.024, BEAM_Y - TABLE_Y + 0.06, 0);
    screenGroup.add(screenFace);

    const screenPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.08),
      new THREE.MeshStandardMaterial({ map: createBrassPlaqueTexture('DETECTION SCREEN', 'LIVE CDF SAMPLING') }),
    );
    screenPlaque.rotation.y = -Math.PI / 2;
    screenPlaque.position.set(-0.115, 0.07, 0);
    screenGroup.add(screenPlaque);
    group.add(screenGroup);

    // ── 5. Detector Display Monitor with Physical Power Toggle ──────────────
    const monGroup = new THREE.Group();
    monGroup.name = 'ch4-display-monitor';
    monGroup.position.set(-1.02, TABLE_Y, 0.44);
    monGroup.rotation.y = 0.28;
    monGroup.scale.setScalar(0.88);

    const monBase = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.24), anodizedMat);
    monBase.position.y = 0.02;
    monGroup.add(monBase);
    const monNeck = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.08), steelMat);
    monNeck.position.set(0, 0.1, -0.05);
    monGroup.add(monNeck);

    const monCasing = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.44, 0.14), anodizedMat);
    monCasing.position.set(0, 0.28, -0.02);
    monCasing.rotation.x = -0.14;
    monCasing.castShadow = shadowsEnabled;
    monGroup.add(monCasing);

    monitorCanvas = document.createElement('canvas');
    monitorCanvas.width = 512;
    monitorCanvas.height = 320;
    monitorCtx = monitorCanvas.getContext('2d')!;
    monitorTex = new THREE.CanvasTexture(monitorCanvas);
    monitorTex.colorSpace = THREE.SRGBColorSpace;
    monitorTex.anisotropy = 4;

    const monScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.58, 0.36),
      new THREE.MeshStandardMaterial({
        map: monitorTex,
        emissiveMap: monitorTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.65,
        roughness: 0.22,
        metalness: 0.05,
      }),
    );
    monScreen.position.set(0, 0.285, 0.053);
    monScreen.rotation.x = -0.14;
    monGroup.add(monScreen);

    // Physical monitor power button LED on bottom bezel
    monitorLedMat = new THREE.MeshStandardMaterial({
      color: '#d4ad6b',
      emissive: '#d4ad6b',
      emissiveIntensity: 0.9,
    });
    const monBtnMesh = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 0.022), monitorLedMat);
    monBtnMesh.position.set(0.24, 0.095, 0.072);
    monGroup.add(monBtnMesh);
    group.add(monGroup);

    // ── 6. Digital Electron Counter Console (x = +1.12, z = +0.44) ──────────
    const ctrGroup = new THREE.Group();
    ctrGroup.name = 'ch4-electron-counter';
    ctrGroup.position.set(1.06, TABLE_Y, 0.44);
    ctrGroup.rotation.y = -0.35;

    const ctrBody = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.26, 0.24), anodizedMat);
    ctrBody.position.y = 0.13;
    ctrBody.castShadow = shadowsEnabled;
    ctrGroup.add(ctrBody);

    counterCanvas = document.createElement('canvas');
    counterCanvas.width = 384;
    counterCanvas.height = 200;
    counterCtx = counterCanvas.getContext('2d')!;
    counterTex = new THREE.CanvasTexture(counterCanvas);
    counterTex.colorSpace = THREE.SRGBColorSpace;

    const ctrFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.21),
      new THREE.MeshStandardMaterial({
        map: counterTex,
        emissiveMap: counterTex,
        emissive: new THREE.Color('#eef2f6'),
        emissiveIntensity: 0.55,
        roughness: 0.3,
      }),
    );
    ctrFace.position.set(0, 0.135, 0.123);
    ctrGroup.add(ctrFace);
    group.add(ctrGroup);

    // Ambient cleanroom dust motes (very subtle)
    const dustScale = chapterCtx.graphics.getDustParticleScale();
    if (dustScale > 0) {
      dustHandle = createDustMotes(
        Math.round(55 * dustScale),
        new THREE.Box3(new THREE.Vector3(-2.4, 0.8, -1.6), new THREE.Vector3(2.2, 2.7, 1.4)),
        dustTex,
      );
      group.add(dustHandle.points);
    }

    // Wire 3D interactables for direct click / E manipulation
    interactables = [
      {
        id: 'obj-ch4-emitter',
        mesh: emitBody,
        label: 'Electron Source (601 eV)',
        actionHint: beamActive ? 'Pause single-electron beam' : 'Start single-electron beam',
        enabled: true,
        stationId: 'ch4-overview',
        onInteract: () => {
          beamActive = !beamActive;
          chapterCtx.audio.playSwitchClack(false);
          syncUi();
        },
      },
      {
        id: 'obj-ch4-slit-left',
        mesh: shutterLeftMesh,
        label: 'Left Slit Shutter',
        actionHint: config.slitLeftOpen ? 'Close left slit' : 'Open left slit',
        enabled: true,
        stationId: 'ch4-slits',
        onInteract: () => toggleSlit('L'),
      },
      {
        id: 'obj-ch4-slit-right',
        mesh: shutterRightMesh,
        label: 'Right Slit Shutter',
        actionHint: config.slitRightOpen ? 'Close right slit' : 'Open right slit',
        enabled: true,
        stationId: 'ch4-slits',
        onInteract: () => toggleSlit('R'),
      },
      {
        id: 'obj-ch4-detector-coil',
        mesh: detectorCarriage,
        label: 'Which-Path Detector Coil',
        actionHint: 'Engage or retract inductive path coil',
        enabled: true,
        stationId: 'ch4-slits',
        onInteract: toggleDetector,
      },
      {
        id: 'obj-ch4-monitor-btn',
        mesh: monGroup,
        label: 'Detector Display Monitor',
        actionHint: 'Toggle monitor power (detector stays connected)',
        enabled: true,
        stationId: 'ch4-monitor',
        onInteract: toggleMonitor,
      },
      {
        id: 'obj-ch4-counter',
        mesh: ctrBody,
        label: 'Electron Counter (+200 Burst)',
        actionHint: 'Sample 200 more electrons immediately',
        enabled: true,
        stationId: 'ch4-screen',
        onInteract: () => {
          fireElectrons(200, true);
          syncUi();
          persistSnapshot();
        },
      },
      {
        id: 'obj-ch4-wall-board',
        mesh: board,
        label: 'Englert Duality Board',
        actionHint: 'Compare Copenhagen & Many-Worlds accounts',
        enabled: true,
        stationId: 'ch4-wall',
        onInteract: () => chapterCtx.openComparisonModal('empirical'),
      },
    ];

    return group;
  };

  return {
    id: 'ch4',
    getRoomBounds,
    getStations: () => STATIONS,
    getInteractiveObjects: () => interactables,

    mount(chapterCtx: ChapterContext): void {
      ctx = chapterCtx;
      root = buildModernLab(chapterCtx);
      chapterCtx.scene.background = new THREE.Color('#1d2329');
      chapterCtx.scene.fog = new THREE.Fog('#1d2329', 6.5, 16);
      chapterCtx.scene.add(root);

      chapterCtx.audio.setAmbience('cleanroom-hvac');
      chapterCtx.controller.goToStation('ch4-overview', true);

      controlsEl = buildQuickControls();
      chapterCtx.setQuickControls(controlsEl);

      // Restore last active Ch 04 scenario cleanly if already populated; default to B.
      const savedCh4 = chapterCtx.resultsDb.getState().ch4;
      const startScen: DoubleSlitScenarioId = savedCh4.activeScenario || 'B';
      const hasPrior = Boolean(savedCh4.scenarios[startScen]?.totalHits);
      selectScenario(startScen, !hasPrior);
      if (hasPrior) {
        beamActive = true;
      }
      chapterCtx.narration.trigger('ch4.enter');
      syncUi();
    },

    update(dt: number, elapsed: number): void {
      if (!ctx || !root) return;
      dustHandle?.update(dt, elapsed);
      audioPingCooldown = Math.max(0, audioPingCooldown - dt);

      // Smoothly animate mechanical slit shutters (open = raised above beamline, closed = blocking beam).
      if (shutterLeftMesh) {
        const targetY = config.slitLeftOpen ? BEAM_Y - TABLE_Y + 0.24 : BEAM_Y - TABLE_Y;
        shutterLeftMesh.position.y += (targetY - shutterLeftMesh.position.y) * Math.min(1, dt * 10);
      }
      if (shutterRightMesh) {
        const targetY = config.slitRightOpen ? BEAM_Y - TABLE_Y + 0.24 : BEAM_Y - TABLE_Y;
        shutterRightMesh.position.y += (targetY - shutterRightMesh.position.y) * Math.min(1, dt * 10);
      }

      // Smoothly slide which-path detector coil carriage proportionally to D (retracted when OFF!).
      if (detectorCarriage) {
        const dEff = config.detectorConnected ? distribution.distinguishabilityD : 0;
        const targetZ = config.detectorConnected
          ? BEAM_Z - 0.1 - (1 - dEff) * 0.15
          : BEAM_Z - 0.42;
        detectorCarriage.position.z += (targetZ - detectorCarriage.position.z) * Math.min(1, dt * 7);
      }

      // Subtle hardware indicator LEDs
      if (detectorLedMat) {
        if (config.detectorConnected) {
          detectorLedMat.color.set('#d4ad6b');
          detectorLedMat.emissive.set('#c99441');
          detectorLedMat.emissiveIntensity = 0.9 + Math.sin(elapsed * 4) * 0.18;
        } else {
          detectorLedMat.color.set('#465058');
          detectorLedMat.emissive.set('#000000');
          detectorLedMat.emissiveIntensity = 0;
        }
      }
      if (monitorLedMat) {
        if (config.monitorOn) {
          monitorLedMat.color.set('#89c2a8');
          monitorLedMat.emissive.set('#62a88a');
          monitorLedMat.emissiveIntensity = 0.8;
        } else {
          monitorLedMat.color.set('#6e5840');
          monitorLedMat.emissive.set('#5e4326');
          monitorLedMat.emissiveIntensity = 0.3;
        }
      }
      if (emitterGlowMat) {
        emitterGlowMat.emissiveIntensity = beamActive ? 1.45 + Math.sin(elapsed * 5) * 0.12 : 0.35;
      }

      // Subtle electron flight bead animation
      if (flightBead) {
        if (flightBeadProgress >= 0 && flightBeadProgress < 1) {
          flightBeadProgress += dt * 4.2;
          const t = Math.min(1, flightBeadProgress);
          flightBead.visible = true;
          flightBead.position.set(
            THREE.MathUtils.lerp(-1.32, SCREEN_X - 0.03, t),
            THREE.MathUtils.lerp(BEAM_Y, flightBeadTargetY, Math.max(0, (t - 0.35) / 0.65)),
            THREE.MathUtils.lerp(BEAM_Z, flightBeadTargetZ, Math.max(0, (t - 0.35) / 0.65)),
          );
        } else {
          flightBead.visible = false;
        }
      }

      // Live single-electron CDF sampling stream
      if (beamActive && (config.slitLeftOpen || config.slitRightOpen)) {
        emissionAccumulator += dt * emissionRate;
        const batch = Math.min(40, Math.floor(emissionAccumulator));
        if (batch > 0) {
          emissionAccumulator -= batch;
          fireElectrons(batch, batch <= 10 || audioPingCooldown <= 0);
        }
      }

      // Throttled UI + canvas + persistence updates for smooth Intel Iris Xe frame times
      uiSyncTimer += dt;
      if (uiSyncTimer >= 0.18) {
        uiSyncTimer = 0;
        refreshMonitorCanvas();
        refreshCounterCanvas();
        if (readoutPill) {
          readoutPill.textContent = `SCEN ${config.scenarioId} · n=${totalHits}`;
        }
        ctx.updateNotebook(buildNotebookState());
      }

      saveTimer += dt;
      if (saveDirty && saveTimer >= 2.5) {
        saveTimer = 0;
        persistSnapshot();
      }
    },

    getPhysicsSnapshot: () => ({
      scenarioId: config.scenarioId,
      slitLeftOpen: config.slitLeftOpen,
      slitRightOpen: config.slitRightOpen,
      detectorConnected: config.detectorConnected,
      monitorOn: config.monitorOn,
      distinguishabilityD: distribution.distinguishabilityD,
      visibilityV: distribution.visibilityV,
      dualitySum: distribution.dualitySum,
      helstromAccuracy: distribution.helstromAccuracy,
      emissionRate,
      beamActive,
      totalHits,
      leftSlitRecorded,
      rightSlitRecorded,
      recordedWithoutWatchingConfirmed,
      watchingWithoutDetectionConfirmed,
      completedScenarios: [...(ctx?.resultsDb.getState().ch4.completedScenarios ?? [])],
    }),

    setDebugState: (patch: Record<string, unknown>) => {
      if (typeof patch.scenarioId === 'string' && SCENARIO_ORDER.includes(patch.scenarioId as DoubleSlitScenarioId)) {
        selectScenario(patch.scenarioId as DoubleSlitScenarioId, patch.resetCounts !== false);
      }
      if (typeof patch.distinguishabilityD === 'number') {
        setDistinguishability(patch.distinguishabilityD);
      }
      if (typeof patch.monitorOn === 'boolean' && patch.monitorOn !== config.monitorOn) {
        toggleMonitor();
      }
      if (typeof patch.beamActive === 'boolean') {
        beamActive = patch.beamActive;
        syncUi();
      }
      if (typeof patch.fireCount === 'number' && patch.fireCount > 0) {
        fireElectrons(Math.min(5000, Math.floor(patch.fireCount)), false);
        syncUi();
        persistSnapshot();
      }
    },

    dispose(): void {
      if (saveDirty) {
        persistSnapshot();
      }
      if (ctx) {
        ctx.scene.fog = null;
        if (controlsEl) {
          ctx.setQuickControls(null);
        }
        ctx.audio.setAmbience('none');
      }
      if (root) {
        root.parent?.remove(root);
        disposeObjectTree(root);
      }
      phosphorTex?.dispose();
      monitorTex?.dispose();
      counterTex?.dispose();
      root = null;
      dustHandle = null;
      controlsEl = null;
      interactables = [];
      scenarioBtns.clear();
      rateBtns.clear();
      shutterLeftMesh = null;
      shutterRightMesh = null;
      detectorCarriage = null;
      detectorLedMat = null;
      monitorLedMat = null;
      emitterGlowMat = null;
      flightBead = null;
      phosphorCanvas = null;
      phosphorCtx = null;
      phosphorTex = null;
      monitorCanvas = null;
      monitorCtx = null;
      monitorTex = null;
      counterCanvas = null;
      counterCtx = null;
      counterTex = null;
      beamBtn = null;
      monitorBtn = null;
      detectorBtn = null;
      slitLeftBtn = null;
      slitRightBtn = null;
      dSlider = null;
      dLabel = null;
      readoutPill = null;
      ctx = null;
    },
  };
}
