// Phase 4: Experience 03 — Copenhagen Interpretation ("The Moment of Measurement")
// Inspired by the historical tradition linked with Niels Bohr, Werner Heisenberg, and textbook
// Dirac–von Neumann projection accounts.
// Features an early-20th-century Nordic daylight Copenhagen laboratory, genuine quantumState.ts
// qubit/Born-rule/collapse calculations, full 8-step measurement loop (prepare, select basis,
// inspect Born distribution, measure, observe textbook collapse model, repeat same basis for
// 100% repeatability, switch complementary basis, compare empirical vs Born stats), lazy Ch 01
// Schrödinger's Cat revisit carryover, and Copenhagen vs. Many-Worlds comparison modal.

import * as THREE from 'three';
import { mulberry32 } from '../physics/decay';
import {
  CH3_NO_CONSCIOUSNESS_DISCLAIMER,
  HISTORICAL_COPENHAGEN_VARIANTS,
  getEpistemicBadge,
} from '../physics/interpretations';
import {
  anglesFromState,
  blochVector,
  measureProbabilities,
  performMeasurement,
  stateFromAngles,
  toMeasurementBasis,
  type BasisProbabilities,
  type QubitState,
} from '../physics/quantumState';
import { getReferencesForChapter } from '../physics/references';
import {
  ensureCh1SealedBox,
  type Ch3BasisId,
  type Ch3OutcomeLabel,
  type SealedBoxRecord,
} from '../physics/resultsDb';
import type {
  ChapterContext,
  ChapterModule,
  Interactable,
  NotebookState,
  RoomBounds,
  StationDefinition,
} from '../core/types';
import {
  buildBankersLamp,
  buildBookshelf,
  buildInkwellAndQuill,
  buildPaperStack,
  buildPendulumClock,
  createDustMotes,
  createSoftContactShadow,
  createVolumetricCone,
  disposeObjectTree,
  type BankersLampHandle,
  type DustMotesHandle,
  type PendulumClockHandle,
} from '../core/roomHelpers';
import {
  createBrassPlaqueTexture,
  createBrushedBrassTextureSet,
  createCh3AnalyzerScaleTexture,
  createCh3InstituteChalkboardTexture,
  createCh3PlacardTexture,
  createCh3ProbMeterDialTexture,
  createClockDialTexture,
  createContactShadowTexture,
  createCopenhagenWindowTexture,
  createDustMoteTexture,
  createParchmentTexture,
  createParquetTextureSet,
  createPlasterWallTextureSet,
  createWalnutTextureSet,
  drawCh3CatRevisitCanvas,
  drawCh3CounterConsoleCanvas,
  type PbrTextureSet,
} from '../core/textures';

const ROOM_W = 7.4;
const ROOM_D = 5.8;
const ROOM_H = 3.55;
const BENCH_Y = 0.78;
const BENCH_Z = -0.58;
const RAIL_Y = 1.05;
const RAIL_Z = -0.55;

type PrepPresetId = 'zero' | 'one' | 'plus' | 'minus' | 'plusi' | 'custom';

interface PrepPresetSpec {
  id: PrepPresetId;
  dbPreset: 'zero' | 'plus' | 'custom';
  label: string;
  thetaRad: number;
  phiRad: number;
}

const PREP_PRESETS: ReadonlyArray<PrepPresetSpec> = Object.freeze([
  { id: 'plus', dbPreset: 'plus', label: '|+⟩', thetaRad: Math.PI / 2, phiRad: 0 },
  { id: 'zero', dbPreset: 'zero', label: '|0⟩', thetaRad: 0, phiRad: 0 },
  { id: 'one', dbPreset: 'custom', label: '|1⟩', thetaRad: Math.PI, phiRad: 0 },
  { id: 'minus', dbPreset: 'custom', label: '|−⟩', thetaRad: Math.PI / 2, phiRad: Math.PI },
  { id: 'plusi', dbPreset: 'custom', label: '|+i⟩', thetaRad: Math.PI / 2, phiRad: Math.PI / 2 },
]);

interface EnsembleBucket {
  basisId: Ch3BasisId;
  gammaDeg: number;
  prepKey: string;
  total: number;
  plusCount: number;
  theoPlus: number;
}

function fmtPct(p: number, digits = 1): string {
  return `${(Math.max(0, Math.min(1, p)) * 100).toFixed(digits)}%`;
}

function radToDeg(rad: number): number {
  return Math.round((rad * 180) / Math.PI);
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function basisDisplayLabel(basis: Ch3BasisId, gammaRad: number): string {
  return basis === 'gamma' ? `XZ(${radToDeg(gammaRad)}°)` : basis;
}

function ketLabel(lbl: Ch3OutcomeLabel): string {
  return `|${lbl === 'gamma+' ? 'γ+' : lbl === 'gamma-' ? 'γ−' : lbl === '-' ? '−' : lbl}⟩`;
}

function inferPresetId(thetaRad: number, phiRad: number): PrepPresetId {
  const wrapPhi = ((phiRad % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  for (const p of PREP_PRESETS) {
    if (Math.abs(thetaRad - p.thetaRad) < 0.025) {
      if (p.thetaRad < 0.025 || p.thetaRad > Math.PI - 0.025) return p.id;
      const dPhi = Math.abs(wrapPhi - p.phiRad);
      if (dPhi < 0.03 || Math.abs(dPhi - 2 * Math.PI) < 0.03) return p.id;
    }
  }
  return 'custom';
}

function formatComplex(re: number, im: number): string {
  const r = Math.abs(re) < 0.005 ? 0 : re;
  const i = Math.abs(im) < 0.005 ? 0 : im;
  if (i === 0) return r.toFixed(2);
  if (r === 0) return `${i >= 0 ? '' : '−'}${Math.abs(i).toFixed(2)}i`;
  return `${r.toFixed(2)}${i >= 0 ? '+' : '−'}${Math.abs(i).toFixed(2)}i`;
}

function makeRoomBounds(): RoomBounds {
  return {
    minX: -ROOM_W / 2 + 0.55,
    maxX: ROOM_W / 2 - 0.55,
    minZ: -ROOM_D / 2 + 0.55,
    maxZ: ROOM_D / 2 - 0.55,
    floorY: 0,
    eyeHeight: 1.56,
    obstacles: [
      // Main optical bench table
      new THREE.Box3(new THREE.Vector3(-1.55, 0, -1.28), new THREE.Vector3(1.55, 1.4, 0.14)),
      // Miniature Ch 01 cat revisit pedestal
      new THREE.Box3(new THREE.Vector3(-2.38, 0, -1.20), new THREE.Vector3(-1.58, 1.5, -0.35)),
      // Flanking bookshelves
      new THREE.Box3(new THREE.Vector3(-3.08, 0, -2.88), new THREE.Vector3(-1.82, 2.5, -2.28)),
      new THREE.Box3(new THREE.Vector3(1.82, 0, -2.88), new THREE.Vector3(3.08, 2.5, -2.28)),
    ],
  };
}

function getStations(): StationDefinition[] {
  return [
    {
      id: 'ch3-overview',
      label: 'Lab Overview',
      position: [0.56, 1.58, 2.02],
      lookAt: [0.22, 1.04, -0.68],
      fov: 50,
      hint: 'Prepare a qubit state, rotate the analyzer, inspect Born odds, and pull the firing lever.',
    },
    {
      id: 'ch3-source',
      label: 'Prep Source',
      position: [-0.94, 1.32, 0.58],
      lookAt: [-0.58, 1.04, -0.68],
      fov: 48,
      hint: 'Click the emitter to cycle states, or tune θ and φ in the controls bar.',
    },
    {
      id: 'ch3-analyzer',
      label: 'Analyzer & Meters',
      position: [0.32, 1.32, 0.62],
      lookAt: [0.36, 1.04, -0.64],
      fov: 48,
      hint: 'Rotate the Stern–Gerlach ring (Z/X/Y/γ), pull Fire Gate, and compare empirical vs Born meters.',
    },
    {
      id: 'ch3-cat',
      label: 'Cat Revisit Plinth',
      position: [-1.14, 1.38, 0.44],
      lookAt: [-1.96, 1.08, -0.78],
      fov: 46,
      hint: "Revisit your exact saved Schrödinger's Cat outcome through the Copenhagen lens.",
    },
    {
      id: 'ch3-chalkboard',
      label: 'Chalkboard',
      position: [0.28, 1.92, 0.50],
      lookAt: [0.14, 1.98, -2.84],
      fov: 50,
      hint: 'Click the chalkboard to open the Copenhagen vs. Many-Worlds comparison modal.',
    },
  ];
}

export function createCh3Copenhagen(): ChapterModule {
  let ctx: ChapterContext | null = null;
  let root: THREE.Group | null = null;
  let dustHandle: DustMotesHandle | null = null;
  let clockHandle: PendulumClockHandle | null = null;
  let deskLamp: BankersLampHandle | null = null;
  let sunLight: THREE.DirectionalLight | null = null;
  let hemiLight: THREE.HemisphereLight | null = null;
  let windowCone: THREE.Mesh | null = null;

  // Interactive 3D refs
  let emitterGroup: THREE.Group | null = null;
  let emitterDialNeedle: THREE.Group | null = null;
  let emitterCoreMat: THREE.MeshStandardMaterial | null = null;
  let analyzerGroup: THREE.Group | null = null;
  let analyzerDrumPivot: THREE.Group | null = null;
  let analyzerFrontPointer: THREE.Group | null = null;
  let analyzerYCoilGroup: THREE.Group | null = null;
  let blochChamberGroup: THREE.Group | null = null;
  let blochVecPivot: THREE.Group | null = null;
  let blochGhostPivot: THREE.Group | null = null;
  let blochGhostMat: THREE.MeshStandardMaterial | null = null;
  let blochAxisPivot: THREE.Group | null = null;
  let blochYAxisDot: THREE.Mesh | null = null;
  let leverGroup: THREE.Group | null = null;
  let leverPivot: THREE.Group | null = null;
  let probMetersGroup: THREE.Group | null = null;
  let meterPlusNeedle: THREE.Group | null = null;
  let meterMinusNeedle: THREE.Group | null = null;
  let outcomeGroup: THREE.Group | null = null;
  let outcomeNeedlePivot: THREE.Group | null = null;
  let outcomePlusLampMat: THREE.MeshStandardMaterial | null = null;
  let outcomeMinusLampMat: THREE.MeshStandardMaterial | null = null;
  let counterGroup: THREE.Group | null = null;
  let tubeFilamentMats: THREE.MeshStandardMaterial[] = [];
  let catPlinthGroup: THREE.Group | null = null;
  let chalkboardMesh: THREE.Group | null = null;
  let pulseMesh: THREE.Mesh | null = null;
  let pulseMat: THREE.MeshStandardMaterial | null = null;

  // Dynamic CanvasTextures
  let counterCanvas: HTMLCanvasElement | null = null;
  let counterCtx: CanvasRenderingContext2D | null = null;
  let counterTex: THREE.CanvasTexture | null = null;
  let catCanvas: HTMLCanvasElement | null = null;
  let catCtx: CanvasRenderingContext2D | null = null;
  let catTex: THREE.CanvasTexture | null = null;

  let textureSets: PbrTextureSet[] = [];
  let standaloneTextures: THREE.Texture[] = [];
  let sharedGeometries: THREE.BufferGeometry[] = [];
  let sharedMaterials: THREE.Material[] = [];
  let interactables: Interactable[] = [];
  let controlsRoot: HTMLDivElement | null = null;

  // Quantum & experimental state
  let prepPreset: PrepPresetId = 'plus';
  let prepThetaRad = Math.PI / 2;
  let prepPhiRad = 0;
  let activeBasis: Ch3BasisId = 'Z';
  let gammaRad = Math.PI / 3;

  let currentState: QubitState = stateFromAngles(Math.PI / 2, 0);
  let hasCollapsed = false;
  let lastCollapsedOutcome: 0 | 1 | null = null;
  let lastOutcomeLabel: Ch3OutcomeLabel | null = null;
  let lastMeasuredBasis: Ch3BasisId | null = null;
  let lastMeasuredGammaDeg = 60;
  let lastTrialId: string | null = null;

  let repeatStreak = 0;
  let seedCounter = 1927;
  let trialCounter = 0;
  let ensembleBuckets = new Map<string, EnsembleBucket>();
  let totalBatchRuns = 0;
  let revisitedCatBox: SealedBoxRecord | null = null;
  let revisitedCatIsFallback = false;
  let revisitedCatOpen = false;
  let comparisonOpened = false;

  // 8-step completion flags
  let stepPrepared = false;
  let stepBasisSelected = false;
  let stepInspectedProbs = false;
  let stepMeasured = false;
  let stepObservedCollapse = false;
  let stepRepeatedSame = false;
  let stepChangedBasisAfterCollapse = false;
  let stepComparedEmpirical = false;

  // Animation states
  let leverPull = 0;
  let leverTarget = 0;
  let pulseProgress = -1; // -1 idle, 0..1 traveling from source to outcome
  let pulseOutcome: 0 | 1 = 0;
  let analyzerAngleCurrent = 0;
  let needlePlusNorm = 0.5;
  let needleMinusNorm = 0.5;
  let outcomeNeedleCurrent = 0;
  let outcomeNeedleTarget = 0;
  let displayedBloch = new THREE.Vector3(1, 0, 0);
  let ghostBloch = new THREE.Vector3(1, 0, 0);
  let ghostOpacity = 0;

  let cancelPulseTimer: (() => void) | null = null;
  let cancelLeverTimer: (() => void) | null = null;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    sharedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    sharedMaterials.push(m);
    return m;
  };

  const getPrepKey = (): string => `${radToDeg(prepThetaRad)}:${radToDeg(prepPhiRad)}`;

  const getBucketKey = (prepKey: string, basisId: Ch3BasisId, gDeg: number): string =>
    basisId === 'gamma' ? `${prepKey}|gamma:${gDeg}` : `${prepKey}|${basisId}`;

  const getPreparedState = (): QubitState => stateFromAngles(prepThetaRad, prepPhiRad);

  const getActiveProbs = (): BasisProbabilities =>
    measureProbabilities(currentState, toMeasurementBasis(activeBasis, gammaRad));

  const getPreparedProbs = (): BasisProbabilities =>
    measureProbabilities(getPreparedState(), toMeasurementBasis(activeBasis, gammaRad));

  const getCurrentBucket = (): EnsembleBucket => {
    const pk = getPrepKey();
    const gDeg = radToDeg(gammaRad);
    const key = getBucketKey(pk, activeBasis, gDeg);
    const existing = ensembleBuckets.get(key);
    if (existing) return existing;
    const p = getPreparedProbs();
    return {
      basisId: activeBasis,
      gammaDeg: gDeg,
      prepKey: pk,
      total: 0,
      plusCount: 0,
      theoPlus: p.pPlus,
    };
  };

  const recordInEnsemble = (basisId: Ch3BasisId, gDeg: number, prepKey: string, outcomeIndex: 0 | 1, theoPlus: number): void => {
    const key = getBucketKey(prepKey, basisId, gDeg);
    const cur = ensembleBuckets.get(key) ?? {
      basisId,
      gammaDeg: gDeg,
      prepKey,
      total: 0,
      plusCount: 0,
      theoPlus,
    };
    cur.total += 1;
    if (outcomeIndex === 0) cur.plusCount += 1;
    cur.theoPlus = theoPlus;
    ensembleBuckets.set(key, cur);
  };

  const recordBasisComparisonIfReady = (): void => {
    if (!ctx) return;
    const pk = getPrepKey();
    const withData = [...ensembleBuckets.values()].filter((b) => b.prepKey === pk && b.total >= 5);
    if (withData.length < 2) return;
    const a = withData[0];
    const b = withData[withData.length - 1];
    ctx.resultsDb.recordCh3BasisComparison({
      id: `cmp-${Date.now().toString(36)}-${a.basisId}-${b.basisId}`,
      basisA: a.basisId,
      basisB: b.basisId,
      trialsA: a.total,
      trialsB: b.total,
      empiricalFracA0: a.plusCount / Math.max(1, a.total),
      empiricalFracB0: b.plusCount / Math.max(1, b.total),
      theoreticalFracA0: a.theoPlus,
      theoreticalFracB0: b.theoPlus,
      recordedAtIso: new Date().toISOString(),
    });
  };

  const countCompletedSteps = (): number => {
    let n = 0;
    if (stepPrepared) n += 1;
    if (stepBasisSelected) n += 1;
    if (stepInspectedProbs) n += 1;
    if (stepMeasured) n += 1;
    if (stepObservedCollapse) n += 1;
    if (stepRepeatedSame) n += 1;
    if (stepChangedBasisAfterCollapse) n += 1;
    if (stepComparedEmpirical) n += 1;
    return n;
  };

  const getCurrentObjective = (): string => {
    if (!stepPrepared) return 'Prepare a particle state (|0⟩, |1⟩, |+⟩, |−⟩, |+i⟩, or custom θ/φ).';
    if (!stepBasisSelected) return 'Select a measurement arrangement / basis (Z, X, Y, or rotated γ).';
    if (!stepInspectedProbs) return 'Inspect the Born-rule distribution on the galvanometers or notebook SVG.';
    if (!stepMeasured) return 'Pull the brass Fire Gate lever (or click Measure) to register an outcome.';
    if (!stepRepeatedSame) return 'Click Repeat Same (or Measure again) in the SAME basis to verify 100% repeatability.';
    if (!stepChangedBasisAfterCollapse) return 'Switch to a complementary basis (e.g., Z → X) and measure again.';
    if (!stepComparedEmpirical) return 'Run 20 Shots to compare empirical counts against Born-rule predictions.';
    return 'Revisit your saved Ch 01 cat outcome and open Copenhagen vs. Many-Worlds comparison.';
  };

  const nextRng = (): { rng: () => number; seed: number } => {
    seedCounter = (seedCounter + 1013) >>> 0;
    const seed = (seedCounter ^ ((Date.now() & 0xffff) << 8)) >>> 0;
    return { rng: mulberry32(seed), seed };
  };

  const physicsToSceneBloch = (bx: number, by: number, bz: number): THREE.Vector3 =>
    // Map physics Bloch (x right, z up, y out toward viewer) into Three.js right-handed axes.
    new THREE.Vector3(bx, bz, by);

  const orientPivotAlong = (pivot: THREE.Object3D, dir: THREE.Vector3): void => {
    const up = new THREE.Vector3(0, 1, 0);
    const n = dir.clone();
    if (n.lengthSq() < 1e-8) {
      pivot.quaternion.identity();
      return;
    }
    n.normalize();
    pivot.quaternion.setFromUnitVectors(up, n);
  };

  const redrawCounterCanvas = (): void => {
    if (!counterCtx || !counterCanvas || !counterTex) return;
    const probs = getActiveProbs();
    const prepProbs = getPreparedProbs();
    const bucket = getCurrentBucket();
    drawCh3CounterConsoleCanvas(counterCtx, counterCanvas.width, counterCanvas.height, {
      basisLabel: basisDisplayLabel(activeBasis, gammaRad),
      labelPlus: probs.labelPlus === 'gamma+' ? 'γ+' : probs.labelPlus,
      labelMinus: probs.labelMinus === 'gamma-' ? 'γ−' : probs.labelMinus === '-' ? '−' : probs.labelMinus,
      empPlus: bucket.plusCount,
      empMinus: Math.max(0, bucket.total - bucket.plusCount),
      theoPlus: prepProbs.pPlus,
      theoMinus: prepProbs.pMinus,
      repeatStreak,
      lastOutcome: lastOutcomeLabel ?? '—',
      collapsed: hasCollapsed,
    });
    counterTex.needsUpdate = true;
  };

  const redrawCatPlaque = (): void => {
    if (!catCtx || !catCanvas || !catTex) return;
    drawCh3CatRevisitCanvas(
      catCtx,
      catCanvas.width,
      catCanvas.height,
      revisitedCatBox
        ? {
            boxId: revisitedCatBox.boxId,
            halfLifeSec: revisitedCatBox.halfLifeSec,
            durationSec: revisitedCatBox.durationSec,
            decayProbability: revisitedCatBox.decayProbability,
            outcome: revisitedCatBox.outcome,
            isFallback: revisitedCatIsFallback,
          }
        : null,
    );
    catTex.needsUpdate = true;
  };

  const persistPrefs = (): void => {
    if (!ctx) return;
    const presetMeta = PREP_PRESETS.find((p) => p.id === prepPreset);
    ctx.resultsDb.setCh3Preferences({
      lastPreparedState: {
        preset: presetMeta ? presetMeta.dbPreset : 'custom',
        thetaRad: prepThetaRad,
        phiRad: prepPhiRad,
      },
      lastBasis: activeBasis,
      lastGammaRad: gammaRad,
      revisitedCh1BoxId: revisitedCatBox?.boxId ?? null,
      comparisonModalOpened: comparisonOpened,
    });
    ctx.saveStore.save();
  };

  const maybeTriggerHistoricalNote = (): void => {
    if (!ctx) return;
    if (trialCounter >= 3) {
      ctx.narration.trigger('ch3.historical_note');
    }
  };

  const syncInteractables = (): void => {
    const bLabel = basisDisplayLabel(activeBasis, gammaRad);
    const repeatHint = hasCollapsed && lastMeasuredBasis === activeBasis ? ' · Repeat same basis' : '';
    for (const item of interactables) {
      if (item.id === 'obj-ch3-prep-source') {
        const pLbl = PREP_PRESETS.find((p) => p.id === prepPreset)?.label ?? `θ=${radToDeg(prepThetaRad)}°`;
        item.label = `Particle Source (${pLbl})`;
      } else if (item.id === 'obj-ch3-analyzer-ring') {
        item.label = `Analyzer Ring (${bLabel})`;
      } else if (item.id === 'obj-ch3-measure-btn') {
        item.label = `Fire Gate (${bLabel}${repeatHint})`;
      } else if (item.id === 'obj-ch3-collapse-chamber') {
        item.label = hasCollapsed
          ? `Bloch Model: Collapsed → ${lastOutcomeLabel ? ketLabel(lastOutcomeLabel) : '?'}`
          : 'Bloch Model (Textbook Collapse)';
      } else if (item.id === 'obj-ch3-cat-revisit') {
        item.label = revisitedCatBox
          ? `Ch 01 Box (${revisitedCatBox.outcome.toUpperCase()})`
          : 'Ch 01 Cat Revisit Plinth';
      }
    }
  };

  const pushNotebook = (): void => {
    if (!ctx) return;
    const probs = getActiveProbs();
    const prepProbs = getPreparedProbs();
    const bv = blochVector(currentState);
    const bucket = getCurrentBucket();
    const completed = countCompletedSteps();
    const bLabel = basisDisplayLabel(activeBasis, gammaRad);

    const activeOutcomeLine =
      hasCollapsed && lastOutcomeLabel
        ? `Textbook Model: collapsed to ${ketLabel(lastOutcomeLabel)}`
        : `Ready — pre-measurement Born odds in ${bLabel}`;

    const empSummary =
      bucket.total > 0
        ? `${bucket.plusCount} / ${bucket.total} (${fmtPct(bucket.plusCount / bucket.total, 0)})`
        : '— (fire or Run 20)';

    const catReading = revisitedCatBox
      ? `${revisitedCatBox.outcome.toUpperCase()} (${revisitedCatBox.boxId})`
      : 'Not opened yet';

    const state: NotebookState = {
      chapterId: 'ch3',
      chapterNumber: '03',
      title: 'The Moment of Measurement',
      subtitle: 'Copenhagen Tradition — Bohr & Heisenberg',
      era: 'Copenhagen, c. 1927',
      badge: getEpistemicBadge('interpretation'),
      secondaryBadges: [
        getEpistemicBadge('established-phenomenon', 'Born rule statistics and basis repeatability'),
        getEpistemicBadge('educational-visualization', 'Bloch sphere and textbook collapse model'),
      ],
      disclaimerBanner: {
        kind: 'no-consciousness',
        text: CH3_NO_CONSCIOUSNESS_DISCLAIMER,
      },
      objective: getCurrentObjective(),
      stepProgress: {
        current: completed,
        total: 8,
        label: `Step ${completed} / 8`,
      },
      explanation: hasCollapsed && lastOutcomeLabel
        ? `The apparatus registered ${ketLabel(lastOutcomeLabel)}. Re-measuring in ${bLabel} repeats 100%; switching basis restores probabilities via the Born rule.`
        : `Before measurement, amplitudes give Born probabilities P(mₖ) = |⟨mₖ|ψ⟩|². Changing basis reveals complementarity—never sharp Z and X together.`,
      diagram: revisitedCatOpen && revisitedCatBox
        ? {
            kind: 'cat-revisit',
            outcome: revisitedCatBox.outcome,
            decayProb: revisitedCatBox.decayProbability,
            lens: 'copenhagen',
          }
        : {
            kind: 'bloch-born',
            blochX: bv.x,
            blochY: bv.y,
            blochZ: bv.z,
            basis: activeBasis,
            gammaRad,
            labelPlus: probs.labelPlus === 'gamma+' ? 'γ+' : probs.labelPlus,
            labelMinus: probs.labelMinus === 'gamma-' ? 'γ−' : probs.labelMinus === '-' ? '−' : probs.labelMinus,
            probPlus: hasCollapsed ? probs.pPlus : prepProbs.pPlus,
            probMinus: hasCollapsed ? probs.pMinus : prepProbs.pMinus,
            empiricalPlus: bucket.plusCount,
            empiricalTotal: bucket.total,
            collapsedOutcome: lastCollapsedOutcome,
          },
      readings: [
        {
          id: 'ch3-read-state',
          label: 'State |ψ⟩',
          value: hasCollapsed && lastOutcomeLabel
            ? `${ketLabel(lastOutcomeLabel)} (collapsed)`
            : `${PREP_PRESETS.find((p) => p.id === prepPreset)?.label ?? 'Custom'} (θ=${radToDeg(prepThetaRad)}°, φ=${radToDeg(prepPhiRad)}°)`,
          tone: hasCollapsed ? 'warm' : 'neutral',
          mono: true,
        },
        {
          id: 'ch3-read-amps',
          label: 'Amplitudes (α, β)',
          value: `(${formatComplex(currentState.alpha.re, currentState.alpha.im)}, ${formatComplex(currentState.beta.re, currentState.beta.im)})`,
          mono: true,
        },
        {
          id: 'ch3-read-born',
          label: `Born odds (${bLabel})`,
          value: `${fmtPct(probs.pPlus)} / ${fmtPct(probs.pMinus)}`,
          tone: 'slate',
          mono: true,
        },
        {
          id: 'ch3-read-status',
          label: 'Collapse model',
          value: activeOutcomeLine,
          tone: hasCollapsed ? 'amber' : 'neutral',
        },
        {
          id: 'ch3-read-streak',
          label: 'Same-basis streak',
          value: `${repeatStreak}`,
          tone: repeatStreak >= 2 ? 'alive' : 'neutral',
          mono: true,
        },
        {
          id: 'ch3-read-emp',
          label: `Empirical ${ketLabel(probs.labelPlus)}`,
          value: empSummary,
          mono: true,
        },
        {
          id: 'ch3-read-cat',
          label: 'Ch 01 cat box',
          value: catReading,
          tone: revisitedCatBox ? (revisitedCatBox.outcome === 'alive' ? 'alive' : 'dead') : 'neutral',
        },
      ],
      discoveries: [
        {
          id: 'ch3-d-wavefn',
          label: '1. Prepare wave function |ψ(θ, φ)⟩',
          unlocked: stepPrepared,
          category: 'mathematical-prediction',
          detail: 'Complex amplitudes encode both magnitudes and relative phase.',
        },
        {
          id: 'ch3-d-basis',
          label: '2. Select basis & complementarity',
          unlocked: stepBasisSelected,
          category: 'interpretation',
          detail: 'Z, X, Y, and XZ(γ) represent incompatible experimental arrangements.',
        },
        {
          id: 'ch3-d-born',
          label: '3. Inspect Born-rule probabilities',
          unlocked: stepInspectedProbs,
          category: 'established-phenomenon',
          detail: 'P(mₖ) = |⟨mₖ|ψ⟩|² matches observed laboratory statistics.',
        },
        {
          id: 'ch3-d-measure',
          label: '4–5. Register outcome & textbook collapse',
          unlocked: stepMeasured && stepObservedCollapse,
          category: 'interpretation',
          detail: 'Projective collapse updates the mathematical state — not a claim of human eyesight.',
        },
        {
          id: 'ch3-d-repeat',
          label: '6. Repeat same basis (100% locked)',
          unlocked: stepRepeatedSame,
          category: 'established-phenomenon',
          detail: 'Once measured along one axis, repeating that axis yields the same result.',
        },
        {
          id: 'ch3-d-switch',
          label: '7. Switch basis (probabilities return)',
          unlocked: stepChangedBasisAfterCollapse,
          category: 'established-phenomenon',
          detail: 'No particle holds sharp simultaneous Z and X values.',
        },
        {
          id: 'ch3-d-compare',
          label: '8. Compare empirical vs. Born rule',
          unlocked: stepComparedEmpirical,
          category: 'mathematical-prediction',
          detail: 'Fresh shots converge toward Born weights; Copenhagen and Many-Worlds share identical odds.',
        },
        {
          id: 'ch3-d-variants',
          label: 'Historical viewpoints (not one creed)',
          unlocked: trialCounter >= 3 || comparisonOpened || revisitedCatOpen,
          category: 'interpretation',
          detail: 'Bohr, Heisenberg, and textbook von Neumann projection differ sharply.',
        },
      ],
      equations: [
        {
          id: 'ch3-eq-state',
          label: 'Pure Two-Level Wave Function',
          expression: '|ψ(θ, φ)⟩ = cos(θ/2)|0⟩ + e^(iφ) sin(θ/2)|1⟩',
          plainMeaning: 'Complex probability amplitudes α and β satisfy |α|² + |β|² = 1; relative phase φ shows up outside the Z basis.',
          optional: true,
        },
        {
          id: 'ch3-eq-born',
          label: 'The Born Rule (1926)',
          expression: 'P(mₖ) = |⟨mₖ|ψ⟩|² = (1 ± n̂ · r⃗) / 2',
          plainMeaning: 'Squaring the inner-product amplitude gives the probability of each discrete outcome along analyzer axis n̂.',
          optional: true,
        },
        {
          id: 'ch3-eq-gamma',
          label: 'Rotated XZ(γ) Basis',
          expression: 'σ̂_γ = sin(γ) σ̂ₓ + cos(γ) σ̂_z  ⇒  P(γ+) = (1 + x sin γ + z cos γ) / 2',
          plainMeaning: 'Smoothly interpolates between Z (γ = 0°) and X (γ = 90°).',
          optional: true,
        },
        {
          id: 'ch3-eq-luders',
          label: 'Textbook Projection Postulate (Lüders)',
          expression: '|ψ⟩  →  |mₖ⟩   (up to global phase)',
          plainMeaning: 'An ideal measurement update ensuring 100% repeatability when the exact same basis is measured again.',
          optional: true,
        },
      ],
      reflectionQuestion:
        'If Copenhagen and Many-Worlds predict identical Born-rule frequencies on every dial here, what actually qualifies as a measurement—and why do physicists still disagree about what happens between the numbers?',
      goDeeper: [
        {
          id: 'ch3-gd-variants',
          heading: 'Copenhagen Is Several Historical Viewpoints — Not One Creed',
          badge: 'interpretation',
          body: HISTORICAL_COPENHAGEN_VARIANTS.map((v) => `${v.thinker} (${v.era}): ${v.summary}${v.caution ? ` ${v.caution}` : ''}`).join('\n\n'),
        },
        {
          id: 'ch3-gd-nomyth',
          heading: 'Why Human Consciousness & Eyesight Are NOT Required',
          badge: 'established-phenomenon',
          body: 'A common pop-science myth claims that looking at a particle with human eyes or consciousness collapses the wave function. Physics says otherwise: any irreversible macroscopic registration in a physical apparatus (such as a Geiger discharge or photographic plate) records the outcome whether or not any human is present. Modern scholarship (e.g., Laudisa 2025) also cautions against reading a literal consciousness-collapse claim into von Neumann (1932).',
        },
        {
          id: 'ch3-gd-comp',
          heading: 'Complementarity, Basis & Non-Commuting Observables',
          badge: 'mathematical-prediction',
          body: 'Because the Pauli operators σ̂ₓ and σ̂_z do not commute ([σ̂ₓ, σ̂_z] = 2iσ̂_y ≠ 0), no single quantum state is simultaneously an eigenstate of both Z and X. Bohr framed this as complementarity: mutually exclusive experimental arrangements define what properties can be sharply reported.',
          equation: 'Δσ̂ₓ · Δσ̂_z ≥ |⟨σ̂_y⟩|',
        },
        {
          id: 'ch3-gd-cat',
          heading: "Revisit: Schrödinger's Cat Through Copenhagen",
          badge: 'thought-experiment',
          body: revisitedCatBox
            ? `Your exact saved box (${revisitedCatBox.boxId}) had T½=${revisitedCatBox.halfLifeSec}s, t=${revisitedCatBox.durationSec}s, P(decay)=${fmtPct(revisitedCatBox.decayProbability)}, and locked outcome ${revisitedCatBox.outcome.toUpperCase()}. No real cat was ever used. Under Bohr's approach, classical terms apply to the apparatus record; under textbook projection, the state updates upon irreversible amplification in the Geiger detector — never waiting on human eyesight.`
            : 'Click Revisit Cat to load your exact saved Ch 01 sealed box (or initialize the deterministic seed-1935 fallback if entering directly). Copenhagen attributes the definite record to physical detector amplification, never to human consciousness.',
        },
        {
          id: 'ch3-gd-epistemic',
          heading: 'Where Textbook Collapse Leaves Open Questions',
          badge: 'open-question',
          body: 'The textbook projection rule works brilliantly as a predictive recipe, yet leaves the Heisenberg cut unspecified: precisely where, when, and by what physical mechanism does continuous unitary evolution give way to a single definite outcome? That open question is the quantum measurement problem.',
        },
      ],
      references: [...getReferencesForChapter('ch3')],
      actions: [
        {
          id: 'ch3-nb-revisit-btn',
          label: revisitedCatOpen ? 'Show Bloch Diagram' : "Revisit Schrödinger's Cat",
          variant: 'secondary',
          onClick: () => {
            if (revisitedCatOpen) {
              revisitedCatOpen = false;
              pushNotebook();
            } else {
              handleRevisitCat();
            }
          },
        },
        {
          id: 'ch3-nb-compare-btn',
          label: 'Compare: Copenhagen vs. Many-Worlds',
          variant: 'primary',
          onClick: () => handleOpenComparison(),
        },
        {
          id: 'ch3-nb-ch4-btn',
          label: 'Next: Double-Slit Lab (Ch 04)',
          variant: 'subtle',
          onClick: () => {
            void ctx?.navigateToChapter('ch4');
          },
        },
      ],
    };

    ctx.updateNotebook(state);
  };

  const renderQuickControls = (): void => {
    if (!ctx) return;
    if (!controlsRoot) {
      controlsRoot = document.createElement('div');
      controlsRoot.id = 'ch3-controls';
      controlsRoot.className = 'exp-controls ch3-controls-grid';
    }
    controlsRoot.textContent = '';

    const makeBtn = (
      id: string,
      label: string,
      onClick: () => void,
      opts: { primary?: boolean; pressed?: boolean; disabled?: boolean; title?: string } = {},
    ): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.id = id;
      btn.type = 'button';
      btn.className = `exp-btn${opts.primary ? ' exp-btn-primary' : ''}`;
      btn.textContent = label;
      btn.disabled = Boolean(opts.disabled);
      if (opts.title) btn.title = opts.title;
      if (opts.pressed !== undefined) {
        btn.setAttribute('aria-pressed', opts.pressed ? 'true' : 'false');
      }
      btn.addEventListener('click', onClick);
      return btn;
    };

    const row1 = document.createElement('div');
    row1.className = 'ch3-row';

    const pill = document.createElement('span');
    pill.id = 'ch3-step-pill';
    pill.className = 'exp-step-pill';
    const done = countCompletedSteps();
    pill.textContent = hasCollapsed && lastOutcomeLabel
      ? `COLLAPSED ${ketLabel(lastOutcomeLabel)} · ${done}/8`
      : `STEP ${done}/8`;
    if (hasCollapsed) pill.dataset.tone = lastCollapsedOutcome === 0 ? 'alive' : 'dead';
    row1.appendChild(pill);

    const prepLbl = document.createElement('span');
    prepLbl.className = 'exp-label';
    prepLbl.textContent = 'Prep:';
    row1.appendChild(prepLbl);

    row1.append(
      makeBtn('ch3-prep-zero-btn', '|0⟩', () => applyPreset('zero'), { pressed: prepPreset === 'zero' && !hasCollapsed, title: 'Prepare |0⟩ (θ=0°)' }),
      makeBtn('ch3-prep-one-btn', '|1⟩', () => applyPreset('one'), { pressed: prepPreset === 'one' && !hasCollapsed, title: 'Prepare |1⟩ (θ=180°)' }),
      makeBtn('ch3-prep-plus-btn', '|+⟩', () => applyPreset('plus'), { pressed: prepPreset === 'plus' && !hasCollapsed, title: 'Prepare |+⟩ (θ=90°, φ=0°)' }),
      makeBtn('ch3-prep-minus-btn', '|−⟩', () => applyPreset('minus'), { pressed: prepPreset === 'minus' && !hasCollapsed, title: 'Prepare |−⟩ (θ=90°, φ=180°)' }),
      makeBtn('ch3-prep-custom-btn', 'Custom', () => {
        prepPreset = 'custom';
        applyCustomAngles(prepThetaRad, prepPhiRad, true);
      }, { pressed: prepPreset === 'custom' && !hasCollapsed, title: 'Use custom θ and φ Bloch angles' }),
    );

    const sep1 = document.createElement('span');
    sep1.className = 'exp-divider';
    sep1.setAttribute('aria-hidden', 'true');
    row1.appendChild(sep1);

    const thetaWrap = document.createElement('label');
    thetaWrap.className = 'exp-label ch3-slider-label';
    thetaWrap.htmlFor = 'ch3-theta-slider';
    thetaWrap.textContent = 'θ';
    const thetaSlider = document.createElement('input');
    thetaSlider.id = 'ch3-theta-slider';
    thetaSlider.type = 'range';
    thetaSlider.className = 'exp-slider ch3-slider';
    thetaSlider.min = '0';
    thetaSlider.max = '180';
    thetaSlider.step = '5';
    thetaSlider.value = String(radToDeg(prepThetaRad));
    thetaSlider.setAttribute('aria-label', 'Polar angle theta in degrees');
    const thetaVal = document.createElement('span');
    thetaVal.id = 'ch3-theta-value';
    thetaVal.className = 'exp-readout';
    thetaVal.textContent = `${radToDeg(prepThetaRad)}°`;
    thetaSlider.addEventListener('input', () => {
      const deg = Number(thetaSlider.value);
      thetaVal.textContent = `${deg}°`;
      applyCustomAngles(degToRad(deg), prepPhiRad, false);
    });
    thetaSlider.addEventListener('change', () => {
      const deg = Number(thetaSlider.value);
      applyCustomAngles(degToRad(deg), prepPhiRad, true);
    });
    thetaWrap.append(thetaSlider, thetaVal);
    row1.appendChild(thetaWrap);

    const phiWrap = document.createElement('label');
    phiWrap.className = 'exp-label ch3-slider-label';
    phiWrap.htmlFor = 'ch3-phi-slider';
    phiWrap.textContent = 'φ';
    const phiSlider = document.createElement('input');
    phiSlider.id = 'ch3-phi-slider';
    phiSlider.type = 'range';
    phiSlider.className = 'exp-slider ch3-slider';
    phiSlider.min = '0';
    phiSlider.max = '355';
    phiSlider.step = '5';
    phiSlider.value = String(radToDeg(prepPhiRad));
    phiSlider.setAttribute('aria-label', 'Azimuthal phase phi in degrees');
    const phiVal = document.createElement('span');
    phiVal.id = 'ch3-phi-value';
    phiVal.className = 'exp-readout';
    phiVal.textContent = `${radToDeg(prepPhiRad)}°`;
    phiSlider.addEventListener('input', () => {
      const deg = Number(phiSlider.value);
      phiVal.textContent = `${deg}°`;
      applyCustomAngles(prepThetaRad, degToRad(deg), false);
    });
    phiSlider.addEventListener('change', () => {
      const deg = Number(phiSlider.value);
      applyCustomAngles(prepThetaRad, degToRad(deg), true);
    });
    phiWrap.append(phiSlider, phiVal);
    row1.appendChild(phiWrap);

    // Row 2: Basis selection + Measurement / Repeat / Batch + Cat Revisit + Compare + Reset
    const row2 = document.createElement('div');
    row2.className = 'ch3-row';

    const basisLbl = document.createElement('span');
    basisLbl.className = 'exp-label';
    basisLbl.textContent = 'Basis:';
    row2.appendChild(basisLbl);

    row2.append(
      makeBtn('ch3-basis-z-btn', 'Z', () => selectBasis('Z'), { pressed: activeBasis === 'Z', title: 'Measure Z basis (|0⟩, |1⟩)' }),
      makeBtn('ch3-basis-x-btn', 'X', () => selectBasis('X'), { pressed: activeBasis === 'X', title: 'Measure X basis (|+⟩, |−⟩)' }),
      makeBtn('ch3-basis-y-btn', 'Y', () => selectBasis('Y'), { pressed: activeBasis === 'Y', title: 'Measure Y basis (|+i⟩, |−i⟩)' }),
      makeBtn('ch3-basis-gamma-btn', 'γ', () => selectBasis('gamma'), { pressed: activeBasis === 'gamma', title: 'Measure rotated XZ(γ) basis' }),
    );

    const gammaWrap = document.createElement('label');
    gammaWrap.className = 'exp-label ch3-slider-label';
    gammaWrap.htmlFor = 'ch3-gamma-slider';
    const gammaSlider = document.createElement('input');
    gammaSlider.id = 'ch3-gamma-slider';
    gammaSlider.type = 'range';
    gammaSlider.className = 'exp-slider ch3-slider-short';
    gammaSlider.min = '0';
    gammaSlider.max = '180';
    gammaSlider.step = '5';
    gammaSlider.value = String(radToDeg(gammaRad));
    gammaSlider.setAttribute('aria-label', 'Analyzer XZ angle gamma in degrees');
    const gammaVal = document.createElement('span');
    gammaVal.id = 'ch3-gamma-value';
    gammaVal.className = 'exp-readout';
    gammaVal.textContent = `${radToDeg(gammaRad)}°`;
    gammaSlider.addEventListener('input', () => {
      const deg = Number(gammaSlider.value);
      gammaRad = degToRad(deg);
      gammaVal.textContent = `${deg}°`;
      if (activeBasis !== 'gamma') {
        activeBasis = 'gamma';
      }
      stepBasisSelected = true;
      stepInspectedProbs = true;
      revisitedCatOpen = false;
      updateLiveVisualTargets();
      redrawCounterCanvas();
      syncInteractables();
      pushNotebook();
    });
    gammaSlider.addEventListener('change', () => {
      selectBasis('gamma', true);
    });
    gammaWrap.append(gammaSlider, gammaVal);
    row2.appendChild(gammaWrap);

    const sep2 = document.createElement('span');
    sep2.className = 'exp-divider';
    sep2.setAttribute('aria-hidden', 'true');
    row2.appendChild(sep2);

    row2.append(
      makeBtn('ch3-measure-btn', 'Measure', () => handleMeasure(false), { primary: true, title: 'Fire measuring apparatus on current particle' }),
      makeBtn('ch3-repeat-btn', 'Repeat Same', () => handleMeasure(true), {
        disabled: !hasCollapsed,
        title: 'Re-measure collapsed state in the SAME basis (100% repeatable)',
      }),
      makeBtn('ch3-batch-btn', 'Run 20', () => handleBatchMeasure(20), {
        title: 'Prepare & measure 20 fresh copies using Born-rule sampling',
      }),
    );

    const sep3 = document.createElement('span');
    sep3.className = 'exp-divider';
    sep3.setAttribute('aria-hidden', 'true');
    row2.appendChild(sep3);

    row2.append(
      makeBtn('ch3-revisit-cat-btn', 'Revisit Cat', () => handleRevisitCat(), {
        pressed: revisitedCatOpen,
        title: "Recall your exact saved Schrödinger's Cat box through Copenhagen",
      }),
      makeBtn('ch3-compare-btn', 'Compare', () => handleOpenComparison(), {
        title: 'Compare Copenhagen vs. Many-Worlds side by side',
      }),
      makeBtn('ch3-reset-trials-btn', 'Reset', () => handleResetTrials(), {
        title: 'Clear trial counts and re-prepare fresh state',
      }),
    );

    controlsRoot.append(row1, row2);
    ctx.setQuickControls(controlsRoot);
  };

  const updateLiveVisualTargets = (): void => {
    const probs = getActiveProbs();
    needlePlusNorm = hasCollapsed ? probs.pPlus : getPreparedProbs().pPlus;
    needleMinusNorm = hasCollapsed ? probs.pMinus : getPreparedProbs().pMinus;
  };

  const firePulseAnim = (outcome: 0 | 1): void => {
    if (!ctx) return;
    pulseOutcome = outcome;
    pulseProgress = ctx.getSettings().reducedMotion ? 1 : 0;
    leverTarget = 0.68;
    cancelLeverTimer?.();
    cancelLeverTimer = ctx.scheduleTimer(() => {
      leverTarget = 0;
      cancelLeverTimer = null;
    }, 320);

    cancelPulseTimer?.();
    if (ctx.getSettings().reducedMotion) {
      outcomeNeedleTarget = outcome === 0 ? -0.78 : 0.78;
      pulseProgress = -1;
    } else {
      cancelPulseTimer = ctx.scheduleTimer(() => {
        outcomeNeedleTarget = outcome === 0 ? -0.78 : 0.78;
        cancelPulseTimer = null;
      }, 260);
    }
  };

  // ── Action Handlers ──────────────────────────────────────────────────────
  const applyPreset = (presetId: PrepPresetId): void => {
    if (!ctx) return;
    const spec = PREP_PRESETS.find((p) => p.id === presetId) ?? PREP_PRESETS[0];
    prepPreset = spec.id;
    prepThetaRad = spec.thetaRad;
    prepPhiRad = spec.phiRad;
    currentState = stateFromAngles(prepThetaRad, prepPhiRad);
    hasCollapsed = false;
    lastCollapsedOutcome = null;
    lastOutcomeLabel = null;
    repeatStreak = 0;
    outcomeNeedleTarget = 0;
    revisitedCatOpen = false;
    stepPrepared = true;
    stepInspectedProbs = true;

    ctx.audio.playSwitchClack(false);
    updateLiveVisualTargets();
    redrawCounterCanvas();
    syncInteractables();
    renderQuickControls();
    pushNotebook();
    persistPrefs();
    ctx.narration.trigger('ch3.prepare_state');
    ctx.showToast(`Prepared ${spec.label} (θ=${radToDeg(prepThetaRad)}°, φ=${radToDeg(prepPhiRad)}°).`, 'info');
  };

  const applyCustomAngles = (thetaRad: number, phiRad: number, finalize: boolean): void => {
    if (!ctx) return;
    prepThetaRad = Math.max(0, Math.min(Math.PI, thetaRad));
    prepPhiRad = ((phiRad % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    prepPreset = inferPresetId(prepThetaRad, prepPhiRad);
    currentState = stateFromAngles(prepThetaRad, prepPhiRad);
    hasCollapsed = false;
    lastCollapsedOutcome = null;
    lastOutcomeLabel = null;
    repeatStreak = 0;
    outcomeNeedleTarget = 0;
    revisitedCatOpen = false;
    stepPrepared = true;
    stepInspectedProbs = true;

    updateLiveVisualTargets();
    redrawCounterCanvas();
    syncInteractables();
    pushNotebook();
    if (finalize) {
      ctx.audio.playSwitchClack(false);
      renderQuickControls();
      persistPrefs();
      ctx.narration.trigger('ch3.prepare_state');
      ctx.showToast(`Custom state prepared: θ=${radToDeg(prepThetaRad)}°, φ=${radToDeg(prepPhiRad)}°.`, 'info');
    }
  };

  const selectBasis = (basis: Ch3BasisId, silentChange = false): void => {
    if (!ctx) return;
    const prevBasis = activeBasis;
    activeBasis = basis;
    stepBasisSelected = true;
    stepInspectedProbs = true;
    revisitedCatOpen = false;
    if (hasCollapsed && prevBasis !== basis) {
      ctx.showToast(
        `Analyzer switched to ${basisDisplayLabel(basis, gammaRad)} — inspect new Born probabilities, then Measure.`,
        'warm',
      );
    }
    if (!silentChange) {
      ctx.audio.playSwitchClack(false);
    }
    updateLiveVisualTargets();
    redrawCounterCanvas();
    syncInteractables();
    renderQuickControls();
    pushNotebook();
    persistPrefs();
    ctx.narration.trigger('ch3.select_basis');
    if (!hasCollapsed) {
      ctx.narration.trigger('ch3.before_measure');
    }
  };

  const handleMeasure = (forceRepeatSame: boolean): void => {
    if (!ctx) return;
    if (forceRepeatSame && !hasCollapsed) {
      ctx.showToast('Perform a measurement first before repeating the same basis.', 'warm');
      return;
    }

    revisitedCatOpen = false;
    const wasCollapsed = hasCollapsed;
    const sameAsLastBasis =
      wasCollapsed &&
      lastMeasuredBasis === activeBasis &&
      (activeBasis !== 'gamma' || lastMeasuredGammaDeg === radToDeg(gammaRad));

    // If explicitly clicking "Repeat Same", always keep the collapsed state & locked basis.
    if (forceRepeatSame && lastMeasuredBasis) {
      activeBasis = lastMeasuredBasis;
      if (activeBasis === 'gamma') {
        gammaRad = degToRad(lastMeasuredGammaDeg);
      }
    }

    const isRepeat = forceRepeatSame || sameAsLastBasis;
    const isBasisSwitchAfterCollapse = wasCollapsed && !isRepeat;

    const preBloch = blochVector(currentState);
    ghostBloch.copy(physicsToSceneBloch(preBloch.x, preBloch.y, preBloch.z));
    ghostOpacity = 0.72;

    const { rng, seed } = nextRng();
    const res = performMeasurement(currentState, toMeasurementBasis(activeBasis, gammaRad), rng);

    trialCounter += 1;
    const trialId = `ch3-t-${Date.now().toString(36)}-${trialCounter}`;
    const prevTrialId = lastTrialId;
    lastTrialId = trialId;

    // Record in prepared-state Born ensemble ONLY when measuring a freshly prepared particle
    // (never mix collapsed single-particle repeats or basis-switched post-collapse states into P(prepared)!).
    if (!wasCollapsed) {
      const prepProbs = getPreparedProbs();
      recordInEnsemble(activeBasis, radToDeg(gammaRad), getPrepKey(), res.outcomeIndex, prepProbs.pPlus);
      recordBasisComparisonIfReady();
    }

    currentState = res.collapsedState;
    hasCollapsed = true;
    lastCollapsedOutcome = res.outcomeIndex;
    lastOutcomeLabel = res.outcomeLabel;
    lastMeasuredBasis = activeBasis;
    lastMeasuredGammaDeg = radToDeg(gammaRad);

    stepPrepared = true;
    stepBasisSelected = true;
    stepInspectedProbs = true;
    stepMeasured = true;
    stepObservedCollapse = true;

    if (isRepeat) {
      repeatStreak += 1;
      stepRepeatedSame = true;
    } else {
      repeatStreak = 1;
      if (isBasisSwitchAfterCollapse) {
        stepChangedBasisAfterCollapse = true;
      }
    }

    const nowIso = new Date().toISOString();
    ctx.resultsDb.recordCh3Trial({
      trialId,
      timestampIso: nowIso,
      preparedThetaRad: prepThetaRad,
      preparedPhiRad: prepPhiRad,
      basis: activeBasis,
      gammaRad,
      probPlus: res.probabilities.pPlus,
      probMinus: res.probabilities.pMinus,
      outcomeIndex: res.outcomeIndex,
      outcomeLabel: res.outcomeLabel,
      isRepeatSameBasis: isRepeat,
      previousTrialId: prevTrialId,
      seed,
    });
    ctx.saveStore.save();

    ctx.audio.playSwitchClack(true);
    ctx.audio.playCableLatch();
    firePulseAnim(res.outcomeIndex);

    updateLiveVisualTargets();
    redrawCounterCanvas();
    syncInteractables();
    renderQuickControls();
    pushNotebook();

    const lbl = ketLabel(res.outcomeLabel);
    if (isRepeat) {
      ctx.narration.trigger('ch3.repeat_same_basis');
      ctx.showToast(
        `Same basis repeated (${repeatStreak}×): ${lbl} again — 100% repeatability on collapsed state.`,
        'info',
      );
    } else if (isBasisSwitchAfterCollapse) {
      ctx.narration.trigger('ch3.change_basis');
      ctx.showToast(
        `Basis switched to ${basisDisplayLabel(activeBasis, gammaRad)} → ${lbl} (probabilities returned!).`,
        'warm',
      );
    } else {
      ctx.narration.trigger('ch3.measure_outcome');
      ctx.showToast(
        `Measured ${lbl} (Born P=${fmtPct(res.outcomeIndex === 0 ? res.probabilities.pPlus : res.probabilities.pMinus)}). Textbook model updated.`,
        'info',
      );
    }

    maybeTriggerHistoricalNote();
    checkChapterComplete();
  };

  const handleBatchMeasure = (count: number): void => {
    if (!ctx) return;
    revisitedCatOpen = false;
    const prepared = getPreparedState();
    const mBasis = toMeasurementBasis(activeBasis, gammaRad);
    const prepProbs = measureProbabilities(prepared, mBasis);
    const gDeg = radToDeg(gammaRad);
    const pk = getPrepKey();

    let lastRes = null;
    const { rng, seed } = nextRng();
    let plusHits = 0;

    for (let i = 0; i < count; i += 1) {
      const r = performMeasurement(prepared, mBasis, rng);
      recordInEnsemble(activeBasis, gDeg, pk, r.outcomeIndex, prepProbs.pPlus);
      if (r.outcomeIndex === 0) plusHits += 1;
      lastRes = r;
      trialCounter += 1;
      const trialId = `ch3-b-${Date.now().toString(36)}-${trialCounter}`;
      ctx.resultsDb.recordCh3Trial({
        trialId,
        timestampIso: new Date().toISOString(),
        preparedThetaRad: prepThetaRad,
        preparedPhiRad: prepPhiRad,
        basis: activeBasis,
        gammaRad,
        probPlus: r.probabilities.pPlus,
        probMinus: r.probabilities.pMinus,
        outcomeIndex: r.outcomeIndex,
        outcomeLabel: r.outcomeLabel,
        isRepeatSameBasis: false,
        previousTrialId: lastTrialId,
        seed,
      });
      lastTrialId = trialId;
    }

    if (lastRes) {
      const preBloch = blochVector(currentState);
      ghostBloch.copy(physicsToSceneBloch(preBloch.x, preBloch.y, preBloch.z));
      ghostOpacity = 0.65;
      currentState = lastRes.collapsedState;
      hasCollapsed = true;
      lastCollapsedOutcome = lastRes.outcomeIndex;
      lastOutcomeLabel = lastRes.outcomeLabel;
      lastMeasuredBasis = activeBasis;
      lastMeasuredGammaDeg = gDeg;
      repeatStreak = 1;
      firePulseAnim(lastRes.outcomeIndex);
    }

    totalBatchRuns += 1;
    stepPrepared = true;
    stepBasisSelected = true;
    stepInspectedProbs = true;
    stepMeasured = true;
    stepObservedCollapse = true;
    stepComparedEmpirical = true;

    recordBasisComparisonIfReady();
    ctx.saveStore.save();
    ctx.audio.playGeigerClick(0.85, 0.2);

    const bucket = getCurrentBucket();
    const empPct = fmtPct(bucket.plusCount / Math.max(1, bucket.total), 1);
    const theoPct = fmtPct(prepProbs.pPlus, 1);

    updateLiveVisualTargets();
    redrawCounterCanvas();
    syncInteractables();
    renderQuickControls();
    pushNotebook();

    ctx.narration.enqueue({
      id: `ch3.batch_stats_${totalBatchRuns === 1 ? 'first' : 'repeat'}`,
      chapterId: 'ch3',
      trigger: 'Run 20 fresh Born-rule shots',
      speaker: 'Copenhagen Lab (Role)',
      text: `Twenty fresh copies prepared and measured in ${basisDisplayLabel(activeBasis, gammaRad)}. Each shot landed randomly, yet the accumulated frequency now tracks the Born rule prediction.`,
      priority: 'normal',
      dedupScope: 'chapter',
      epistemicTag: 'established-phenomenon',
    });
    ctx.showToast(
      `Ran ${count} fresh shots (+${plusHits}/${count}). Total ${ketLabel(prepProbs.labelPlus)}: ${empPct} vs Born ${theoPct}.`,
      'info',
    );
    maybeTriggerHistoricalNote();
    checkChapterComplete();
  };

  const handleRevisitCat = (): void => {
    if (!ctx) return;
    const result = ensureCh1SealedBox(ctx.resultsDb);
    revisitedCatBox = result.box;
    revisitedCatIsFallback = result.initializedFallback;
    revisitedCatOpen = true;
    ctx.resultsDb.setCh3Preferences({ revisitedCh1BoxId: result.box.boxId });
    ctx.saveStore.save();

    redrawCatPlaque();
    syncInteractables();
    renderQuickControls();
    pushNotebook();
    ctx.audio.playPageTurn();

    if (result.initializedFallback) {
      ctx.narration.enqueue({
        id: 'ch3.revisit_cat_init',
        chapterId: 'ch3',
        trigger: 'Revisit Ch 01 cat before Ch 01 was completed',
        speaker: 'Copenhagen Lab (Role)',
        text: 'No prior sealed box was found, so I initialized a deterministic seed-1935 box matching Chapter 01. Now we can inspect that same record under Copenhagen.',
        priority: 'normal',
        dedupScope: 'chapter',
        epistemicTag: 'thought-experiment',
      });
    }
    ctx.narration.trigger(result.box.outcome === 'alive' ? 'ch3.revisit_cat_alive' : 'ch3.revisit_cat_dead');
    ctx.showToast(
      `Revisited Ch 01 box ${result.box.boxId}: ${result.box.outcome.toUpperCase()} (P(d)=${fmtPct(result.box.decayProbability)}).`,
      result.box.outcome === 'alive' ? 'info' : 'warm',
    );
    checkChapterComplete();
  };

  const handleOpenComparison = (): void => {
    if (!ctx) return;
    comparisonOpened = true;
    ctx.resultsDb.setCh3Preferences({ comparisonModalOpened: true });
    ctx.saveStore.save();
    ctx.narration.trigger('ch3.open_comparison');
    ctx.openComparisonModal('matrix');
    pushNotebook();
    checkChapterComplete();
  };

  const handleResetTrials = (): void => {
    if (!ctx) return;
    ensembleBuckets.clear();
    totalBatchRuns = 0;
    currentState = getPreparedState();
    hasCollapsed = false;
    lastCollapsedOutcome = null;
    lastOutcomeLabel = null;
    lastMeasuredBasis = null;
    repeatStreak = 0;
    outcomeNeedleTarget = 0;
    revisitedCatOpen = false;
    ghostOpacity = 0;
    ctx.narration.resetDedup('trial');
    ctx.audio.playSwitchClack(false);
    updateLiveVisualTargets();
    redrawCounterCanvas();
    syncInteractables();
    renderQuickControls();
    pushNotebook();
    ctx.showToast('Cleared local ensemble counter and re-prepared current state.', 'info');
  };

  const checkChapterComplete = (): void => {
    if (!ctx) return;
    if (
      stepMeasured &&
      stepRepeatedSame &&
      stepChangedBasisAfterCollapse &&
      stepComparedEmpirical &&
      revisitedCatBox &&
      comparisonOpened
    ) {
      ctx.resultsDb.markChapterCompleted('ch3');
      ctx.saveStore.save();
    }
  };

  // ── 3D Room & Instrument Builders ────────────────────────────────────────
  const buildCopenhagenRoom = (
    parquet: PbrTextureSet,
    walnut: PbrTextureSet,
    plaster: PbrTextureSet,
    windowTex: THREE.CanvasTexture,
    brassMat: THREE.MeshStandardMaterial,
  ): THREE.Group => {
    const g = new THREE.Group();
    g.name = 'ch3-institute-room';

    // Warm honey-oak parquet floor (brighter tint than Ch 01 study).
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#c9b08e',
        map: parquet.map,
        bumpMap: parquet.bumpMap,
        bumpScale: 0.012,
        roughnessMap: parquet.roughnessMap,
        roughness: 0.58,
        metalness: 0.04,
      }),
    );
    const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(ROOM_W, ROOM_D)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    g.add(floor);

    // Subtle woven institute runner rug under the optical bench.
    const rug = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.8, 0.01, 2.3)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#39473e', roughness: 0.94 })),
    );
    rug.position.set(-0.08, 0.005, -0.52);
    rug.receiveShadow = true;
    g.add(rug);

    const rugBorder = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.56, 0.012, 2.06)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#6b5338', roughness: 0.9 })),
    );
    rugBorder.position.set(-0.08, 0.006, -0.52);
    rugBorder.receiveShadow = true;
    g.add(rugBorder);

    const rugCenter = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.38, 0.013, 1.88)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#2d3a32', roughness: 0.95 })),
    );
    rugCenter.position.set(-0.08, 0.007, -0.52);
    rugCenter.receiveShadow = true;
    g.add(rugCenter);

    // Cream-ochre plaster walls & oak laboratory wainscoting.
    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#b6a88f',
        map: plaster.map,
        bumpMap: plaster.bumpMap,
        bumpScale: 0.015,
        roughnessMap: plaster.roughnessMap,
        roughness: 0.92,
      }),
    );
    const oakMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#8f6944',
        map: walnut.map,
        bumpMap: walnut.bumpMap,
        bumpScale: 0.01,
        roughnessMap: walnut.roughnessMap,
        roughness: 0.52,
      }),
    );

    const ceiling = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(ROOM_W, ROOM_D)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#5c5245', roughness: 0.94 })),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = ROOM_H;
    g.add(ceiling);

    // Exposed dark-oak ceiling beams.
    for (const bz of [-1.9, -0.1, 1.7]) {
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(ROOM_W, 0.14, 0.18)), oakMat);
      beam.position.set(0, ROOM_H - 0.07, bz);
      g.add(beam);
    }

    const winZ = -0.35;
    const winW = 2.08;
    const winH = 2.16;
    const winY = 2.0;
    const wainscotH = 1.08;
    const gapHalf = winW / 2 + 0.05;

    const addWall = (len: number, px: number, pz: number, rotY: number, hasWin = false): void => {
      const wg = new THREE.Group();
      wg.position.set(px, 0, pz);
      wg.rotation.y = rotY;

      const plane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(len, ROOM_H)), wallMat);
      plane.position.y = ROOM_H / 2;
      plane.receiveShadow = true;
      wg.add(plane);

      const addBar = (by: number, bh: number, bd: number, bz: number): void => {
        if (!hasWin) {
          const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, bh, bd)), oakMat);
          bar.position.set(0, by, bz);
          bar.receiveShadow = true;
          wg.add(bar);
          return;
        }
        const leftW = winZ - gapHalf + len / 2;
        if (leftW > 0.02) {
          const lb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(leftW, bh, bd)), oakMat);
          lb.position.set(-len / 2 + leftW / 2, by, bz);
          wg.add(lb);
        }
        const rightW = len / 2 - (winZ + gapHalf);
        if (rightW > 0.02) {
          const rb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rightW, bh, bd)), oakMat);
          rb.position.set(len / 2 - rightW / 2, by, bz);
          wg.add(rb);
        }
      };

      addBar(wainscotH / 2, wainscotH, 0.04, 0.02);
      if (hasWin) {
        const sillBot = winY - winH / 2 - 0.06;
        if (sillBot > 0.05) {
          const low = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(gapHalf * 2, sillBot, 0.04)), oakMat);
          low.position.set(winZ, sillBot / 2, 0.02);
          wg.add(low);
        }
      }
      addBar(wainscotH + 0.02, 0.065, 0.075, 0.036);

      const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, 0.13, 0.06)), oakMat);
      base.position.set(0, 0.065, 0.03);
      wg.add(base);

      const crown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, 0.11, 0.08)), oakMat);
      crown.position.set(0, ROOM_H - 0.055, 0.04);
      wg.add(crown);

      g.add(wg);
    };

    addWall(ROOM_W, 0, -ROOM_D / 2, 0, false);
    addWall(ROOM_W, 0, ROOM_D / 2, Math.PI, false);
    addWall(ROOM_D, -ROOM_W / 2, 0, Math.PI / 2, false);
    addWall(ROOM_D, ROOM_W / 2, 0, -Math.PI / 2, true);

    // Tall Nordic courtyard daylight window on right wall.
    const winG = new THREE.Group();
    winG.position.set(ROOM_W / 2 - 0.02, winY, winZ);
    winG.rotation.y = -Math.PI / 2;

    const glass = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(winW, winH)),
      trackMat(new THREE.MeshBasicMaterial({ map: windowTex })),
    );
    glass.position.z = 0.012;
    winG.add(glass);

    const frameBar = (bw: number, bh: number, bd: number, bx: number, by: number, bz: number) => {
      const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, bh, bd)), oakMat);
      m.position.set(bx, by, bz);
      winG.add(m);
    };
    frameBar(winW + 0.22, 0.12, 0.14, 0, winH / 2 + 0.04, 0.07);
    frameBar(winW + 0.28, 0.09, 0.24, 0, -winH / 2 - 0.03, 0.11);
    frameBar(0.11, winH + 0.12, 0.14, -winW / 2 - 0.04, 0, 0.07);
    frameBar(0.11, winH + 0.12, 0.14, winW / 2 + 0.04, 0, 0.07);
    frameBar(0.038, winH, 0.06, -winW / 6, 0, 0.06);
    frameBar(0.038, winH, 0.06, winW / 6, 0, 0.06);
    frameBar(winW, 0.038, 0.06, 0, winH / 6, 0.06);
    frameBar(winW, 0.038, 0.06, 0, -winH / 6, 0.06);

    // Brass window latch.
    const wLatch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.08, 0.03)), brassMat);
    wLatch.position.set(0.06, -0.22, 0.09);
    winG.add(wLatch);

    g.add(winG);
    return g;
  };

  const buildMeasurementBench = (
    walnut: PbrTextureSet,
    brass: PbrTextureSet,
    brassMat: THREE.MeshStandardMaterial,
    ironMat: THREE.MeshStandardMaterial,
    copperMat: THREE.MeshStandardMaterial,
    shadowTex: THREE.CanvasTexture,
  ): void => {
    if (!root) return;

    const benchW = 3.16;
    const benchD = 1.18;
    const oakMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#7c5837',
        map: walnut.map,
        bumpMap: walnut.bumpMap,
        bumpScale: 0.012,
        roughnessMap: walnut.roughnessMap,
        roughness: 0.44,
      }),
    );

    const benchG = new THREE.Group();
    benchG.name = 'ch3-optical-bench';
    benchG.position.set(0, 0, BENCH_Z);

    // Thick butcher-block oak tabletop + brass corner brackets.
    const top = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(benchW, 0.07, benchD)), oakMat);
    top.position.y = BENCH_Y - 0.035;
    top.castShadow = true;
    top.receiveShadow = true;
    benchG.add(top);

    const slateInlay = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(benchW - 0.24, 0.008, benchD - 0.22)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#212d27', roughness: 0.78 })),
    );
    slateInlay.position.y = BENCH_Y + 0.002;
    slateInlay.receiveShadow = true;
    benchG.add(slateInlay);

    // Four sturdy cast-iron & oak trestle legs with cross-stretcher.
    for (const sx of [-1.36, 1.36]) {
      for (const sz of [-0.46, 0.46]) {
        const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.085, BENCH_Y - 0.07, 0.085)), oakMat);
        leg.position.set(sx, (BENCH_Y - 0.07) / 2, sz);
        leg.castShadow = true;
        benchG.add(leg);
        const shoe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.10, 0.06, 0.10)), brassMat);
        shoe.position.set(sx, 0.03, sz);
        benchG.add(shoe);
      }
      const sideBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.06, 0.92)), ironMat);
      sideBar.position.set(sx, 0.24, 0);
      benchG.add(sideBar);
    }
    const longStretcher = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.72, 0.055, 0.055)), ironMat);
    longStretcher.position.set(0, 0.24, 0);
    benchG.add(longStretcher);

    // Soft contact AO shadow below bench.
    benchG.add(createSoftContactShadow(benchW + 0.6, benchD + 0.5, 0.52, shadowTex));
    root.add(benchG);

    // ── Cast-iron & brass optical rail ────────────────────────────────────
    const railBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.12, 0.048, 0.18)), ironMat);
    railBase.position.set(-0.08, BENCH_Y + 0.028, RAIL_Z);
    railBase.castShadow = true;
    railBase.receiveShadow = true;
    root.add(railBase);

    const railRidge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.04, 0.024, 0.095)), brassMat);
    railRidge.position.set(-0.08, BENCH_Y + 0.06, RAIL_Z);
    root.add(railRidge);

    for (const ex of [-1.13, 0.97]) {
      const stop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.085, 0.16)), brassMat);
      stop.position.set(ex, BENCH_Y + 0.046, RAIL_Z);
      root.add(stop);
    }

    // ── 1. Particle Preparation Source Emitter (obj-ch3-prep-source) ──────
    emitterGroup = new THREE.Group();
    emitterGroup.name = 'ch3-prep-source';
    emitterGroup.position.set(-0.90, BENCH_Y + 0.06, RAIL_Z);

    const emPed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.12, 0.22)), ironMat);
    emPed.position.y = 0.06;
    emPed.castShadow = true;
    emitterGroup.add(emPed);

    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.095, 0.36, 20)), brassMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(0.02, 0.21, 0);
    barrel.castShadow = true;
    emitterGroup.add(barrel);

    // Copper coil bands.
    for (const cx of [-0.08, 0.05]) {
      const coil = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.092, 0.016, 10, 24)), copperMat);
      coil.rotation.y = Math.PI / 2;
      coil.position.set(cx, 0.21, 0);
      emitterGroup.add(coil);
    }

    // Muted glass filament chamber.
    emitterCoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e5b86f',
        emissive: '#d69745',
        emissiveIntensity: 0.72,
        roughness: 0.22,
      }),
    );
    const sightGlass = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.06, 16)), emitterCoreMat);
    sightGlass.rotation.z = Math.PI / 2;
    sightGlass.position.set(0.20, 0.21, 0);
    emitterGroup.add(sightGlass);

    // Front brass θ preparation angle dial (matte enamel so sunlight never blows it out).
    const dialBack = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.016, 20)), brassMat);
    dialBack.rotation.x = Math.PI / 2;
    dialBack.position.set(0, 0.14, 0.12);
    emitterGroup.add(dialBack);
    const dialFace = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(0.060, 20)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#cfc1a8', roughness: 0.86, metalness: 0.0 })),
    );
    dialFace.position.set(0, 0.14, 0.13);
    emitterGroup.add(dialFace);

    const dialRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.062, 0.005, 8, 24)), brassMat);
    dialRim.position.set(0, 0.14, 0.132);
    emitterGroup.add(dialRim);

    emitterDialNeedle = new THREE.Group();
    emitterDialNeedle.position.set(0, 0.14, 0.136);
    const eBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.006, 0.050, 0.004)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#78261e', roughness: 0.45 })),
    );
    eBar.position.y = 0.023;
    emitterDialNeedle.add(eBar);
    emitterGroup.add(emitterDialNeedle);

    const emPlaqueTex = createBrassPlaqueTexture('SOURCE · |ψ⟩', 'Click to cycle state');
    standaloneTextures.push(emPlaqueTex);
    const emPlaque = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.24, 0.075)),
      trackMat(new THREE.MeshStandardMaterial({ map: emPlaqueTex, roughness: 0.48 })),
    );
    emPlaque.position.set(0, 0.055, 0.114);
    emitterGroup.add(emPlaque);
    root.add(emitterGroup);

    // ── 2. Rotating Stern–Gerlach / Polarizer Analyzer Ring (obj-ch3-analyzer-ring) ──
    analyzerGroup = new THREE.Group();
    analyzerGroup.name = 'ch3-analyzer-ring';
    analyzerGroup.position.set(0.02, BENCH_Y + 0.06, RAIL_Z);

    const yokeBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.06, 0.24)), ironMat);
    yokeBase.position.y = 0.03;
    yokeBase.castShadow = true;
    analyzerGroup.add(yokeBase);

    for (const sz of [-0.14, 0.14]) {
      const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.21, 0.04)), brassMat);
      arm.position.set(0, 0.13, sz);
      analyzerGroup.add(arm);
    }

    // Outer engraved protractor bezel (facing beam AND front angle indicator facing +Z).
    const outerRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.23, 0.018, 12, 36)), brassMat);
    outerRing.rotation.y = Math.PI / 2;
    outerRing.position.set(0, 0.21, 0);
    outerRing.castShadow = true;
    analyzerGroup.add(outerRing);

    const scaleTex = createCh3AnalyzerScaleTexture();
    standaloneTextures.push(scaleTex);
    const frontScalePlate = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(0.088, 28)),
      trackMat(new THREE.MeshStandardMaterial({ map: scaleTex, roughness: 0.45 })),
    );
    frontScalePlate.position.set(0, 0.09, 0.165);
    analyzerGroup.add(frontScalePlate);
    analyzerFrontPointer = new THREE.Group();
    analyzerFrontPointer.position.set(0, 0.09, 0.172);
    const fpBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.008, 0.072, 0.005)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#ffd29a', roughness: 0.35, metalness: 0.6 })),
    );
    fpBar.position.y = 0.032;
    analyzerFrontPointer.add(fpBar);
    analyzerGroup.add(analyzerFrontPointer);

    // Inner rotating gimbal drum (rotates around X axis = beam axis!).
    analyzerDrumPivot = new THREE.Group();
    analyzerDrumPivot.position.set(0, 0.21, 0);
    const innerRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.185, 0.016, 12, 32)), copperMat);
    innerRing.rotation.y = Math.PI / 2;
    analyzerDrumPivot.add(innerRing);

    const polePlusMat = trackMat(new THREE.MeshStandardMaterial({ color: '#265c3a', roughness: 0.38, metalness: 0.35 }));
    const poleMinusMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8a3228', roughness: 0.38, metalness: 0.35 }));
    const topPole = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.048, 0.10, 4)), polePlusMat);
    topPole.position.set(0, 0.13, 0);
    topPole.rotation.x = Math.PI;
    analyzerDrumPivot.add(topPole);
    const botPole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.075, 0.068)), poleMinusMat);
    botPole.position.set(0, -0.14, 0);
    analyzerDrumPivot.add(botPole);

    // Brass pointer fin on outside of rotating ring.
    const fin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.025, 0.08, 0.02)), brassMat);
    fin.position.set(0, 0.225, 0);
    analyzerDrumPivot.add(fin);

    // Auxiliary transverse coil visual when basis === 'Y'.
    analyzerYCoilGroup = new THREE.Group();
    const yCoil = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.12, 0.014, 10, 24)), trackMat(new THREE.MeshStandardMaterial({ color: '#2e5d7a', roughness: 0.36, metalness: 0.6 })));
    yCoil.position.set(0, 0, 0);
    analyzerYCoilGroup.add(yCoil);
    analyzerYCoilGroup.visible = false;
    analyzerDrumPivot.add(analyzerYCoilGroup);

    analyzerGroup.add(analyzerDrumPivot);
    root.add(analyzerGroup);

    // ── 3. Bloch Sphere / Textbook Collapse Visualization Dome (obj-ch3-collapse-chamber) ──
    blochChamberGroup = new THREE.Group();
    blochChamberGroup.name = 'ch3-collapse-chamber';
    blochChamberGroup.position.set(-0.42, BENCH_Y, -0.96);

    const bPlinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.21, 0.06, 24)), oakMat);
    bPlinth.position.y = 0.03;
    bPlinth.castShadow = true;
    blochChamberGroup.add(bPlinth);

    const bStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.06, 0.16, 16)), brassMat);
    bStem.position.y = 0.13;
    blochChamberGroup.add(bStem);

    const sphereCenterY = 0.42;
    const sphereR = 0.19;

    const glassSphere = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(sphereR, 24, 18)),
      trackMat(
        new THREE.MeshPhysicalMaterial({
          color: '#dce5e9',
          transparent: true,
          opacity: 0.14,
          roughness: 0.12,
          metalness: 0.05,
          depthWrite: false,
        }),
      ),
    );
    glassSphere.position.y = sphereCenterY;
    blochChamberGroup.add(glassSphere);

    // Equatorial & meridian brass rings.
    const eqRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(sphereR, 0.005, 8, 36)), brassMat);
    eqRing.rotation.x = Math.PI / 2;
    eqRing.position.y = sphereCenterY;
    blochChamberGroup.add(eqRing);

    const merRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(sphereR, 0.005, 8, 36)), brassMat);
    merRing.position.y = sphereCenterY;
    blochChamberGroup.add(merRing);

    // Active measurement basis axis rod inside dome.
    blochAxisPivot = new THREE.Group();
    blochAxisPivot.position.y = sphereCenterY;
    const axisRod = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.004, 0.004, sphereR * 2.15, 8)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#284a63', roughness: 0.4, metalness: 0.4 })),
    );
    blochAxisPivot.add(axisRod);
    blochChamberGroup.add(blochAxisPivot);

    blochYAxisDot = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.022, 12, 10)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#284a63', roughness: 0.35 })),
    );
    blochYAxisDot.position.set(0, sphereCenterY, sphereR);
    blochYAxisDot.visible = false;
    blochChamberGroup.add(blochYAxisDot);

    // Pre-measurement ghost vector (fades after collapse).
    blochGhostPivot = new THREE.Group();
    blochGhostPivot.position.y = sphereCenterY;
    blochGhostMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#b08a47',
        transparent: true,
        opacity: 0,
        roughness: 0.4,
      }),
    );
    const gShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, sphereR * 0.9, 8)), blochGhostMat);
    gShaft.position.y = sphereR * 0.45;
    blochGhostPivot.add(gShaft);
    blochChamberGroup.add(blochGhostPivot);

    // Active Bloch vector arrow (red-oxblood shaft + brass tip).
    blochVecPivot = new THREE.Group();
    blochVecPivot.position.y = sphereCenterY;
    const vMat = trackMat(new THREE.MeshStandardMaterial({ color: '#a1382c', emissive: '#5e1a13', emissiveIntensity: 0.35, roughness: 0.36 }));
    const vShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0085, 0.0085, sphereR * 0.82, 10)), vMat);
    vShaft.position.y = sphereR * 0.41;
    blochVecPivot.add(vShaft);
    const vTip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.022, 0.055, 12)), brassMat);
    vTip.position.y = sphereR * 0.86;
    blochVecPivot.add(vTip);
    blochChamberGroup.add(blochVecPivot);

    const modelPlaqueTex = createBrassPlaqueTexture('TEXTBOOK MODEL', 'State Collapse Visual');
    standaloneTextures.push(modelPlaqueTex);
    const modelPlaque = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.30, 0.092)),
      trackMat(new THREE.MeshStandardMaterial({ map: modelPlaqueTex, roughness: 0.45 })),
    );
    modelPlaque.position.set(0, 0.075, 0.21);
    modelPlaque.rotation.x = -0.26;
    blochChamberGroup.add(modelPlaque);
    root.add(blochChamberGroup);

    // ── 4. Twin Optical Born-Rule Galvanometers (obj-ch3-prob-meters) ─────
    // Positioned in clear sightline between Analyzer Ring and Outcome Drum.
    probMetersGroup = new THREE.Group();
    probMetersGroup.name = 'ch3-prob-meters';
    probMetersGroup.position.set(0.42, BENCH_Y, -0.96);

    const buildMeter = (ox: number, title: string, accent: string): THREE.Group => {
      const m = new THREE.Group();
      m.position.set(ox, 0, 0);
      const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.04, 0.16)), oakMat);
      base.position.y = 0.02;
      m.add(base);
      const housing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.19, 0.15, 0.10)), oakMat);
      housing.position.set(0, 0.11, -0.01);
      housing.rotation.x = -0.18;
      housing.castShadow = true;
      m.add(housing);
      const dTex = createCh3ProbMeterDialTexture(title, accent);
      standaloneTextures.push(dTex);
      const face = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(0.162, 0.106)),
        trackMat(new THREE.MeshStandardMaterial({ map: dTex, roughness: 0.56 })),
      );
      face.position.set(0, 0.115, 0.044);
      face.rotation.x = -0.18;
      m.add(face);
      const nPivot = new THREE.Group();
      nPivot.position.set(0, 0.074, 0.056);
      nPivot.rotation.x = -0.18;
      const needle = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.004, 0.072, 0.003)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#1d1b18', roughness: 0.35 })),
      );
      needle.position.y = 0.036;
      nPivot.add(needle);
      m.add(nPivot);
      probMetersGroup!.add(m);
      return nPivot;
    };

    meterPlusNeedle = buildMeter(-0.125, 'P(+)', '#265c3a');
    meterMinusNeedle = buildMeter(0.125, 'P(−)', '#8a3228');

    // Braided copper wire lead linking analyzer to probability meters.
    const wireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, BENCH_Y + 0.08, -0.68),
      new THREE.Vector3(0.12, BENCH_Y + 0.02, -0.84),
      new THREE.Vector3(0.28, BENCH_Y + 0.04, -0.92),
    ]);
    const wire = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(wireCurve, 14, 0.006, 8, false)), copperMat);
    root.add(wire);
    root.add(probMetersGroup);

    // ── 5. Mechanical Firing Gate / Shutter Lever (obj-ch3-measure-btn) ──
    leverGroup = new THREE.Group();
    leverGroup.name = 'ch3-measure-btn';
    leverGroup.position.set(0.06, BENCH_Y, -0.17);

    const lBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.04, 0.20)), ironMat);
    lBase.position.y = 0.02;
    lBase.castShadow = true;
    leverGroup.add(lBase);

    const lQuad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.08, 0.14)), brassMat);
    lQuad.position.y = 0.06;
    leverGroup.add(lQuad);

    leverPivot = new THREE.Group();
    leverPivot.position.set(0, 0.04, 0);
    const lShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 10)), brassMat);
    lShaft.position.y = 0.09;
    leverPivot.add(lShaft);
    const lHandle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.075, 12)), oakMat);
    lHandle.rotation.z = Math.PI / 2;
    lHandle.position.y = 0.185;
    leverPivot.add(lHandle);
    leverGroup.add(leverPivot);

    const leverPlaqueTex = createBrassPlaqueTexture('FIRE GATE', 'Measure |ψ⟩');
    standaloneTextures.push(leverPlaqueTex);
    const leverPlaque = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.18, 0.056)),
      trackMat(new THREE.MeshStandardMaterial({ map: leverPlaqueTex, roughness: 0.45 })),
    );
    leverPlaque.position.set(0, 0.043, 0.068);
    leverPlaque.rotation.x = -Math.PI / 2;
    leverGroup.add(leverPlaque);
    root.add(leverGroup);

    // ── 6. Outcome Registration Drum (obj-ch3-outcome-indicator) ──────────
    outcomeGroup = new THREE.Group();
    outcomeGroup.name = 'ch3-outcome-indicator';
    outcomeGroup.position.set(0.84, BENCH_Y, RAIL_Z);
    outcomeGroup.rotation.y = -0.22;

    const outBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.44, 0.22)), oakMat);
    outBody.position.y = 0.22;
    outBody.castShadow = true;
    outcomeGroup.add(outBody);

    outcomePlusLampMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2c5a3e',
        emissive: '#388557',
        emissiveIntensity: 0.12,
        roughness: 0.28,
      }),
    );
    outcomeMinusLampMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#733128',
        emissive: '#b54536',
        emissiveIntensity: 0.12,
        roughness: 0.28,
      }),
    );
    const lampPlus = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 14, 12)), outcomePlusLampMat);
    lampPlus.position.set(-0.065, 0.35, 0.11);
    outcomeGroup.add(lampPlus);
    const lampMinus = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 14, 12)), outcomeMinusLampMat);
    lampMinus.position.set(0.065, 0.35, 0.11);
    outcomeGroup.add(lampMinus);

    const outDialTex = createBrassPlaqueTexture('−1  ·  OUTCOME  ·  +1', 'Definite Register');
    standaloneTextures.push(outDialTex);
    const outFace = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.24, 0.12)),
      trackMat(new THREE.MeshStandardMaterial({ map: outDialTex, roughness: 0.42 })),
    );
    outFace.position.set(0, 0.16, 0.114);
    outcomeGroup.add(outFace);

    outcomeNeedlePivot = new THREE.Group();
    outcomeNeedlePivot.position.set(0, 0.105, 0.122);
    const oNeedle = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.008, 0.11, 0.005)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#ffd29a', roughness: 0.35, metalness: 0.5 })),
    );
    oNeedle.position.y = 0.055;
    outcomeNeedlePivot.add(oNeedle);
    outcomeGroup.add(outcomeNeedlePivot);
    root.add(outcomeGroup);

    // ── 7. Vintage Vacuum-Tube Counter Console (obj-ch3-counter) ──────────
    counterGroup = new THREE.Group();
    counterGroup.name = 'ch3-counter';
    counterGroup.position.set(1.26, BENCH_Y, -0.58);
    counterGroup.rotation.y = -0.42;

    const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.30, 0.24)), oakMat);
    cab.position.y = 0.15;
    cab.castShadow = true;
    counterGroup.add(cab);

    // Three vintage glass vacuum tubes atop cabinet.
    const glassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#dde4e8',
        transparent: true,
        opacity: 0.34,
        roughness: 0.1,
        metalness: 0.05,
      }),
    );
    tubeFilamentMats = [];
    for (const tx of [-0.13, 0, 0.13]) {
      const socket = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.032, 0.028, 12)), ironMat);
      socket.position.set(tx, 0.314, -0.02);
      counterGroup.add(socket);

      const filMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#ffd29a',
          emissive: '#e69b42',
          emissiveIntensity: 0.85,
          roughness: 0.3,
        }),
      );
      tubeFilamentMats.push(filMat);
      const fil = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.055, 8)), filMat);
      fil.position.set(tx, 0.352, -0.02);
      counterGroup.add(fil);

      const env = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.024, 0.09, 12)), glassMat);
      env.position.set(tx, 0.365, -0.02);
      counterGroup.add(env);
    }

    counterCanvas = document.createElement('canvas');
    counterCanvas.width = 512;
    counterCanvas.height = 280;
    counterCtx = counterCanvas.getContext('2d');
    counterTex = new THREE.CanvasTexture(counterCanvas);
    counterTex.colorSpace = THREE.SRGBColorSpace;
    standaloneTextures.push(counterTex);

    const screen = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.41, 0.24)),
      trackMat(new THREE.MeshBasicMaterial({ map: counterTex })),
    );
    screen.position.set(0, 0.15, 0.123);
    counterGroup.add(screen);
    root.add(counterGroup);

    // Pulse particle along optical rail (hidden when idle).
    pulseMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffe0a8',
        emissive: '#e6a044',
        emissiveIntensity: 2.0,
        roughness: 0.2,
      }),
    );
    pulseMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.024, 12, 10)), pulseMat);
    pulseMesh.visible = false;
    root.add(pulseMesh);

    // Warm desk lamp at far-left edge of bench + paper stack & inkwell clear of emitter dial.
    deskLamp = buildBankersLamp(brass);
    deskLamp.group.position.set(-1.34, BENCH_Y, -0.34);
    deskLamp.group.rotation.y = 0.62;
    deskLamp.bulbLight.castShadow = false; // strictly 1 shadow-casting light (sunLight)!
    deskLamp.setBrightness(0.85, false);
    root.add(deskLamp.group);

    const paperTex = createParchmentTexture(256);
    standaloneTextures.push(paperTex);
    const papers = buildPaperStack(paperTex, 5, 1927);
    papers.position.set(-0.98, BENCH_Y + 0.006, -0.17);
    root.add(papers);

    const ink = buildInkwellAndQuill(brass);
    ink.position.set(-1.26, BENCH_Y + 0.006, -0.12);
    root.add(ink);
  };

  const buildCatRevisitPlinth = (
    walnut: PbrTextureSet,
    brassMat: THREE.MeshStandardMaterial,
    shadowTex: THREE.CanvasTexture,
  ): void => {
    if (!root) return;
    const oakMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#765436',
        map: walnut.map,
        bumpMap: walnut.bumpMap,
        bumpScale: 0.01,
        roughnessMap: walnut.roughnessMap,
        roughness: 0.5,
      }),
    );

    catPlinthGroup = new THREE.Group();
    catPlinthGroup.name = 'ch3-cat-revisit';
    catPlinthGroup.position.set(-1.98, 0, -0.78);
    catPlinthGroup.rotation.y = 0.42;

    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.08, 0.46)), oakMat);
    base.position.y = 0.04;
    base.castShadow = true;
    catPlinthGroup.add(base);

    const col = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.78, 0.34)), oakMat);
    col.position.y = 0.47;
    col.castShadow = true;
    col.receiveShadow = true;
    catPlinthGroup.add(col);

    const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.06, 0.48)), oakMat);
    cap.position.y = 0.89;
    cap.castShadow = true;
    cap.receiveShadow = true;
    catPlinthGroup.add(cap);

    // Miniature sealed replica of Ch 01 chamber atop plinth.
    const miniBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.16, 0.22)), oakMat);
    miniBox.position.set(0, 1.00, -0.05);
    miniBox.castShadow = true;
    catPlinthGroup.add(miniBox);

    const latch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.04, 0.02)), brassMat);
    latch.position.set(0, 1.03, 0.065);
    catPlinthGroup.add(latch);

    // Upright brass-framed ledger plaque reading saved Ch 01 state dynamically.
    catCanvas = document.createElement('canvas');
    catCanvas.width = 512;
    catCanvas.height = 308;
    catCtx = catCanvas.getContext('2d');
    catTex = new THREE.CanvasTexture(catCanvas);
    catTex.colorSpace = THREE.SRGBColorSpace;
    standaloneTextures.push(catTex);

    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.28, 0.022)), brassMat);
    frame.position.set(0, 1.24, -0.08);
    frame.rotation.x = -0.14;
    frame.castShadow = true;
    catPlinthGroup.add(frame);

    const plaqueFace = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.43, 0.258)),
      trackMat(new THREE.MeshStandardMaterial({ map: catTex, roughness: 0.84, metalness: 0.02 })),
    );
    plaqueFace.position.set(0, 1.24, -0.067);
    plaqueFace.rotation.x = -0.14;
    catPlinthGroup.add(plaqueFace);

    catPlinthGroup.add(createSoftContactShadow(0.88, 0.78, 0.45, shadowTex));
    root.add(catPlinthGroup);
  };

  return {
    id: 'ch3',

    mount(chapterCtx: ChapterContext): void {
      ctx = chapterCtx;
      ensembleBuckets = new Map();
      totalBatchRuns = 0;
      trialCounter = 0;
      repeatStreak = 0;
      hasCollapsed = false;
      lastCollapsedOutcome = null;
      lastOutcomeLabel = null;
      lastMeasuredBasis = null;
      lastTrialId = null;
      revisitedCatOpen = false;
      pulseProgress = -1;
      ghostOpacity = 0;
      leverPull = 0;
      leverTarget = 0;
      outcomeNeedleCurrent = 0;
      outcomeNeedleTarget = 0;

      // Restore user preferences from saved ledger (never mutates Ch 01 sealed box on mount!).
      const saved = ctx.resultsDb.getState();
      prepThetaRad = saved.ch3.lastPreparedState.thetaRad;
      prepPhiRad = saved.ch3.lastPreparedState.phiRad;
      prepPreset = inferPresetId(prepThetaRad, prepPhiRad);
      activeBasis = saved.ch3.lastBasis;
      gammaRad = saved.ch3.lastGammaRad || Math.PI / 3;
      comparisonOpened = saved.ch3.comparisonModalOpened;
      currentState = stateFromAngles(prepThetaRad, prepPhiRad);

      // Read Ch 01 locked box read-only if it already exists.
      if (saved.ch1.activeSealedBox) {
        revisitedCatBox = saved.ch1.activeSealedBox;
        revisitedCatIsFallback = saved.ch1.activeSealedBox.boxId === 'box-1935-direct-init';
      } else {
        revisitedCatBox = null;
        revisitedCatIsFallback = false;
      }

      stepPrepared = true;
      stepBasisSelected = false;
      stepInspectedProbs = false;
      stepMeasured = false;
      stepObservedCollapse = false;
      stepRepeatedSame = false;
      stepChangedBasisAfterCollapse = false;
      stepComparedEmpirical = false;

      const initBv = blochVector(currentState);
      displayedBloch.copy(physicsToSceneBloch(initBv.x, initBv.y, initBv.z));
      ghostBloch.copy(displayedBloch);

      const q = ctx.getEffectiveQuality();
      ctx.scene.background = new THREE.Color('#27231e');
      ctx.scene.fog = new THREE.FogExp2('#2e2822', 0.028);

      root = new THREE.Group();
      root.name = 'ch3-root';

      // Procedural textures (all tracked for clean dispose).
      const parquet = createParquetTextureSet([3, 3]);
      const walnut = createWalnutTextureSet(512, 512, [2, 2], 1927);
      const plaster = createPlasterWallTextureSet('#8e7f67', [2, 1]);
      const brass = createBrushedBrassTextureSet();
      textureSets.push(parquet, walnut, plaster, brass);

      const windowTex = createCopenhagenWindowTexture();
      const chalkTex = createCh3InstituteChalkboardTexture();
      const placardTex = createCh3PlacardTexture();
      const clockDialTex = createClockDialTexture();
      const shadowTex = createContactShadowTexture();
      const dustTex = createDustMoteTexture();
      standaloneTextures.push(windowTex, chalkTex, placardTex, clockDialTex, shadowTex, dustTex);

      const brassMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: brass.map,
          bumpMap: brass.bumpMap,
          bumpScale: 0.004,
          roughnessMap: brass.roughnessMap,
          roughness: 0.28,
          metalness: 0.88,
        }),
      );
      const ironMat = trackMat(
        new THREE.MeshStandardMaterial({ color: '#2b2d2f', roughness: 0.56, metalness: 0.72 }),
      );
      const copperMat = trackMat(
        new THREE.MeshStandardMaterial({ color: '#b56e45', roughness: 0.32, metalness: 0.86 }),
      );

      // Lighting: strictly 1 shadow-casting DirectionalLight (Nordic daylight from right window).
      hemiLight = new THREE.HemisphereLight('#dce4ea', '#6b5338', 0.92);
      root.add(hemiLight);

      sunLight = new THREE.DirectionalLight('#f8e8c8', 2.05);
      sunLight.position.set(4.8, 3.6, 1.4);
      sunLight.castShadow = q !== 'low';
      sunLight.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
      sunLight.shadow.camera.near = 1;
      sunLight.shadow.camera.far = 14;
      sunLight.shadow.camera.left = -4.2;
      sunLight.shadow.camera.right = 4.2;
      sunLight.shadow.camera.top = 3.8;
      sunLight.shadow.camera.bottom = -2.2;
      sunLight.shadow.bias = -0.0008;
      root.add(sunLight);

      // Soft non-shadow cool window bounce fill + warm back chalkboard wash.
      const winBounce = new THREE.PointLight('#dce6ee', 1.25, 7.2, 1.8);
      winBounce.position.set(2.8, 2.2, -0.35);
      root.add(winBounce);

      const boardFill = new THREE.PointLight('#f2dec0', 0.85, 6.0, 1.8);
      boardFill.position.set(0, 2.75, -1.65);
      root.add(boardFill);

      // Architectural shell + subtle volumetric daylight cone.
      root.add(buildCopenhagenRoom(parquet, walnut, plaster, windowTex, brassMat));

      if (q !== 'low') {
        windowCone = createVolumetricCone(4.4, 0.72, 1.85, '#f6e7c6', 0.048);
        windowCone.position.set(1.9, 1.82, -0.45);
        windowCone.rotation.z = -1.04;
        root.add(windowCone);
      }

      // Flanking walnut bookshelves on back wall.
      const shelfL = buildBookshelf(1.12, 2.32, 0.34, walnut, 1926);
      shelfL.position.set(-2.45, 0, -2.66);
      root.add(shelfL);
      const shelfR = buildBookshelf(1.12, 2.32, 0.34, walnut, 1928);
      shelfR.position.set(2.45, 0, -2.66);
      root.add(shelfR);

      // Framed Slate Chalkboard (obj-ch3-chalkboard-compare).
      chalkboardMesh = new THREE.Group();
      chalkboardMesh.name = 'ch3-chalkboard-compare';
      chalkboardMesh.position.set(0.0, 2.02, -2.84);
      const boardFrame = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(3.26, 1.62, 0.06)),
        trackMat(new THREE.MeshStandardMaterial({ map: walnut.map, roughness: 0.5 })),
      );
      chalkboardMesh.add(boardFrame);
      const boardFace = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(3.08, 1.46)),
        trackMat(new THREE.MeshStandardMaterial({ map: chalkTex, roughness: 0.92 })),
      );
      boardFace.position.z = 0.032;
      chalkboardMesh.add(boardFace);
      const chalkTray = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.18, 0.05, 0.11)), brassMat);
      chalkTray.position.set(0, -0.80, 0.045);
      chalkboardMesh.add(chalkTray);
      root.add(chalkboardMesh);

      // Framed Bohr–Heisenberg placard on left wall.
      const placardGroup = new THREE.Group();
      placardGroup.position.set(-ROOM_W / 2 + 0.04, 1.92, -0.18);
      placardGroup.rotation.y = Math.PI / 2;
      const pFrame = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.16, 1.42, 0.04)),
        trackMat(new THREE.MeshStandardMaterial({ map: walnut.map, roughness: 0.48 })),
      );
      placardGroup.add(pFrame);
      const pFace = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(1.06, 1.32)),
        trackMat(new THREE.MeshStandardMaterial({ map: placardTex, roughness: 0.85 })),
      );
      pFace.position.z = 0.022;
      placardGroup.add(pFace);
      root.add(placardGroup);

      // Pendulum regulator clock on left-front wall.
      clockHandle = buildPendulumClock(walnut, brass, clockDialTex);
      clockHandle.group.position.set(-ROOM_W / 2 + 0.1, 1.98, 1.28);
      clockHandle.group.rotation.y = Math.PI / 2;
      root.add(clockHandle.group);

      // Build measurement bench & miniature Ch 01 cat revisit plinth.
      buildMeasurementBench(walnut, brass, brassMat, ironMat, copperMat, shadowTex);
      buildCatRevisitPlinth(walnut, brassMat, shadowTex);

      dustHandle = createDustMotes(
        110,
        { min: new THREE.Vector3(-2.4, 0.8, -1.8), max: new THREE.Vector3(2.8, 2.8, 1.4) },
        dustTex,
        '#f6e7c6',
      );
      root.add(dustHandle.points);

      ctx.scene.add(root);

      updateLiveVisualTargets();
      redrawCounterCanvas();
      redrawCatPlaque();

      // Register disjoint obj-* 3D interactables.
      interactables = [
        {
          id: 'obj-ch3-prep-source',
          mesh: emitterGroup!,
          label: 'Particle Source (|+⟩)',
          actionHint: 'Cycle prepared qubit state (|+⟩, |0⟩, |1⟩, |−⟩, |+i⟩)',
          enabled: true,
          stationId: 'ch3-source',
          onInteract: () => {
            const idx = PREP_PRESETS.findIndex((p) => p.id === prepPreset);
            applyPreset(PREP_PRESETS[(idx + 1) % PREP_PRESETS.length].id);
          },
        },
        {
          id: 'obj-ch3-analyzer-ring',
          mesh: analyzerGroup!,
          label: 'Analyzer Ring (Z)',
          actionHint: 'Rotate measurement basis (Z → X → Y → γ=60°)',
          enabled: true,
          stationId: 'ch3-analyzer',
          onInteract: () => {
            const order: Ch3BasisId[] = ['Z', 'X', 'Y', 'gamma'];
            const next = order[(order.indexOf(activeBasis) + 1) % order.length];
            selectBasis(next);
          },
        },
        {
          id: 'obj-ch3-collapse-chamber',
          mesh: blochChamberGroup!,
          label: 'Bloch Model (Textbook Collapse)',
          actionHint: 'Inspect textbook state-collapse visualization note',
          enabled: true,
          stationId: 'ch3-source',
          onInteract: () => {
            stepInspectedProbs = true;
            pushNotebook();
            ctx?.showToast('Educational Model: textbook projection updates |ψ⟩ → |mₖ⟩ upon measurement.', 'warm');
          },
        },
        {
          id: 'obj-ch3-prob-meters',
          mesh: probMetersGroup!,
          label: 'Born-Rule Galvanometers',
          actionHint: 'Inspect live P(+) and P(−) Born probabilities',
          enabled: true,
          stationId: 'ch3-analyzer',
          onInteract: () => {
            stepInspectedProbs = true;
            ctx?.narration.trigger('ch3.before_measure');
            const p = getActiveProbs();
            ctx?.showToast(`Born rule: P(${ketLabel(p.labelPlus)})=${fmtPct(p.pPlus)}, P(${ketLabel(p.labelMinus)})=${fmtPct(p.pMinus)}.`, 'info');
            pushNotebook();
            renderQuickControls();
          },
        },
        {
          id: 'obj-ch3-measure-btn',
          mesh: leverGroup!,
          label: 'Fire Gate (Measure)',
          actionHint: 'Pull shutter lever to measure current particle',
          enabled: true,
          stationId: 'ch3-analyzer',
          onInteract: () => handleMeasure(false),
        },
        {
          id: 'obj-ch3-outcome-indicator',
          mesh: outcomeGroup!,
          label: 'Outcome Register Drum',
          actionHint: 'Inspect definite eigenvalue outcome (+1 / −1)',
          enabled: true,
          stationId: 'ch3-analyzer',
          onInteract: () => {
            if (!hasCollapsed || !lastOutcomeLabel) {
              ctx?.showToast('No definite record yet — pull Fire Gate to measure.', 'warm');
            } else {
              ctx?.showToast(`Registered ${ketLabel(lastOutcomeLabel)} · same-basis streak: ${repeatStreak}×.`, 'info');
            }
          },
        },
        {
          id: 'obj-ch3-counter',
          mesh: counterGroup!,
          label: 'Empirical Counter Console',
          actionHint: 'Run 20 fresh Born-rule shots to compare with theory',
          enabled: true,
          stationId: 'ch3-analyzer',
          onInteract: () => handleBatchMeasure(20),
        },
        {
          id: 'obj-ch3-cat-revisit',
          mesh: catPlinthGroup!,
          label: "Ch 01 Schrödinger's Cat Plinth",
          actionHint: "Revisit exact saved Ch 01 outcome through Copenhagen lens",
          enabled: true,
          stationId: 'ch3-cat',
          onInteract: () => handleRevisitCat(),
        },
        {
          id: 'obj-ch3-chalkboard-compare',
          mesh: chalkboardMesh!,
          label: 'Copenhagen Chalkboard',
          actionHint: 'Open Copenhagen vs. Many-Worlds comparison modal',
          enabled: true,
          stationId: 'ch3-chalkboard',
          onInteract: () => handleOpenComparison(),
        },
      ];

      syncInteractables();
      renderQuickControls();
      pushNotebook();

      // Apply overview spawn camera (slightly narrower/further on mobile so bench fits cleanly).
      const isNarrow = typeof window !== 'undefined' && window.innerWidth <= 768;
      ctx.controller.setBounds(makeRoomBounds());
      if (isNarrow) {
        ctx.controller.setCameraPose([0.1, 1.56, 2.52], { lookAt: [0.02, 1.04, -0.62] }, true);
      } else {
        ctx.controller.setCameraPose([0.68, 1.56, 2.38], { lookAt: [0.18, 1.06, -0.66] }, true);
      }

      ctx.audio.setAmbience('lab-vintage');
      ctx.audio.setClockRate(1.0);
      ctx.narration.trigger('ch3.enter');
      ctx.narration.trigger('ch3.before_measure');

      if (ctx.launchOptions?.revisitCat) {
        handleRevisitCat();
      } else if (ctx.launchOptions?.openComparison) {
        handleOpenComparison();
      }
    },

    update(dt: number, elapsed: number): void {
      if (!ctx) return;
      const reduced = ctx.getSettings().reducedMotion;
      const rate = reduced ? 1 : Math.min(1, dt * 8.5);

      clockHandle?.update(elapsed, 1.0);
      dustHandle?.update(elapsed, ctx.graphics.getDustParticleScale());

      // Subtle vacuum tube & emitter filament warm breathe.
      const breathe = reduced ? 0 : Math.sin(elapsed * 2.1) * 0.08;
      if (emitterCoreMat) emitterCoreMat.emissiveIntensity = 0.72 + breathe;
      tubeFilamentMats.forEach((m, i) => {
        m.emissiveIntensity = 0.78 + (reduced ? 0 : Math.sin(elapsed * 1.9 + i * 1.1) * 0.1);
      });

      // Prep dial needle tracks θ.
      if (emitterDialNeedle) {
        emitterDialNeedle.rotation.z = -((prepThetaRad / Math.PI) * 1.4 - 0.7) * Math.PI * 0.6;
      }

      // Analyzer gimbal ring physically rotates to match basis (Z=0, X=pi/2, gamma=gammaRad, Y=0 + transverse coil).
      let targetRot = 0;
      if (activeBasis === 'X') targetRot = Math.PI / 2;
      else if (activeBasis === 'gamma') targetRot = gammaRad;
      else if (activeBasis === 'Y') targetRot = 0;
      analyzerAngleCurrent = THREE.MathUtils.lerp(analyzerAngleCurrent, targetRot, rate);
      if (analyzerDrumPivot) {
        analyzerDrumPivot.rotation.x = analyzerAngleCurrent;
      }
      if (analyzerFrontPointer) {
        analyzerFrontPointer.rotation.z = -analyzerAngleCurrent;
      }
      if (analyzerYCoilGroup) {
        analyzerYCoilGroup.visible = activeBasis === 'Y';
      }

      // Bloch visualization dome axes & smooth vector collapse animation.
      const targetBv = blochVector(currentState);
      const targetVec = physicsToSceneBloch(targetBv.x, targetBv.y, targetBv.z);
      displayedBloch.lerp(targetVec, reduced ? 1 : Math.min(1, dt * 7.5));
      if (blochVecPivot) {
        orientPivotAlong(blochVecPivot, displayedBloch);
      }
      if (blochGhostPivot && blochGhostMat) {
        orientPivotAlong(blochGhostPivot, ghostBloch);
        if (ghostOpacity > 0.005) {
          ghostOpacity = Math.max(0, ghostOpacity - dt * 0.55);
          blochGhostMat.opacity = ghostOpacity;
          blochGhostPivot.visible = true;
        } else {
          blochGhostPivot.visible = false;
        }
      }
      if (blochAxisPivot) {
        if (activeBasis === 'Z') blochAxisPivot.rotation.set(0, 0, 0);
        else if (activeBasis === 'X') blochAxisPivot.rotation.set(0, 0, -Math.PI / 2);
        else if (activeBasis === 'gamma') blochAxisPivot.rotation.set(0, 0, -gammaRad);
        else blochAxisPivot.rotation.set(Math.PI / 2, 0, 0);
      }
      if (blochYAxisDot) {
        blochYAxisDot.visible = activeBasis === 'Y';
      }

      // Twin Born-rule galvanometer needles (-0.65..+0.65 rad span mapped to 0..100%).
      if (meterPlusNeedle) {
        const tgt = -((needlePlusNorm * 2 - 1) * 0.68);
        meterPlusNeedle.rotation.z = THREE.MathUtils.lerp(meterPlusNeedle.rotation.z, tgt, rate);
      }
      if (meterMinusNeedle) {
        const tgt = -((needleMinusNorm * 2 - 1) * 0.68);
        meterMinusNeedle.rotation.z = THREE.MathUtils.lerp(meterMinusNeedle.rotation.z, tgt, rate);
      }

      // Firing gate lever spring-return.
      leverPull = THREE.MathUtils.lerp(leverPull, leverTarget, reduced ? 1 : Math.min(1, dt * 11));
      if (leverPivot) {
        leverPivot.rotation.x = leverPull;
      }

      // Outcome eigenvalue needle & indicator lamps.
      outcomeNeedleCurrent = THREE.MathUtils.lerp(outcomeNeedleCurrent, outcomeNeedleTarget, rate);
      if (outcomeNeedlePivot) {
        outcomeNeedlePivot.rotation.z = -outcomeNeedleCurrent;
      }
      if (outcomePlusLampMat && outcomeMinusLampMat) {
        outcomePlusLampMat.emissiveIntensity =
          hasCollapsed && lastCollapsedOutcome === 0 ? 1.45 : 0.08;
        outcomeMinusLampMat.emissiveIntensity =
          hasCollapsed && lastCollapsedOutcome === 1 ? 1.45 : 0.08;
      }

      // Transient particle pulse moving along rail from source to outcome drum.
      if (pulseMesh && pulseProgress >= 0) {
        pulseProgress += dt * 3.2;
        if (pulseProgress >= 1) {
          pulseProgress = -1;
          pulseMesh.visible = false;
        } else {
          pulseMesh.visible = true;
          const px = THREE.MathUtils.lerp(-0.66, 0.68, pulseProgress);
          const pyOffset =
            pulseProgress > 0.55
              ? (pulseOutcome === 0 ? 1 : -1) * Math.min(1, (pulseProgress - 0.55) / 0.45) * 0.075
              : 0;
          pulseMesh.position.set(px, RAIL_Y + pyOffset, RAIL_Z);
        }
      }
    },

    getStations(): StationDefinition[] {
      return getStations();
    },

    getInteractiveObjects(): Interactable[] {
      return interactables;
    },

    getRoomBounds(): RoomBounds {
      return makeRoomBounds();
    },

    getPhysicsSnapshot(): Record<string, unknown> {
      const probs = getActiveProbs();
      const prepProbs = getPreparedProbs();
      const bv = blochVector(currentState);
      const bucket = getCurrentBucket();
      const ang = anglesFromState(currentState);
      return {
        preparedPreset: prepPreset,
        preparedThetaDeg: radToDeg(prepThetaRad),
        preparedPhiDeg: radToDeg(prepPhiRad),
        currentThetaDeg: radToDeg(ang.thetaRad),
        currentPhiDeg: radToDeg(ang.phiRad),
        blochVector: bv,
        basis: activeBasis,
        gammaDeg: radToDeg(gammaRad),
        probPlus: probs.pPlus,
        probMinus: probs.pMinus,
        preparedProbPlus: prepProbs.pPlus,
        preparedProbMinus: prepProbs.pMinus,
        hasCollapsed,
        lastCollapsedOutcome,
        lastOutcomeLabel,
        repeatStreak,
        empiricalTotal: bucket.total,
        empiricalPlus: bucket.plusCount,
        trialCounter,
        stepsCompleted: countCompletedSteps(),
        revisitedCatBoxId: revisitedCatBox?.boxId ?? null,
        revisitedCatOutcome: revisitedCatBox?.outcome ?? null,
        revisitedCatIsFallback,
        comparisonOpened,
      };
    },

    setDebugState(patch: Record<string, unknown>): void {
      if (patch.preset === 'zero' || patch.preset === 'plus' || patch.preset === 'one' || patch.preset === 'minus' || patch.preset === 'plusi') {
        applyPreset(patch.preset);
      }
      if (typeof patch.thetaRad === 'number' || typeof patch.phiRad === 'number') {
        applyCustomAngles(
          typeof patch.thetaRad === 'number' ? patch.thetaRad : prepThetaRad,
          typeof patch.phiRad === 'number' ? patch.phiRad : prepPhiRad,
          true,
        );
      }
      if (typeof patch.gammaRad === 'number') {
        gammaRad = Math.max(0, Math.min(Math.PI, patch.gammaRad));
      }
      if (patch.basis === 'Z' || patch.basis === 'X' || patch.basis === 'Y' || patch.basis === 'gamma') {
        selectBasis(patch.basis, true);
      }
      if (typeof patch.measureCount === 'number' && patch.measureCount > 0) {
        const n = Math.min(200, Math.floor(patch.measureCount));
        if (n === 1) handleMeasure(false);
        else handleBatchMeasure(n);
      }
      if (patch.revisitCat === true) {
        handleRevisitCat();
      }
      if (patch.openComparison === true) {
        handleOpenComparison();
      }
    },

    dispose(): void {
      cancelPulseTimer?.();
      cancelPulseTimer = null;
      cancelLeverTimer?.();
      cancelLeverTimer = null;

      if (controlsRoot) {
        controlsRoot.textContent = '';
        controlsRoot = null;
      }
      if (root) {
        ctx?.scene.remove(root);
        disposeObjectTree(root);
        root = null;
      }
      for (const g of sharedGeometries) g.dispose();
      sharedGeometries = [];
      for (const m of sharedMaterials) m.dispose();
      sharedMaterials = [];
      for (const set of textureSets) set.dispose();
      textureSets = [];
      for (const tex of standaloneTextures) tex.dispose();
      standaloneTextures = [];

      dustHandle = null;
      clockHandle = null;
      deskLamp = null;
      sunLight = null;
      hemiLight = null;
      windowCone = null;
      emitterGroup = null;
      emitterDialNeedle = null;
      emitterCoreMat = null;
      analyzerGroup = null;
      analyzerDrumPivot = null;
      analyzerFrontPointer = null;
      analyzerYCoilGroup = null;
      blochChamberGroup = null;
      blochVecPivot = null;
      blochGhostPivot = null;
      blochGhostMat = null;
      blochAxisPivot = null;
      blochYAxisDot = null;
      leverGroup = null;
      leverPivot = null;
      probMetersGroup = null;
      meterPlusNeedle = null;
      meterMinusNeedle = null;
      outcomeGroup = null;
      outcomeNeedlePivot = null;
      outcomePlusLampMat = null;
      outcomeMinusLampMat = null;
      counterGroup = null;
      tubeFilamentMats = [];
      catPlinthGroup = null;
      chalkboardMesh = null;
      pulseMesh = null;
      pulseMat = null;
      counterCanvas = null;
      counterCtx = null;
      counterTex = null;
      catCanvas = null;
      catCtx = null;
      catTex = null;
      interactables = [];
      ctx = null;
    },
  };
}
