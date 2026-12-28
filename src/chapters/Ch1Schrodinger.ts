// Phase 2: Experience 01 — Schrödinger's Cat ("The Unopened Box", 1935)
// Atmospheric 1930s European physics study with full 11-step interactive sequence,
// custom 3D laboratory apparatus, exact half-life decay physics, immutable seeded sealed box,
// dynamic notebook/SVG updates, first-person narration, and procedural Web Audio foley.

import * as THREE from 'three';
import {
  DEFAULT_HALF_LIFE_S,
  MAX_DURATION_S,
  MIN_DURATION_S,
  commitSealedBox,
  decayConstant,
  decayProbability,
  deriveNextTrialSeed,
  makeBoxId,
  survivalProbability,
} from '../physics/decay';
import {
  CH1_THOUGHT_EXPERIMENT_DISCLAIMER,
  getEpistemicBadge,
} from '../physics/interpretations';
import { getReferencesForChapter } from '../physics/references';
import type {
  CatOutcome,
  PredictionChoice,
  SealedBoxRecord,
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
  buildLeatherChair,
  buildPaperStack,
  buildPendulumClock,
  buildStudyRoom,
  buildWalnutDesk,
  createDustMotes,
  createSoftContactShadow,
  disposeObjectTree,
  type BankersLampHandle,
  type DustMotesHandle,
  type PendulumClockHandle,
  type StudyRoomHandle,
} from '../core/roomHelpers';
import {
  createBrassPlaqueTexture,
  createBrushedBrassTextureSet,
  createCh1DraftPaperTexture,
  createCh1DurationDialTexture,
  createChalkboardTexture,
  createClockDialTexture,
  createContactShadowTexture,
  createDustMoteTexture,
  createGeigerScaleTexture,
  createParchmentTexture,
  createParquetTextureSet,
  createPlasterWallTextureSet,
  createRainGlassTexture,
  createStopwatchDialTexture,
  createWalnutTextureSet,
  createWoodcutCatPlateTexture,
  type PbrTextureSet,
} from '../core/textures';

const STATIONS: StationDefinition[] = [
  {
    id: 'ch1-overview',
    label: 'Study Overview',
    position: [-0.28, 1.56, 2.38],
    lookAt: [0.12, 1.06, -0.78],
    fov: 52,
    hint: 'Walk toward the laboratory bench, select Apparatus Bench, or inspect the 1935 paper draft.',
  },
  {
    id: 'ch1-desk',
    label: 'Apparatus Bench',
    position: [-0.14, 1.50, 1.24],
    lookAt: [0.22, 0.90, -0.78],
    fov: 50,
    hint: 'Follow the apparatus from left to right: draft, atom, detector, dial, cable, token, box, timer.',
  },
  {
    id: 'ch1-box',
    label: 'Experimental Chamber',
    position: [0.54, 1.44, 0.48],
    lookAt: [0.40, 1.00, -0.82],
    fov: 48,
    hint: 'Close the chamber to seal the thought experiment; unlatch it once the timer completes and you predict.',
  },
  {
    id: 'ch1-chalkboard',
    label: 'Equations & Notes',
    position: [-0.08, 1.56, 0.88],
    lookAt: [0.06, 2.00, -2.84],
    fov: 48,
  },
  {
    id: 'ch1-window',
    label: 'Twilight Window',
    position: [0.24, 1.56, 1.12],
    lookAt: [2.95, 1.88, -0.82],
    fov: 52,
  },
];

const DURATION_PRESETS = [15, 30, 60, 120, 180] as const;
const HALF_LIFE_OPTIONS = [30, 60, 120] as const;
const DESK_CENTER = new THREE.Vector3(0, 0.78, -0.78);
const SPAWN_POS: [number, number, number] = [-0.28, 1.56, 2.38];
const SPAWN_LOOK: [number, number, number] = [0.12, 1.06, -0.78];

const CAT_TRAY_POS = new THREE.Vector3(0.74, 0.792, -0.42);
const CAT_BOX_POS = new THREE.Vector3(0.42, 0.812, -0.84);

function clampDuration(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_HALF_LIFE_S;
  return Math.max(MIN_DURATION_S, Math.min(MAX_DURATION_S, Math.round(v)));
}

function clampHalfLife(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return DEFAULT_HALF_LIFE_S;
  return Math.max(10, Math.min(3600, Math.round(v)));
}

function fmtPct(p: number): string {
  return `${(p * 100).toFixed(1)}%`;
}

function fmtSec(s: number): string {
  return `${Math.max(0, s).toFixed(s < 10 && s % 1 !== 0 ? 1 : 0)}s`;
}

function computeNextInitialSeed(existingTrialsCount: number, lastSeed?: number): number {
  if (lastSeed !== undefined) {
    return deriveNextTrialSeed(lastSeed, existingTrialsCount);
  }
  // Seed deterministically yet varied across fresh runs without calling Math.random on reopen.
  const base = (1935 ^ Math.imul(existingTrialsCount + 1, 0x9e3779b1)) >>> 0;
  return deriveNextTrialSeed(base, existingTrialsCount + 1);
}

interface PulseTarget {
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  baseEmissive: THREE.Color;
  baseIntensity: number;
  interactableId: string;
}

export function createCh1Schrodinger(): ChapterModule {
  let ctx: ChapterContext | null = null;
  let root: THREE.Group | null = null;
  let roomHandle: StudyRoomHandle | null = null;
  let lampHandle: BankersLampHandle | null = null;
  let clockHandle: PendulumClockHandle | null = null;
  let dustHandle: DustMotesHandle | null = null;
  let hemiLight: THREE.HemisphereLight | null = null;
  let moonLight: THREE.DirectionalLight | null = null;
  let fillLight: THREE.PointLight | null = null;
  let boxInnerLight: THREE.PointLight | null = null;

  // Dynamic apparatus handles
  let atomNucleusGroup: THREE.Group | null = null;
  let atomShells: THREE.Mesh[] = [];
  let atomCoreMat: THREE.MeshStandardMaterial | null = null;
  let detectorNeedlePivot: THREE.Group | null = null;
  let detectorLampMat: THREE.MeshStandardMaterial | null = null;
  let durationKnobPivot: THREE.Group | null = null;
  let cableUnpluggedGroup: THREE.Group | null = null;
  let cablePluggedGroup: THREE.Group | null = null;
  let outcomeLampMat: THREE.MeshStandardMaterial | null = null;
  let outcomeFlagPivot: THREE.Group | null = null;
  let catTokenGroup: THREE.Group | null = null;
  let catRiserStem: THREE.Mesh | null = null;
  let catPlateMat: THREE.MeshStandardMaterial | null = null;
  let lidPivot: THREE.Group | null = null;
  let latchPivot: THREE.Group | null = null;
  let stopwatchHandPivot: THREE.Group | null = null;
  let timerLeverPivot: THREE.Group | null = null;
  let predSlipMat: THREE.MeshStandardMaterial | null = null;

  let catTexSealed: THREE.CanvasTexture | null = null;
  let catTexAlive: THREE.CanvasTexture | null = null;
  let catTexDead: THREE.CanvasTexture | null = null;

  let textureSets: PbrTextureSet[] = [];
  let standaloneTextures: THREE.Texture[] = [];
  let interactables: Interactable[] = [];
  let pulseTargets: PulseTarget[] = [];

  // Experiment state
  let stepReached = 0; // 0 = just entered, 1..11 = completed step index
  let halfLifeSec = DEFAULT_HALF_LIFE_S;
  let durationSec = DEFAULT_HALF_LIFE_S;
  let prediction: PredictionChoice = 'undecided';
  let predictionChosen = false;

  let cableConnected = false;
  let catPlaced = false;
  let boxOpen = true;
  let timerRunning = false;
  let timerDone = false;
  let elapsedRunSec = 0;
  let geigerAccumSec = 0;
  let detectorNeedleTarget = -0.78;
  let detectorNeedleCurr = -0.78;

  let currentSeed = 1935;
  let currentBoxId = makeBoxId(1935);
  let activeRecord: SealedBoxRecord | null = null;
  let resultObserved = false;
  let isViewingRestoredBox = false;
  let hesitationTriggered = false;
  let cancelHesitationTimer: (() => void) | null = null;

  // Animation interpolation targets
  let lidAngle = -1.82;
  let lidTarget = -1.82;
  let latchAngle = -0.65;
  let latchTarget = -0.65;
  let leverAngle = -0.48;
  let leverTarget = -0.48;
  let catLerp = 0;
  let catLerpTarget = 0;
  let catRevealRise = 0;
  let knobAngleTarget = 0;
  let knobAngleCurr = 0;

  let spawnWalkedDist = 0;
  let lastCamPos = new THREE.Vector3(...SPAWN_POS);
  let lastNotebookElapsedUpdate = -1;
  let lastControlsTimerInt = -1;

  // Persistent DOM container reference for quick-controls
  let controlsRoot: HTMLDivElement | null = null;

  const clearHesitationTimer = (): void => {
    if (cancelHesitationTimer) {
      cancelHesitationTimer();
      cancelHesitationTimer = null;
    }
  };

  const getCurrentOutcome = (): CatOutcome | null => activeRecord?.outcome ?? null;

  const getProbabilities = () => {
    const t = timerRunning ? Math.min(durationSec, elapsedRunSec) : durationSec;
    return {
      pDec: decayProbability(t, halfLifeSec),
      pSurv: survivalProbability(t, halfLifeSec),
      pFinalDec: decayProbability(durationSec, halfLifeSec),
      pFinalSurv: survivalProbability(durationSec, halfLifeSec),
      lambda: decayConstant(halfLifeSec),
    };
  };

  const updateCatPlateAppearance = (): void => {
    if (!catPlateMat) return;
    if (resultObserved && activeRecord) {
      catPlateMat.map = activeRecord.outcome === 'alive' ? catTexAlive : catTexDead;
    } else {
      catPlateMat.map = catTexSealed;
    }
    catPlateMat.needsUpdate = true;
  };

  const updateOutcomeIndicator = (): void => {
    if (!outcomeLampMat || !outcomeFlagPivot) return;
    if (resultObserved && activeRecord) {
      if (activeRecord.outcome === 'alive') {
        outcomeLampMat.color.set('#3e8558');
        outcomeLampMat.emissive.set('#4c9e69');
        outcomeLampMat.emissiveIntensity = 0.72;
        outcomeFlagPivot.rotation.z = 0.08;
      } else {
        outcomeLampMat.color.set('#9e4033');
        outcomeLampMat.emissive.set('#b84b3c');
        outcomeLampMat.emissiveIntensity = 0.78;
        outcomeFlagPivot.rotation.z = -0.82;
      }
    } else if (cableConnected) {
      outcomeLampMat.color.set('#c4984a');
      outcomeLampMat.emissive.set('#c89c52');
      outcomeLampMat.emissiveIntensity = 0.36;
      outcomeFlagPivot.rotation.z = 0.02;
    } else {
      outcomeLampMat.color.set('#554a3c');
      outcomeLampMat.emissive.set('#1f1a14');
      outcomeLampMat.emissiveIntensity = 0.04;
      outcomeFlagPivot.rotation.z = 0.0;
    }
  };

  const updateDurationKnobAngle = (): void => {
    const frac = Math.max(0, Math.min(1, (durationSec - MIN_DURATION_S) / (MAX_DURATION_S - MIN_DURATION_S)));
    // Rotate smoothly across ~260 deg matching brass plate marks.
    knobAngleTarget = THREE.MathUtils.lerp(Math.PI * 0.72, -Math.PI * 0.72, frac);
  };

  const updatePredictionSlipTint = (): void => {
    if (!predSlipMat) return;
    if (!predictionChosen) {
      predSlipMat.color.set('#f0e7d6');
    } else if (prediction === 'alive') {
      predSlipMat.color.set('#dfece2');
    } else if (prediction === 'dead') {
      predSlipMat.color.set('#f0dfdc');
    } else {
      predSlipMat.color.set('#ece4d4');
    }
  };

  const getStepPromptInfo = (): { current: number; label: string; objective: string; explanation: string; reflection: string } => {
    if (resultObserved && activeRecord) {
      const outcomeWord = activeRecord.outcome === 'alive' ? 'ALIVE (undecayed)' : 'DECAYED (dead — symbolic plate)';
      const predNote =
        activeRecord.prediction === 'undecided'
          ? 'You withheld a guess.'
          : activeRecord.prediction === activeRecord.outcome
            ? `Your prediction (${activeRecord.prediction}) matched this run.`
            : `Your prediction (${activeRecord.prediction}) did not match — probability guarantees odds, not single outcomes.`;
      return {
        current: 11,
        label: 'Result Recorded',
        objective: 'Close and reopen this exact box to verify outcome immutability, repeat with a new seed, or compare interpretations.',
        explanation: `Observation complete: ${outcomeWord}. ${predNote} Reopening this same box (${activeRecord.boxId}) always shows the identical recorded result (opened ${activeRecord.openedCount}×). Only clicking "Repeat the experiment" prepares a fresh atom and new seed.`,
        reflection: 'Where does the quantum world end and our everyday world begin?',
      };
    }

    if (stepReached === 0) {
      return {
        current: 1,
        label: 'Inspect Desk & Draft',
        objective: 'Walk toward the laboratory desk or inspect the 1935 paper draft.',
        explanation:
          "Schrödinger drafted this thought experiment on paper in 1935 to question what happens if microscopic quantum rules are applied naively to everyday objects. No real cat was ever placed inside a box.",
        reflection: 'What does it mean to connect a single microscopic decay to a macroscopic dial?',
      };
    }
    if (stepReached === 1) {
      return {
        current: 2,
        label: 'Inspect Atom Source',
        objective: 'Inspect the simulated radioactive atom chamber on the left of the bench.',
        explanation:
          'Radioactive decay is fundamentally probabilistic: you cannot predict the exact second a single unstable nucleus decays, only the probability accumulated over time from its half-life T½.',
        reflection: 'If the rule gives only a probability, is the exact decay instant hidden or truly undetermined beforehand?',
      };
    }
    if (stepReached === 2) {
      return {
        current: 3,
        label: 'Examine Detector',
        objective: 'Examine the virtual Geiger-Müller decay detector.',
        explanation:
          'The detector converts a microscopic decay particle into a macroscopic pointer deflection and click. On its own, it simply registers whether a decay occurred.',
        reflection: 'At what physical scale does a quiet signal turn into an irreversible record?',
      };
    }
    if (stepReached === 3) {
      return {
        current: 4,
        label: 'Set Duration & T½',
        objective: 'Choose the half-life T½ and waiting duration t using the dial or controls, then confirm.',
        explanation:
          'Each elapsed half-life cuts the survival chance in half: P(decay) = 1 − 2^(−t/T½). At t = T½, odds are exactly 50/50. This accelerated clock preserves the same dimensionless ratio t/T½ as Schrödinger’s 1-hour paper scenario.',
        reflection: 'Watch the decay curve in your notebook: why does doubling t from 1·T½ to 2·T½ yield 75% instead of 100%?',
      };
    }
    if (stepReached === 4) {
      return {
        current: 5,
        label: 'Connect Cable',
        objective: 'Connect the braided brass cable between the decay detector and the box indicator.',
        explanation:
          'Linking the detector to the indicator couples their states. In quantum theory, applying unitary evolution to the whole chain entangles the microscopic atom with macroscopic hardware.',
        reflection: 'When two systems interact and become correlated, can you still describe each one completely on its own?',
      };
    }
    if (stepReached === 5) {
      return {
        current: 6,
        label: 'Place Symbolic Cat',
        objective: 'Place the wooden symbolic cat plaque inside the experimental chamber.',
        explanation:
          'This engraved woodcut plaque is strictly a non-graphic symbol representing the cat in Schrödinger’s 1935 paper thought experiment. No real animal is harmed or involved.',
        reflection: 'Does a macroscopic cat obey the same linear superposition rules as a single nucleus?',
      };
    }
    if (stepReached === 6) {
      return {
        current: 7,
        label: 'Close Box Lid',
        objective: 'Close the walnut chamber lid to seal the experiment.',
        explanation:
          'Before closing, every part was visible. Once sealed, classical intuition says the atom is simply either decayed or intact behind wood — yet formal linear quantum mechanics writes a superposition of both terms.',
        reflection: 'Now that the box is sealed, what can you actually say about what is happening inside?',
      };
    }
    if (stepReached === 7 || timerRunning) {
      return {
        current: timerRunning ? 9 : 8,
        label: timerRunning ? 'Timer Running' : 'Start Timer',
        objective: timerRunning
          ? 'Wait or fast-forward the timer, and record your prediction (Alive / Dead / Undecided).'
          : 'Pull the brass timer lever to begin the decay interval.',
        explanation:
          'Classical ignorance is like a coin hidden under a cup: it is already heads OR tails. Quantum superposition carries complex amplitudes for both possibilities together — which can interfere microscopically until decoherence or measurement.',
        reflection: 'What separates simply not knowing from a state that carries both terms in the equation?',
      };
    }
    if (!predictionChosen) {
      return {
        current: 9,
        label: 'Predict Outcome',
        objective: 'Record your prediction (Alive, Dead, or Undecided) before unlatching the box.',
        explanation: `The waiting period t = ${fmtSec(durationSec)} (${(durationSec / halfLifeSec).toFixed(2)} T½) has elapsed. Decay probability is ${fmtPct(decayProbability(durationSec, halfLifeSec))}. Even high odds leave room for surprise.`,
        reflection: 'Are you guessing what already happened, or what will become definite upon checking?',
      };
    }
    return {
      current: 10,
      label: 'Open the Box',
      objective: 'Decide when to unlatch and open the sealed chamber to observe the outcome.',
      explanation:
        'Unlatching the box completes the first observation of this trial. Once opened, the result is locked to this box’s seed and ledger record — reopening the same box later will never re-roll nature.',
      reflection: 'Does opening this box change reality, or merely reveal something that has already happened?',
    };
  };

  const pushNotebook = (): void => {
    if (!ctx) return;
    const info = getStepPromptInfo();
    const probs = getProbabilities();
    const trialsCount = ctx.resultsDb.getState().ch1.trials.length;
    const activeSeed = activeRecord?.seed ?? currentSeed;
    const activeBox = activeRecord?.boxId ?? currentBoxId;
    const effDur = activeRecord?.durationSec ?? durationSec;
    const effHalf = activeRecord?.halfLifeSec ?? halfLifeSec;
    const effProb = activeRecord?.decayProbability ?? probs.pDec;
    const effPred = activeRecord?.prediction ?? prediction;
    const curPlotT = timerRunning ? Math.min(effDur, elapsedRunSec) : effDur;

    const nbState: NotebookState = {
      chapterId: 'ch1',
      chapterNumber: '01',
      title: 'The Unopened Box',
      era: 'Vienna, 1935',
      badge: getEpistemicBadge('thought-experiment'),
      secondaryBadges: [
        getEpistemicBadge('mathematical-prediction'),
        getEpistemicBadge('educational-visualization'),
      ],
      disclaimerBanner: {
        kind: 'thought-experiment',
        text: CH1_THOUGHT_EXPERIMENT_DISCLAIMER,
      },
      objective: info.objective,
      stepProgress: {
        current: info.current,
        total: 11,
        label: info.label,
      },
      explanation: info.explanation,
      diagram: {
        kind: 'decay-curve',
        halfLifeSec: effHalf,
        currentTimeSec: curPlotT,
        maxTimeSec: MAX_DURATION_S,
        decayProb: effProb,
        sealed: !boxOpen,
        outcome: resultObserved ? getCurrentOutcome() : null,
      },
      readings: [
        { id: 'ch1-box-id', label: 'Box ID', value: activeBox, mono: true },
        { id: 'ch1-seed', label: 'Seed', value: String(activeSeed >>> 0), mono: true },
        { id: 'ch1-halflife', label: 'Half-life T½', value: `${effHalf} s`, mono: true },
        { id: 'ch1-duration', label: 'Duration t', value: `${Math.round(effDur)} s`, mono: true },
        {
          id: 'ch1-pdecay',
          label: 'P(decay)',
          value: fmtPct(effProb),
          tone: 'warm',
          mono: true,
        },
        {
          id: 'ch1-pintact',
          label: 'P(intact)',
          value: fmtPct(Math.max(0, 1 - effProb)),
          tone: 'slate',
          mono: true,
        },
        {
          id: 'ch1-prediction',
          label: 'Prediction',
          value: predictionChosen || activeRecord ? effPred.toUpperCase() : '—',
          tone:
            effPred === 'alive' && (predictionChosen || activeRecord)
              ? 'alive'
              : effPred === 'dead' && (predictionChosen || activeRecord)
                ? 'dead'
                : 'neutral',
        },
        {
          id: 'ch1-result',
          label: 'Result',
          value: resultObserved && activeRecord ? activeRecord.outcome.toUpperCase() : boxOpen ? 'Unsealed' : 'Sealed',
          tone:
            resultObserved && activeRecord
              ? activeRecord.outcome === 'alive'
                ? 'alive'
                : 'dead'
              : 'amber',
        },
        {
          id: 'ch1-opened-count',
          label: 'Times Opened',
          value: String(activeRecord?.openedCount ?? 0),
          mono: true,
        },
        {
          id: 'ch1-trials-count',
          label: 'Saved Trials',
          value: String(trialsCount),
          mono: true,
        },
      ],
      discoveries: [
        {
          id: 'ch1-disc-thought',
          label: '1935 thought experiment — never run on a real cat',
          unlocked: stepReached >= 1 || resultObserved,
          category: 'thought-experiment',
        },
        {
          id: 'ch1-disc-decay',
          label: 'Radioactive decay is probabilistic (half-life law)',
          unlocked: stepReached >= 4 || resultObserved,
          category: 'established-phenomenon',
        },
        {
          id: 'ch1-disc-entangle',
          label: 'Coupling entangles atom, detector & indicator',
          unlocked: stepReached >= 5 || resultObserved,
          category: 'mathematical-prediction',
        },
        {
          id: 'ch1-disc-ignorance',
          label: 'Classical ignorance vs quantum superposition',
          unlocked: stepReached >= 8 || resultObserved,
          category: 'mathematical-prediction',
        },
        {
          id: 'ch1-disc-measure',
          label: 'Measurement problem & immutable recorded outcome',
          unlocked: resultObserved,
          category: 'open-question',
        },
      ],
      equations: [
        {
          id: 'eq-lambda',
          label: 'Decay Constant',
          expression: 'λ = ln(2) / T½',
          plainMeaning: 'Rate linking half-life T½ to exponential decay probability.',
          optional: true,
        },
        {
          id: 'eq-pdecay',
          label: 'Cumulative Decay Probability',
          expression: 'P(decay, t) = 1 − 2^(−t / T½) = 1 − e^(−λt)',
          plainMeaning: 'Chance the atom decays during interval t; equals 50% when t = T½.',
          optional: true,
        },
        {
          id: 'eq-psi',
          label: 'Coarse-Grained Entangled State',
          expression: '|Ψ(t)⟩ = α(t)|undecayed, intact⟩ + β(t)|decayed, triggered⟩',
          plainMeaning: 'Formal linear evolution with |α|² = 2^(−t/T½) and |β|² = 1 − 2^(−t/T½).',
          optional: true,
        },
      ],
      reflectionQuestion: info.reflection,
      goDeeper: [
        {
          id: 'ch1-deep-ignorance',
          heading: 'Classical Ignorance vs Quantum Superposition',
          body: 'An unviewed coin under a cup is already heads OR tails; probability reflects only our missing knowledge. A quantum superposition carries relative phase between |undecayed⟩ and |decayed⟩, producing interference effects that no classical coin mixture can match.',
          badge: 'mathematical-prediction',
        },
        {
          id: 'ch1-deep-chain',
          heading: 'The Entanglement Chain & Continuous Decay Time',
          body: 'In reality, radioactive decay can occur at any intermediate moment t′ ∈ [0, t], entangling the nucleus with emitted radiation and time of decay. Writing |Ψ(t)⟩ with two terms is a coarse-grained summary whose squared weights match exact survival and decay probabilities.',
          badge: 'mathematical-prediction',
          equation: 'ρ_cat = Tr_E(|Ψ⟩⟨Ψ|) ≈ |α(t)|²|alive⟩⟨alive| + |β(t)|²|dead⟩⟨dead|',
        },
        {
          id: 'ch1-deep-decoherence',
          heading: 'Environmental Decoherence & the Measurement Problem',
          body: 'A macroscopic box, air molecules, and thermal photons interact continuously with its contents, suppressing interference between |alive⟩ and |dead⟩ on unimaginably short timescales — far faster than any human blink. Crucially, decoherence alone yields an improper mixture indistinguishable locally from classical odds; it does not by itself explain why one definite outcome occurs. That remaining gap is the measurement problem. No human consciousness or eyesight is required for a physical apparatus to register a record.',
          badge: 'open-question',
        },
      ],
      references: [...getReferencesForChapter('ch1')],
    };

    ctx.updateNotebook(nbState);
  };

  const syncInteractables = (): void => {
    for (const it of interactables) {
      switch (it.id) {
        case 'obj-ch1-draft':
          it.enabled = true;
          it.completed = stepReached >= 1 || resultObserved;
          it.disabledHint = undefined;
          break;
        case 'obj-ch1-atom-vial':
          it.enabled = stepReached >= 1 || resultObserved;
          it.completed = stepReached >= 2 || resultObserved;
          it.disabledHint = 'Inspect the 1935 paper draft first (Step 1).';
          break;
        case 'obj-ch1-detector':
          it.enabled = stepReached >= 2 || resultObserved;
          it.completed = stepReached >= 3 || resultObserved;
          it.disabledHint = 'Inspect the simulated radioactive atom first (Step 2).';
          break;
        case 'obj-ch1-duration-dial':
          it.enabled = !resultObserved && !timerRunning && stepReached >= 3;
          it.completed = stepReached >= 4 || resultObserved;
          it.disabledHint = resultObserved
            ? 'Click Repeat Experiment to configure a new trial.'
            : timerRunning
              ? 'Wait or fast-forward while the timer is running.'
              : 'Examine the decay detector first (Step 3).';
          break;
        case 'obj-ch1-cable':
          it.enabled = !resultObserved && stepReached === 4;
          it.completed = cableConnected;
          it.disabledHint = cableConnected
            ? 'Cable already coupled to the symbolic indicator.'
            : 'Set the experiment duration and half-life first (Step 4).';
          break;
        case 'obj-ch1-cat-token':
          it.enabled = !resultObserved && stepReached === 5;
          it.completed = catPlaced;
          it.disabledHint = catPlaced
            ? 'Symbolic cat token is already inside the chamber.'
            : 'Connect the detector cable first (Step 5).';
          break;
        case 'obj-ch1-box-lid':
          if (resultObserved) {
            it.enabled = true;
            it.label = boxOpen ? 'Close Chamber Lid' : 'Reopen Same Sealed Box';
            it.actionHint = boxOpen
              ? 'Close the box to test reopening immutability'
              : 'Reopen this exact box (outcome never changes)';
            it.completed = true;
            it.disabledHint = undefined;
          } else {
            it.enabled = stepReached === 6 || (timerDone && predictionChosen && !boxOpen);
            it.label = boxOpen ? 'Experimental Chamber Lid' : 'Sealed Chamber Lid';
            it.actionHint = boxOpen
              ? 'Close the chamber lid (Step 7)'
              : 'Open the chamber to observe the result (Step 10)';
            it.completed = !boxOpen && stepReached >= 7;
            it.disabledHint = stepReached < 6
              ? 'Introduce the symbolic cat token into the chamber first (Step 6).'
              : !timerDone
                ? 'Start and finish the decay timer before opening the box.'
                : 'Choose a prediction (Alive / Dead / Undecided) before opening the box.';
          }
          break;
        case 'obj-ch1-timer-lever':
          it.enabled = !resultObserved && !timerRunning && !timerDone && stepReached === 7;
          it.completed = timerDone || resultObserved;
          it.disabledHint = resultObserved
            ? 'Timer complete for this recorded box.'
            : timerRunning
              ? 'Timer is currently running.'
              : timerDone
                ? 'Timer completed — choose a prediction and open the box.'
                : 'Close the experimental box lid first (Step 7).';
          break;
        case 'obj-ch1-prediction-slip':
          it.enabled = !resultObserved && (timerRunning || timerDone || stepReached >= 8);
          it.completed = predictionChosen || resultObserved;
          it.disabledHint = resultObserved
            ? 'Prediction locked with the recorded trial.'
            : 'Close the box and start the timer first (Steps 7–8).';
          break;
        case 'obj-ch1-box-latch':
          if (resultObserved) {
            it.enabled = true;
            it.label = boxOpen ? 'Chamber Latch (Close Box)' : 'Chamber Latch (Reopen Same Box)';
            it.actionHint = boxOpen
              ? 'Close the box again to test immutability'
              : 'Reopen this exact recorded box';
            it.completed = true;
            it.disabledHint = undefined;
          } else {
            it.enabled = !boxOpen && timerDone && predictionChosen;
            it.label = 'Brass Chamber Latch';
            it.actionHint = 'Unlatch and open the sealed box (Step 10)';
            it.completed = false;
            it.disabledHint = boxOpen
              ? 'Seal the box first (Step 7).'
              : !timerDone
                ? 'Run and finish the decay timer first (Step 8).'
                : 'Record a prediction (Alive / Dead / Undecided) before opening (Step 9).';
          }
          break;
        case 'obj-ch1-ledger':
          it.enabled = true;
          it.completed = resultObserved;
          break;
        case 'obj-ch1-chalkboard':
          it.enabled = true;
          break;
      }
    }
  };

  const getActivePulseId = (): string | null => {
    if (resultObserved) return null;
    if (stepReached === 0) return 'obj-ch1-draft';
    if (stepReached === 1) return 'obj-ch1-atom-vial';
    if (stepReached === 2) return 'obj-ch1-detector';
    if (stepReached === 3) return 'obj-ch1-duration-dial';
    if (stepReached === 4) return 'obj-ch1-cable';
    if (stepReached === 5) return 'obj-ch1-cat-token';
    if (stepReached === 6) return 'obj-ch1-box-lid';
    if (stepReached === 7) return 'obj-ch1-timer-lever';
    if (timerDone && !predictionChosen) return 'obj-ch1-prediction-slip';
    if (timerDone && predictionChosen && !boxOpen) return 'obj-ch1-box-latch';
    return null;
  };

  const renderQuickControls = (): void => {
    if (!ctx) return;
    if (!controlsRoot) {
      controlsRoot = document.createElement('div');
      controlsRoot.id = 'ch1-controls';
      controlsRoot.className = 'exp-controls';
    }
    controlsRoot.textContent = '';

    const makeBtn = (
      id: string,
      label: string,
      onClick: () => void,
      opts: { primary?: boolean; disabled?: boolean; pressed?: boolean; extraClass?: string } = {},
    ): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.id = id;
      btn.type = 'button';
      btn.className = `exp-btn${opts.primary ? ' exp-btn-primary' : ''}${opts.extraClass ? ` ${opts.extraClass}` : ''}`;
      btn.textContent = label;
      btn.disabled = Boolean(opts.disabled);
      if (opts.pressed !== undefined) {
        btn.setAttribute('aria-pressed', opts.pressed ? 'true' : 'false');
      }
      btn.addEventListener('click', onClick);
      return btn;
    };

    const pill = document.createElement('span');
    pill.className = 'exp-step-pill';
    if (resultObserved && activeRecord) {
      pill.dataset.tone = activeRecord.outcome;
      pill.textContent = `${activeRecord.outcome.toUpperCase()} · OPENED ${activeRecord.openedCount}×`;
    } else {
      const info = getStepPromptInfo();
      pill.textContent = `STEP ${String(info.current).padStart(2, '0')}/11`;
    }
    controlsRoot.appendChild(pill);

    if (resultObserved && activeRecord) {
      const toggleBoxBtn = makeBtn(
        boxOpen ? 'ch1-close-box-btn' : 'ch1-open-box-btn',
        boxOpen ? 'Close Box' : 'Reopen Same Box',
        () => {
          if (boxOpen) closeBoxAfterResult();
          else reopenExistingBox();
        },
      );
      controlsRoot.appendChild(toggleBoxBtn);

      const sep = document.createElement('span');
      sep.className = 'exp-divider';
      sep.setAttribute('aria-hidden', 'true');
      controlsRoot.appendChild(sep);

      controlsRoot.appendChild(
        makeBtn('ch1-end-repeat-btn', 'Repeat Experiment', () => repeatNewTrial(), { primary: true }),
      );
      controlsRoot.appendChild(
        makeBtn('ch1-end-manyworlds-btn', 'Explore Many-Worlds', () => {
          void ctx?.navigateToChapter('ch2');
        }),
      );
      controlsRoot.appendChild(
        makeBtn('ch1-end-copenhagen-btn', 'Explore Copenhagen', () => {
          void ctx?.navigateToChapter('ch3', { revisitCat: true });
        }),
      );
      controlsRoot.appendChild(
        makeBtn('ch1-end-review-btn', 'Review Explanation', () => openReviewExplanation()),
      );
    } else if (stepReached === 0) {
      controlsRoot.appendChild(
        makeBtn('ch1-step-action-btn', 'Inspect Paper Draft', () => handleStep1Draft(), { primary: true }),
      );
    } else if (stepReached === 1) {
      controlsRoot.appendChild(
        makeBtn('ch1-step-action-btn', 'Inspect Simulated Atom', () => handleStep2Atom(), { primary: true }),
      );
    } else if (stepReached === 2) {
      controlsRoot.appendChild(
        makeBtn('ch1-step-action-btn', 'Examine Decay Detector', () => handleStep3Detector(), { primary: true }),
      );
    } else if (stepReached === 3) {
      const hlLabel = document.createElement('label');
      hlLabel.className = 'exp-label';
      hlLabel.setAttribute('for', 'ch1-halflife-select');
      hlLabel.textContent = 'T½';
      const hlSelect = document.createElement('select');
      hlSelect.id = 'ch1-halflife-select';
      hlSelect.className = 'exp-select';
      for (const optVal of HALF_LIFE_OPTIONS) {
        const opt = document.createElement('option');
        opt.value = String(optVal);
        opt.textContent = `${optVal}s`;
        opt.selected = optVal === halfLifeSec;
        hlSelect.appendChild(opt);
      }
      hlSelect.addEventListener('change', () => {
        halfLifeSec = clampHalfLife(Number(hlSelect.value));
        ctx?.resultsDb.updateCh1PendingConfig({ halfLifeSec });
        ctx?.saveStore.save();
        updateDurationReadoutDom();
        pushNotebook();
      });
      hlLabel.appendChild(hlSelect);
      controlsRoot.appendChild(hlLabel);

      const durWrap = document.createElement('label');
      durWrap.className = 'exp-label';
      durWrap.setAttribute('for', 'ch1-duration-slider');
      durWrap.textContent = 't';
      const slider = document.createElement('input');
      slider.id = 'ch1-duration-slider';
      slider.type = 'range';
      slider.className = 'exp-slider';
      slider.min = String(MIN_DURATION_S);
      slider.max = String(MAX_DURATION_S);
      slider.step = '5';
      slider.value = String(durationSec);
      const valSpan = document.createElement('span');
      valSpan.id = 'ch1-duration-value';
      valSpan.className = 'exp-readout';
      valSpan.textContent = `${durationSec}s (${fmtPct(decayProbability(durationSec, halfLifeSec))})`;
      slider.addEventListener('input', () => {
        durationSec = clampDuration(Number(slider.value));
        updateDurationKnobAngle();
        ctx?.resultsDb.updateCh1PendingConfig({ durationSec });
        ctx?.saveStore.save();
        updateDurationReadoutDom();
        pushNotebook();
      });
      durWrap.append(slider, valSpan);
      controlsRoot.appendChild(durWrap);

      controlsRoot.appendChild(
        makeBtn('ch1-step-action-btn', 'Confirm Duration', () => handleStep4Confirm(), { primary: true }),
      );
    } else if (stepReached === 4) {
      controlsRoot.appendChild(
        makeBtn('ch1-step-action-btn', 'Connect Cable', () => handleStep5Cable(), { primary: true }),
      );
    } else if (stepReached === 5) {
      controlsRoot.appendChild(
        makeBtn('ch1-step-action-btn', 'Place Symbolic Cat', () => handleStep6Cat(), { primary: true }),
      );
    } else if (stepReached === 6) {
      controlsRoot.appendChild(
        makeBtn('ch1-step-action-btn', 'Close Box Lid', () => handleStep7Close(), { primary: true }),
      );
    } else if (stepReached === 7 && !timerRunning && !timerDone) {
      controlsRoot.appendChild(
        makeBtn('ch1-step-action-btn', 'Start Timer', () => handleStep8StartTimer(), { primary: true }),
      );
    } else {
      // Timer running OR timer done (pre-open)
      if (timerRunning) {
        const tRead = document.createElement('span');
        tRead.id = 'ch1-timer-readout';
        tRead.className = 'exp-readout';
        tRead.textContent = `${Math.floor(elapsedRunSec)}s / ${durationSec}s`;
        controlsRoot.appendChild(tRead);
        controlsRoot.appendChild(
          makeBtn('ch1-fast-forward-btn', 'Fast-Forward', () => fastForwardTimer()),
        );
      } else {
        const tRead = document.createElement('span');
        tRead.id = 'ch1-timer-readout';
        tRead.className = 'exp-readout';
        tRead.textContent = `Timer Done · ${fmtPct(decayProbability(durationSec, halfLifeSec))}`;
        controlsRoot.appendChild(tRead);
      }

      const predLbl = document.createElement('span');
      predLbl.className = 'exp-label';
      predLbl.textContent = 'Predict:';
      controlsRoot.appendChild(predLbl);

      controlsRoot.appendChild(
        makeBtn('ch1-predict-alive-btn', 'Alive', () => handleStep9Predict('alive'), {
          pressed: predictionChosen && prediction === 'alive',
          extraClass: 'exp-btn-alive',
        }),
      );
      controlsRoot.appendChild(
        makeBtn('ch1-predict-dead-btn', 'Dead', () => handleStep9Predict('dead'), {
          pressed: predictionChosen && prediction === 'dead',
          extraClass: 'exp-btn-dead',
        }),
      );
      controlsRoot.appendChild(
        makeBtn('ch1-predict-undecided-btn', 'Undecided', () => handleStep9Predict('undecided'), {
          pressed: predictionChosen && prediction === 'undecided',
        }),
      );

      if (timerDone) {
        controlsRoot.appendChild(
          makeBtn('ch1-open-box-btn', 'Open Sealed Box', () => handleStep10OpenBox(), {
            primary: true,
            disabled: !predictionChosen,
          }),
        );
      }
    }

    ctx.setQuickControls(controlsRoot);
  };

  const updateDurationReadoutDom = (): void => {
    const valSpan = document.getElementById('ch1-duration-value');
    if (valSpan) {
      valSpan.textContent = `${durationSec}s (${fmtPct(decayProbability(durationSec, halfLifeSec))})`;
    }
  };

  const armHesitationIfReady = (): void => {
    clearHesitationTimer();
    if (!ctx || resultObserved || !timerDone || !predictionChosen || boxOpen || hesitationTriggered) {
      return;
    }
    cancelHesitationTimer = ctx.scheduleTimer(() => {
      cancelHesitationTimer = null;
      if (!resultObserved && timerDone && predictionChosen && !boxOpen && !hesitationTriggered) {
        hesitationTriggered = true;
        ctx?.narration.trigger('ch1.hesitate_open');
      }
    }, 4500);
  };

  const advanceStepPersist = (step: number): void => {
    if (step > stepReached) {
      stepReached = step;
      ctx?.resultsDb.updateCh1PendingConfig({ stepReached });
      ctx?.saveStore.save();
    }
  };

  // ── Step Handlers ────────────────────────────────────────────────────────
  const handleStep1Draft = (): void => {
    if (!ctx) return;
    ctx.audio.playPageTurn();
    if (stepReached < 1) {
      advanceStepPersist(1);
      ctx.narration.trigger('ch1.step01_desk');
      syncInteractables();
      renderQuickControls();
      pushNotebook();
    } else {
      ctx.showToast('Thought experiment draft — paper analysis only, never run on a real cat.', 'warm');
    }
  };

  const handleStep2Atom = (): void => {
    if (!ctx) return;
    if (stepReached < 1 && !resultObserved) {
      ctx.showToast('Inspect the 1935 paper draft first (Step 1).', 'warm');
      return;
    }
    ctx.audio.playGlassClink();
    if (stepReached < 2) {
      advanceStepPersist(2);
      ctx.narration.trigger('ch1.step02_atom');
      syncInteractables();
      renderQuickControls();
      pushNotebook();
    } else {
      ctx.showToast('Simulated unstable nucleus: decays probabilistically by half-life T½.', 'info');
    }
  };

  const handleStep3Detector = (): void => {
    if (!ctx) return;
    if (stepReached < 2 && !resultObserved) {
      ctx.showToast('Inspect the simulated radioactive atom first (Step 2).', 'warm');
      return;
    }
    ctx.audio.playGeigerClick(0.85, -0.2);
    detectorNeedleTarget = 0.25;
    ctx.scheduleTimer(() => {
      detectorNeedleTarget = resultObserved && activeRecord?.decayed ? 0.62 : -0.78;
    }, 450);
    if (stepReached < 3) {
      advanceStepPersist(3);
      ctx.narration.trigger('ch1.step03_detector');
      syncInteractables();
      renderQuickControls();
      pushNotebook();
    } else {
      ctx.showToast('Geiger-Müller tube registers macroscopic particle ionization.', 'info');
    }
  };

  const handleDialTurn = (): void => {
    if (!ctx || resultObserved || timerRunning) return;
    if (stepReached < 3) {
      ctx.showToast('Examine the decay detector first (Step 3).', 'warm');
      return;
    }
    ctx.audio.playSwitchClack(false);
    const idx = DURATION_PRESETS.findIndex((p) => p === durationSec);
    const next = DURATION_PRESETS[(idx + 1) % DURATION_PRESETS.length];
    durationSec = next;
    updateDurationKnobAngle();
    ctx.resultsDb.updateCh1PendingConfig({ durationSec });
    ctx.saveStore.save();
    if (stepReached < 4) {
      advanceStepPersist(4);
      ctx.narration.trigger('ch1.step04_duration');
    }
    syncInteractables();
    renderQuickControls();
    pushNotebook();
  };

  const handleStep4Confirm = (): void => {
    if (!ctx || resultObserved) return;
    ctx.audio.playSwitchClack(false);
    ctx.resultsDb.updateCh1PendingConfig({ durationSec, halfLifeSec });
    advanceStepPersist(4);
    ctx.narration.trigger('ch1.step04_duration');
    syncInteractables();
    renderQuickControls();
    pushNotebook();
  };

  const handleStep5Cable = (): void => {
    if (!ctx || resultObserved) return;
    if (stepReached < 4) {
      ctx.showToast('Set the experiment duration and half-life first (Step 4).', 'warm');
      return;
    }
    if (cableConnected) return;
    cableConnected = true;
    if (cableUnpluggedGroup) cableUnpluggedGroup.visible = false;
    if (cablePluggedGroup) cablePluggedGroup.visible = true;
    updateOutcomeIndicator();
    ctx.audio.playCableLatch();
    advanceStepPersist(5);
    ctx.narration.trigger('ch1.step05_cable');
    syncInteractables();
    renderQuickControls();
    pushNotebook();
  };

  const handleStep6Cat = (): void => {
    if (!ctx || resultObserved) return;
    if (stepReached < 5) {
      ctx.showToast('Connect the detector cable first (Step 5).', 'warm');
      return;
    }
    if (catPlaced) return;
    catPlaced = true;
    catLerpTarget = 1;
    updateCatPlateAppearance();
    ctx.audio.playSwitchClack(false);
    advanceStepPersist(6);
    ctx.narration.trigger('ch1.step06_cat');
    syncInteractables();
    renderQuickControls();
    pushNotebook();
  };

  const handleStep7Close = (): void => {
    if (!ctx) return;
    if (resultObserved) {
      closeBoxAfterResult();
      return;
    }
    if (stepReached < 6) {
      ctx.showToast('Introduce the symbolic cat token into the chamber first (Step 6).', 'warm');
      return;
    }
    boxOpen = false;
    lidTarget = 0;
    latchTarget = 0.0;
    ctx.audio.playLidCreak(false);
    advanceStepPersist(7);
    ctx.narration.trigger('ch1.step07_close_box');
    syncInteractables();
    renderQuickControls();
    pushNotebook();
  };

  const finishTimerInterval = (): void => {
    if (!ctx || timerDone) return;
    timerRunning = false;
    timerDone = true;
    elapsedRunSec = durationSec;
    leverTarget = -0.35;
    ctx.audio.setClockRate(1.0);
    ctx.audio.playSwitchClack(false);
    advanceStepPersist(8);
    if (predictionChosen) {
      armHesitationIfReady();
    }
    syncInteractables();
    renderQuickControls();
    pushNotebook();
  };

  const handleStep8StartTimer = (): void => {
    if (!ctx || resultObserved || timerRunning || timerDone) return;
    if (stepReached < 7) {
      ctx.showToast('Close the experimental box lid first (Step 7).', 'warm');
      return;
    }
    timerRunning = true;
    elapsedRunSec = 0;
    lastControlsTimerInt = -1;
    leverTarget = 0.56;
    ctx.audio.playSwitchClack(true);
    ctx.audio.setClockRate(1.8);
    ctx.narration.trigger('ch1.step08_start_timer');
    if (durationSec <= 0) {
      finishTimerInterval();
      return;
    }
    advanceStepPersist(8);
    syncInteractables();
    renderQuickControls();
    pushNotebook();
  };

  const fastForwardTimer = (): void => {
    if (!timerRunning) return;
    finishTimerInterval();
  };

  const handleStep9Predict = (choice: PredictionChoice): void => {
    if (!ctx || resultObserved) return;
    prediction = choice;
    predictionChosen = true;
    updatePredictionSlipTint();
    ctx.resultsDb.updateCh1PendingConfig({ prediction: choice });
    ctx.saveStore.save();
    ctx.audio.playPageTurn();
    advanceStepPersist(9);
    const evId =
      choice === 'alive'
        ? 'ch1.step09_predict_alive'
        : choice === 'dead'
          ? 'ch1.step09_predict_dead'
          : 'ch1.step09_predict_undecided';
    ctx.narration.trigger(evId);
    armHesitationIfReady();
    syncInteractables();
    renderQuickControls();
    pushNotebook();
  };

  const handleStep10OpenBox = (): void => {
    if (!ctx) return;
    if (resultObserved) {
      reopenExistingBox();
      return;
    }
    if (boxOpen) {
      ctx.showToast('Seal the box lid first (Step 7).', 'warm');
      return;
    }
    if (!timerDone) {
      ctx.showToast('Start and finish the decay timer first (Step 8).', 'warm');
      return;
    }
    if (!predictionChosen) {
      ctx.showToast('Record a prediction (Alive / Dead / Undecided) before opening.', 'warm');
      return;
    }

    clearHesitationTimer();
    boxOpen = true;
    lidTarget = -1.82;
    latchTarget = -0.68;
    ctx.audio.playLidCreak(true);

    // Deterministically commit outcome ONCE using mulberry32 + half-life formula.
    const committed = commitSealedBox({
      seed: currentSeed,
      durationSec,
      halfLifeSec,
      prediction,
      boxId: currentBoxId,
    });
    const recorded = ctx.resultsDb.recordCh1BoxOpen({
      boxId: committed.boxId,
      seed: committed.seed,
      halfLifeSec: committed.halfLifeSec,
      durationSec: committed.durationSec,
      decayProbability: committed.decayProbability,
      prediction: committed.prediction,
      decayed: committed.decayed,
      outcome: committed.outcome,
      sealedAtIso: committed.sealedAtIso,
      openedAtIso: committed.openedAtIso,
    });
    activeRecord = recorded.record;
    resultObserved = true;
    stepReached = 11;
    ctx.resultsDb.markChapterCompleted('ch1');
    ctx.saveStore.save();

    if (activeRecord.decayed) {
      detectorNeedleTarget = 0.62;
      ctx.audio.playGeigerClick(1.2, -0.2);
    } else {
      detectorNeedleTarget = -0.78;
    }

    updateCatPlateAppearance();
    updateOutcomeIndicator();
    syncInteractables();
    renderQuickControls();
    pushNotebook();

    if (recorded.wasAlreadyOpen) {
      ctx.narration.trigger('ch1.reopen_same_box');
    } else {
      const matched = activeRecord.prediction === 'undecided'
        ? 'undecided'
        : activeRecord.prediction === activeRecord.outcome
          ? 'hit'
          : 'miss';
      ctx.narration.trigger(`ch1.outcome_${activeRecord.outcome}_${matched}`);
      ctx.narration.trigger('ch1.end_choices');
    }
  };

  const closeBoxAfterResult = (): void => {
    if (!ctx || !resultObserved) return;
    boxOpen = false;
    lidTarget = 0;
    latchTarget = 0.0;
    ctx.audio.playLidCreak(false);
    syncInteractables();
    renderQuickControls();
    pushNotebook();
  };

  const reopenExistingBox = (): void => {
    if (!ctx || !activeRecord) return;
    // IMMUTABILITY INVARIANT: Never re-roll! Reopen increments openedCount monotonically.
    const reopened = ctx.resultsDb.reopenCh1Box();
    if (reopened) {
      activeRecord = reopened;
    }
    ctx.saveStore.save();
    boxOpen = true;
    lidTarget = -1.82;
    latchTarget = -0.68;
    ctx.audio.playLidCreak(true);
    updateCatPlateAppearance();
    updateOutcomeIndicator();
    syncInteractables();
    renderQuickControls();
    pushNotebook();
    ctx.narration.trigger('ch1.reopen_same_box');
  };

  const repeatNewTrial = (): void => {
    if (!ctx) return;
    clearHesitationTimer();
    const state = ctx.resultsDb.getState();
    const nextSeed = computeNextInitialSeed(state.ch1.trials.length, activeRecord?.seed ?? currentSeed);
    currentSeed = nextSeed;
    currentBoxId = makeBoxId(nextSeed);
    activeRecord = null;
    resultObserved = false;
    isViewingRestoredBox = false;
    hesitationTriggered = false;

    stepReached = 2; // Keep draft inspected, begin fresh trial cleanly at detector/duration
    prediction = 'undecided';
    predictionChosen = false;
    cableConnected = false;
    catPlaced = false;
    boxOpen = true;
    timerRunning = false;
    timerDone = false;
    elapsedRunSec = 0;
    lidTarget = -1.82;
    latchTarget = -0.65;
    leverTarget = -0.48;
    catLerpTarget = 0;
    catRevealRise = 0;
    detectorNeedleTarget = -0.78;

    if (cableUnpluggedGroup) cableUnpluggedGroup.visible = true;
    if (cablePluggedGroup) cablePluggedGroup.visible = false;
    updateCatPlateAppearance();
    updateOutcomeIndicator();
    updatePredictionSlipTint();
    updateDurationKnobAngle();

    ctx.resultsDb.updateCh1PendingConfig({
      halfLifeSec,
      durationSec,
      prediction: 'undecided',
      stepReached,
    });
    ctx.saveStore.save();
    ctx.audio.setClockRate(1.0);
    ctx.audio.playPageTurn();
    ctx.narration.resetDedup('trial', 'ch1');
    ctx.narration.trigger('ch1.repeat_new_run');

    syncInteractables();
    renderQuickControls();
    pushNotebook();
    ctx.showToast(`New trial prepared (${currentBoxId}). Previous runs remain logged.`, 'warm');
  };

  const openReviewExplanation = (): void => {
    if (!ctx) return;
    ctx.audio.playPageTurn();
    const nbPanel = document.getElementById('notebook-panel');
    if (nbPanel && nbPanel.dataset.collapsed === 'true') {
      document.getElementById('hud-notebook-toggle')?.click();
    }
    const goDeeperToggle = document.getElementById('notebook-go-deeper-toggle');
    if (goDeeperToggle && goDeeperToggle.getAttribute('aria-expanded') !== 'true') {
      goDeeperToggle.click();
    }
    const refsToggle = document.getElementById('notebook-references-toggle');
    if (refsToggle && refsToggle.getAttribute('aria-expanded') !== 'true') {
      refsToggle.click();
    }
    ctx.scheduleTimer(() => {
      goDeeperToggle?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  };

  const cyclePredictionFrom3d = (): void => {
    if (!ctx || resultObserved) return;
    if (!timerRunning && !timerDone && stepReached < 8) {
      ctx.showToast('Close the box and start the timer first (Steps 7–8).', 'warm');
      return;
    }
    const order: PredictionChoice[] = ['alive', 'dead', 'undecided'];
    const next = predictionChosen
      ? order[(order.indexOf(prediction) + 1) % order.length]
      : 'alive';
    handleStep9Predict(next);
  };

  // ── 3D Apparatus Builders ────────────────────────────────────────────────
  const buildAtomChamber = (brass: PbrTextureSet, shadowTex: THREE.Texture): THREE.Group => {
    const g = new THREE.Group();
    g.name = 'ch1-atom-chamber';

    const brassMat = new THREE.MeshStandardMaterial({
      map: brass.map,
      roughnessMap: brass.roughnessMap,
      roughness: 0.28,
      metalness: 0.88,
    });
    const darkFeltMat = new THREE.MeshStandardMaterial({ color: '#1b2620', roughness: 0.92 });

    const base1 = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.132, 0.028, 24), brassMat);
    base1.position.y = 0.014;
    base1.castShadow = true;
    g.add(base1);

    const base2 = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.022, 24), brassMat);
    base2.position.y = 0.039;
    g.add(base2);

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.008, 24), darkFeltMat);
    pad.position.y = 0.052;
    g.add(pad);

    // Subtle brass stem inside jar supporting symbolic simulated atom.
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.011, 0.085, 10), brassMat);
    stem.position.y = 0.094;
    g.add(stem);

    // Animated symbolic nucleus & orbital shells (warm amber/verdigris optical glow, NOT neon!).
    atomNucleusGroup = new THREE.Group();
    atomNucleusGroup.position.y = 0.165;
    atomCoreMat = new THREE.MeshStandardMaterial({
      color: '#cfa052',
      emissive: '#c88c38',
      emissiveIntensity: 0.72,
      roughness: 0.25,
      metalness: 0.3,
    });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 12), atomCoreMat);
    atomNucleusGroup.add(core);

    atomShells = [];
    for (let i = 0; i < 3; i += 1) {
      const ringMat = new THREE.MeshStandardMaterial({
        color: i === 1 ? '#5c8a72' : '#d2a964',
        emissive: i === 1 ? '#456b58' : '#a87c36',
        emissiveIntensity: 0.42,
        roughness: 0.3,
        metalness: 0.55,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.044 + i * 0.008, 0.0028, 8, 28), ringMat);
      ring.rotation.set(i * 0.85, i * 1.12, 0.35);
      atomNucleusGroup.add(ring);
      atomShells.push(ring);
    }
    g.add(atomNucleusGroup);

    // Blown optical glass bell jar over pedestal.
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#c9d7ce',
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0.06,
      reflectivity: 0.85,
      depthWrite: false,
    });
    const jarCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.19, 24, 1, true), glassMat);
    jarCyl.position.y = 0.15;
    g.add(jarCyl);
    const jarDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.086, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      glassMat,
    );
    jarDome.position.y = 0.245;
    g.add(jarDome);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.015, 12, 10), brassMat);
    finial.position.y = 0.34;
    g.add(finial);

    // Front brass nameplate: "SIMULATED ATOM".
    const plaqueTex = createBrassPlaqueTexture('SIMULATED ATOM', 'Probabilistic Decay Source');
    standaloneTextures.push(plaqueTex);
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.048, 0.012),
      new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.48 }),
    );
    plaque.position.set(0, 0.032, 0.125);
    plaque.rotation.x = -0.35;
    g.add(plaque);

    g.add(createSoftContactShadow(0.32, 0.32, 0.44, shadowTex));
    return g;
  };

  const buildGeigerDetector = (
    walnut: PbrTextureSet,
    brass: PbrTextureSet,
    scaleTex: THREE.Texture,
    shadowTex: THREE.Texture,
  ): THREE.Group => {
    const g = new THREE.Group();
    g.name = 'ch1-geiger-detector';

    const woodMat = new THREE.MeshStandardMaterial({
      map: walnut.map,
      roughnessMap: walnut.roughnessMap,
      roughness: 0.5,
    });
    const bakeliteMat = new THREE.MeshStandardMaterial({
      color: '#25201c',
      roughness: 0.34,
      metalness: 0.12,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      map: brass.map,
      roughnessMap: brass.roughnessMap,
      roughness: 0.28,
      metalness: 0.88,
    });

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.034, 0.22), woodMat);
    plinth.position.y = 0.017;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.16), bakeliteMat);
    chassis.position.set(0, 0.104, -0.01);
    chassis.castShadow = true;
    g.add(chassis);

    // Angled meter dial face.
    const dialPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.19, 0.11),
      new THREE.MeshStandardMaterial({ map: scaleTex, roughness: 0.42 }),
    );
    dialPlate.position.set(0, 0.108, 0.072);
    g.add(dialPlate);

    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.206, 0.122, 0.008), brassMat);
    bezel.position.set(0, 0.108, 0.066);
    g.add(bezel);

    // Animated meter needle.
    detectorNeedlePivot = new THREE.Group();
    detectorNeedlePivot.position.set(0, 0.068, 0.078);
    const needle = new THREE.Mesh(
      new THREE.BoxGeometry(0.0035, 0.075, 0.003),
      new THREE.MeshStandardMaterial({ color: '#8a3228', roughness: 0.4 }),
    );
    needle.position.y = 0.037;
    detectorNeedlePivot.add(needle);
    g.add(detectorNeedlePivot);

    // Vintage horizontal glass Geiger-Müller tube resting in twin brass cradles on top.
    for (const sx of [-0.075, 0.075]) {
      const saddle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.048, 12), brassMat);
      saddle.position.set(sx, 0.198, -0.01);
      g.add(saddle);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.036, 16), brassMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(sx * 1.15, 0.214, -0.01);
      g.add(cap);
    }
    const tubeGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.021, 0.15, 16),
      new THREE.MeshPhysicalMaterial({
        color: '#bccdc4',
        transparent: true,
        opacity: 0.42,
        roughness: 0.12,
        metalness: 0.08,
      }),
    );
    tubeGlass.rotation.z = Math.PI / 2;
    tubeGlass.position.set(0, 0.214, -0.01);
    g.add(tubeGlass);

    // Inner wire anode.
    const anode = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.145, 6), brassMat);
    anode.rotation.z = Math.PI / 2;
    anode.position.set(0, 0.214, -0.01);
    g.add(anode);

    // Warm pilot lamp on top-right corner of plinth.
    detectorLampMat = new THREE.MeshStandardMaterial({
      color: '#c9a04e',
      emissive: '#b58435',
      emissiveIntensity: 0.25,
      roughness: 0.28,
    });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), detectorLampMat);
    lamp.position.set(0.115, 0.048, 0.075);
    g.add(lamp);

    // Right-side brass binding post where cable connects.
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.032, 12), brassMat);
    post.rotation.z = Math.PI / 2;
    post.position.set(0.148, 0.088, 0.02);
    g.add(post);

    g.add(createSoftContactShadow(0.38, 0.30, 0.46, shadowTex));
    return g;
  };

  const buildDurationDial = (
    walnut: PbrTextureSet,
    brass: PbrTextureSet,
    faceTex: THREE.Texture,
  ): THREE.Group => {
    const g = new THREE.Group();
    g.name = 'ch1-duration-dial';
    const woodMat = new THREE.MeshStandardMaterial({ map: walnut.map, roughness: 0.5 });
    const brassMat = new THREE.MeshStandardMaterial({
      map: brass.map,
      roughness: 0.28,
      metalness: 0.88,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.20), woodMat);
    base.position.y = 0.0275;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    const tilted = new THREE.Group();
    tilted.position.set(0, 0.094, 0.0);
    tilted.rotation.x = 0.36;

    const plateBacking = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.018, 0.215), woodMat);
    plateBacking.position.y = -0.01;
    plateBacking.castShadow = true;
    tilted.add(plateBacking);

    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(0.20, 0.20),
      new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.44 }),
    );
    face.rotation.x = -Math.PI / 2;
    tilted.add(face);

    durationKnobPivot = new THREE.Group();
    durationKnobPivot.position.y = 0.014;
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.028, 20), brassMat);
    knob.castShadow = true;
    durationKnobPivot.add(knob);

    const pointer = new THREE.Mesh(
      new THREE.BoxGeometry(0.007, 0.012, 0.032),
      new THREE.MeshStandardMaterial({ color: '#ffd29a', roughness: 0.35 }),
    );
    pointer.position.set(0, 0.012, -0.02);
    durationKnobPivot.add(pointer);

    tilted.add(durationKnobPivot);
    g.add(tilted);
    return g;
  };

  const buildConnectableCable = (brass: PbrTextureSet): THREE.Group => {
    const g = new THREE.Group();
    g.name = 'ch1-cable';

    const braidMat = new THREE.MeshStandardMaterial({ color: '#5c2c26', roughness: 0.82, metalness: 0.05 });
    const brassMat = new THREE.MeshStandardMaterial({
      map: brass.map,
      roughness: 0.28,
      metalness: 0.88,
    });

    // Unplugged drooping cable coiled beside detector post.
    cableUnpluggedGroup = new THREE.Group();
    const unCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.21, 0.868, -0.88),
      new THREE.Vector3(-0.14, 0.81, -0.78),
      new THREE.Vector3(-0.04, 0.79, -0.76),
      new THREE.Vector3(0.06, 0.79, -0.80),
      new THREE.Vector3(0.08, 0.795, -0.85),
    ]);
    const unTube = new THREE.Mesh(new THREE.TubeGeometry(unCurve, 20, 0.009, 8, false), braidMat);
    unTube.castShadow = true;
    cableUnpluggedGroup.add(unTube);
    const loosePlug = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.034, 10), brassMat);
    loosePlug.rotation.z = Math.PI / 2;
    loosePlug.position.set(0.095, 0.796, -0.85);
    cableUnpluggedGroup.add(loosePlug);
    g.add(cableUnpluggedGroup);

    // Plugged taut catenary arc joining detector binding post to chamber outcome binding post.
    cablePluggedGroup = new THREE.Group();
    const pCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.21, 0.868, -0.88),
      new THREE.Vector3(-0.09, 0.825, -0.89),
      new THREE.Vector3(0.04, 0.818, -0.87),
      new THREE.Vector3(0.165, 0.868, -0.84),
    ]);
    const pTube = new THREE.Mesh(new THREE.TubeGeometry(pCurve, 24, 0.009, 8, false), braidMat);
    pTube.castShadow = true;
    cablePluggedGroup.add(pTube);
    for (const px of [-0.20, 0.155]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.028, 10), brassMat);
      collar.rotation.z = Math.PI / 2;
      collar.position.set(px, 0.868, px < 0 ? -0.88 : -0.84);
      cablePluggedGroup.add(collar);
    }
    cablePluggedGroup.visible = false;
    g.add(cablePluggedGroup);

    return g;
  };

  const buildSymbolicCatToken = (walnut: PbrTextureSet, brass: PbrTextureSet): THREE.Group => {
    const g = new THREE.Group();
    g.name = 'ch1-cat-token';

    const woodMat = new THREE.MeshStandardMaterial({ map: walnut.map, roughness: 0.48 });
    const brassMat = new THREE.MeshStandardMaterial({
      map: brass.map,
      roughness: 0.3,
      metalness: 0.86,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.02, 0.08), woodMat);
    base.position.y = 0.01;
    base.castShadow = true;
    g.add(base);

    catRiserStem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 1.0, 12), brassMat);
    catRiserStem.position.y = -0.5;
    catRiserStem.scale.y = 0.001;
    catRiserStem.visible = false;
    g.add(catRiserStem);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.165, 0.018), brassMat);
    frame.position.set(0, 0.098, 0);
    frame.castShadow = true;
    g.add(frame);

    catPlateMat = new THREE.MeshStandardMaterial({
      map: catTexSealed,
      roughness: 0.68,
      metalness: 0.04,
    });
    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(0.148, 0.148), catPlateMat);
    frontFace.position.set(0, 0.098, 0.0105);
    g.add(frontFace);

    const backFace = new THREE.Mesh(new THREE.PlaneGeometry(0.148, 0.148), catPlateMat);
    backFace.rotation.y = Math.PI;
    backFace.position.set(0, 0.098, -0.0105);
    g.add(backFace);

    return g;
  };

  const buildExperimentalBox = (
    walnut: PbrTextureSet,
    brass: PbrTextureSet,
    shadowTex: THREE.Texture,
  ): {
    group: THREE.Group;
    lidMeshGroup: THREE.Group;
    latchMeshGroup: THREE.Group;
  } => {
    const g = new THREE.Group();
    g.name = 'ch1-experimental-box';
    const W = 0.48;
    const H = 0.28;
    const D = 0.34;
    const T = 0.024;

    const woodMat = new THREE.MeshStandardMaterial({
      map: walnut.map,
      bumpMap: walnut.bumpMap,
      bumpScale: 0.01,
      roughnessMap: walnut.roughnessMap,
      roughness: 0.48,
      metalness: 0.06,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      map: brass.map,
      roughnessMap: brass.roughnessMap,
      roughness: 0.28,
      metalness: 0.88,
    });
    const feltMat = new THREE.MeshStandardMaterial({ color: '#1b2e25', roughness: 0.94 });

    // Hollow 5-wall chamber body.
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(W, T, D), woodMat);
    bottom.position.y = T / 2;
    bottom.castShadow = true;
    bottom.receiveShadow = true;
    g.add(bottom);

    const felt = new THREE.Mesh(new THREE.BoxGeometry(W - T * 2.1, 0.008, D - T * 2.1), feltMat);
    felt.position.y = T + 0.004;
    felt.receiveShadow = true;
    g.add(felt);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(W, H - T, T), woodMat);
    backWall.position.set(0, T + (H - T) / 2, -D / 2 + T / 2);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    g.add(backWall);

    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(W, H - T, T), woodMat);
    frontWall.position.set(0, T + (H - T) / 2, D / 2 - T / 2);
    frontWall.castShadow = true;
    frontWall.receiveShadow = true;
    g.add(frontWall);

    for (const sx of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(T, H - T, D - T * 2), woodMat);
      sideWall.position.set(sx * (W / 2 - T / 2), T + (H - T) / 2, 0);
      sideWall.castShadow = true;
      sideWall.receiveShadow = true;
      g.add(sideWall);

      // Brass vertical corner brackets.
      for (const sz of [-1, 1]) {
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.032, H, 0.032), brassMat);
        bracket.position.set(sx * (W / 2 - 0.01), H / 2, sz * (D / 2 - 0.01));
        g.add(bracket);
      }
    }

    // Subtle engraved brass plaque on box front face.
    const boxPlaqueTex = createBrassPlaqueTexture('THOUGHT EXPERIMENT', '1935 · Paper Analysis Only');
    standaloneTextures.push(boxPlaqueTex);
    const boxPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.075),
      new THREE.MeshStandardMaterial({ map: boxPlaqueTex, roughness: 0.45 }),
    );
    boxPlaque.position.set(0, 0.115, D / 2 + 0.002);
    g.add(boxPlaque);

    // Side binding post + Outcome Indicator Lamp & Mechanical Flag (left side of box).
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.034, 12), brassMat);
    post.rotation.z = Math.PI / 2;
    post.position.set(-W / 2 - 0.016, 0.088, 0);
    g.add(post);

    const lampPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.04, 14), brassMat);
    lampPedestal.position.set(-W / 2 + 0.03, H + 0.02, -0.05);
    g.add(lampPedestal);
    outcomeLampMat = new THREE.MeshStandardMaterial({
      color: '#554a3c',
      emissive: '#1f1a14',
      emissiveIntensity: 0.04,
      roughness: 0.25,
    });
    const outcomeBulb = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), outcomeLampMat);
    outcomeBulb.position.set(-W / 2 + 0.03, H + 0.058, -0.05);
    g.add(outcomeBulb);

    outcomeFlagPivot = new THREE.Group();
    outcomeFlagPivot.position.set(-W / 2 - 0.01, H - 0.04, -0.08);
    const flagArm = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.09, 0.012), brassMat);
    flagArm.position.y = 0.045;
    outcomeFlagPivot.add(flagArm);
    const flagTip = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.032, 0.045),
      new THREE.MeshStandardMaterial({ color: '#b08a47', roughness: 0.35, metalness: 0.65 }),
    );
    flagTip.position.y = 0.095;
    outcomeFlagPivot.add(flagTip);
    g.add(outcomeFlagPivot);

    // Back-edge brass hinge barrels.
    for (const hx of [-0.14, 0.14]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.06, 10), brassMat);
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(hx, H, -D / 2);
      g.add(hinge);
    }

    // Hinged opaque paneled walnut lid rotating cleanly around back-top edge.
    lidPivot = new THREE.Group();
    lidPivot.position.set(0, H, -D / 2);

    const lidSlab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.012, 0.028, D + 0.012), woodMat);
    lidSlab.position.set(0, 0.014, D / 2);
    lidSlab.castShadow = true;
    lidSlab.receiveShadow = true;
    lidPivot.add(lidSlab);

    const lidCrown = new THREE.Mesh(new THREE.BoxGeometry(W - 0.07, 0.016, D - 0.07), woodMat);
    lidCrown.position.set(0, 0.034, D / 2);
    lidPivot.add(lidCrown);

    const lidBrassTrim = new THREE.Mesh(new THREE.BoxGeometry(W - 0.06, 0.008, D - 0.06), brassMat);
    lidBrassTrim.position.set(0, 0.028, D / 2);
    lidPivot.add(lidBrassTrim);

    const lidHandle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.022), brassMat);
    lidHandle.position.set(0, 0.052, D - 0.055);
    lidPivot.add(lidHandle);

    g.add(lidPivot);

    // Front animated brass clasp latch.
    latchPivot = new THREE.Group();
    latchPivot.position.set(0, H - 0.045, D / 2 + 0.014);
    const latchPlate = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.088, 0.016), brassMat);
    latchPlate.position.y = 0.02;
    latchPivot.add(latchPlate);
    const latchKnob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), brassMat);
    latchKnob.position.set(0, 0.05, 0.016);
    latchPivot.add(latchKnob);
    g.add(latchPivot);

    // Soft interior gallery light (fades off when lid closes, lights alive/dead plate when open).
    boxInnerLight = new THREE.PointLight('#ffdca8', 0.85, 1.35, 2.0);
    boxInnerLight.position.set(0, 0.23, 0.03);
    g.add(boxInnerLight);

    g.add(createSoftContactShadow(W + 0.22, D + 0.22, 0.50, shadowTex));
    return { group: g, lidMeshGroup: lidPivot, latchMeshGroup: latchPivot };
  };

  const buildTimerAndLever = (
    walnut: PbrTextureSet,
    brass: PbrTextureSet,
    swTex: THREE.Texture,
  ): THREE.Group => {
    const g = new THREE.Group();
    g.name = 'ch1-timer-lever';
    const woodMat = new THREE.MeshStandardMaterial({ map: walnut.map, roughness: 0.5 });
    const brassMat = new THREE.MeshStandardMaterial({
      map: brass.map,
      roughness: 0.28,
      metalness: 0.88,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.042, 0.16), woodMat);
    base.position.y = 0.021;
    base.castShadow = true;
    g.add(base);

    // Tilted antique analog stopwatch dial.
    const dialFrame = new THREE.Group();
    dialFrame.position.set(-0.042, 0.112, -0.01);
    dialFrame.rotation.x = -0.26;

    const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.036, 24), brassMat);
    casing.rotation.x = Math.PI / 2;
    dialFrame.add(casing);

    const face = new THREE.Mesh(
      new THREE.CircleGeometry(0.062, 28),
      new THREE.MeshStandardMaterial({ map: swTex, roughness: 0.36 }),
    );
    face.position.z = 0.019;
    dialFrame.add(face);

    stopwatchHandPivot = new THREE.Group();
    stopwatchHandPivot.position.z = 0.023;
    const hand = new THREE.Mesh(
      new THREE.BoxGeometry(0.004, 0.052, 0.003),
      new THREE.MeshStandardMaterial({ color: '#8a3228', roughness: 0.35 }),
    );
    hand.position.y = 0.022;
    stopwatchHandPivot.add(hand);
    dialFrame.add(stopwatchHandPivot);
    g.add(dialFrame);

    // Mechanical start lever on right side of plinth.
    const slot = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.018, 0.095),
      new THREE.MeshStandardMaterial({ color: '#1b1713', roughness: 0.8 }),
    );
    slot.position.set(0.068, 0.046, 0);
    g.add(slot);

    timerLeverPivot = new THREE.Group();
    timerLeverPivot.position.set(0.068, 0.042, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.115, 10), brassMat);
    arm.position.y = 0.058;
    timerLeverPivot.add(arm);
    const grip = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#6c2e26', roughness: 0.38 }),
    );
    grip.position.y = 0.118;
    timerLeverPivot.add(grip);
    g.add(timerLeverPivot);

    return g;
  };

  return {
    id: 'ch1',

    mount(context: ChapterContext): void {
      ctx = context;
      root = new THREE.Group();
      root.name = 'ch1-schrodinger-root';
      textureSets = [];
      standaloneTextures = [];
      interactables = [];
      pulseTargets = [];
      spawnWalkedDist = 0;
      lastCamPos.set(...SPAWN_POS);
      lastNotebookElapsedUpdate = -1;
      lastControlsTimerInt = -1;
      hesitationTriggered = false;
      clearHesitationTimer();

      const saved = ctx.resultsDb.getState().ch1;
      halfLifeSec = clampHalfLife(saved.pendingConfig.halfLifeSec);
      durationSec = clampDuration(saved.pendingConfig.durationSec);

      // Restore truthfulness if player returns to Ch 01 with an already committed sealed box!
      if (saved.activeSealedBox) {
        activeRecord = saved.activeSealedBox;
        currentSeed = saved.activeSealedBox.seed;
        currentBoxId = saved.activeSealedBox.boxId;
        halfLifeSec = saved.activeSealedBox.halfLifeSec;
        durationSec = saved.activeSealedBox.durationSec;
        prediction = saved.activeSealedBox.prediction;
        predictionChosen = true;
        resultObserved = true;
        isViewingRestoredBox = true;
        stepReached = 11;
        cableConnected = true;
        catPlaced = true;
        boxOpen = true;
        timerRunning = false;
        timerDone = true;
        elapsedRunSec = durationSec;
        lidAngle = -1.82;
        lidTarget = -1.82;
        latchAngle = -0.68;
        latchTarget = -0.68;
        leverAngle = -0.35;
        leverTarget = -0.35;
        catLerp = 1;
        catLerpTarget = 1;
        catRevealRise = 0.255;
        detectorNeedleTarget = activeRecord.decayed ? 0.62 : -0.78;
        detectorNeedleCurr = detectorNeedleTarget;
      } else {
        activeRecord = null;
        resultObserved = false;
        isViewingRestoredBox = false;
        currentSeed = computeNextInitialSeed(saved.trials.length);
        currentBoxId = makeBoxId(currentSeed);
        stepReached = 0;
        prediction = saved.pendingConfig.prediction;
        predictionChosen = false;
        cableConnected = false;
        catPlaced = false;
        boxOpen = true;
        timerRunning = false;
        timerDone = false;
        elapsedRunSec = 0;
        lidAngle = -1.82;
        lidTarget = -1.82;
        latchAngle = -0.65;
        latchTarget = -0.65;
        leverAngle = -0.48;
        leverTarget = -0.48;
        catLerp = 0;
        catLerpTarget = 0;
        catRevealRise = 0;
        detectorNeedleTarget = -0.78;
        detectorNeedleCurr = -0.78;
      }

      const q = ctx.getEffectiveQuality();

      // Atmospheric 1930s European physics study (same warm museum palette & exposure as IntroHub).
      ctx.scene.background = new THREE.Color('#1b1713');
      ctx.scene.fog = new THREE.FogExp2('#1f1a15', 0.04);

      const parquet = createParquetTextureSet([4, 4]);
      const walnut = createWalnutTextureSet(512, 512, [2, 2], 1935);
      const plaster = createPlasterWallTextureSet('#685949', [2, 1]);
      const brass = createBrushedBrassTextureSet();
      textureSets.push(parquet, walnut, plaster, brass);

      const rainGlass = createRainGlassTexture();
      const chalkTex = createChalkboardTexture('ch1');
      const clockDialTex = createClockDialTexture();
      const paperTex = createParchmentTexture(256);
      const draftTex = createCh1DraftPaperTexture();
      const geigerTex = createGeigerScaleTexture();
      const swTex = createStopwatchDialTexture();
      const durDialTex = createCh1DurationDialTexture();
      const shadowTex = createContactShadowTexture();
      const dustTex = createDustMoteTexture();

      catTexSealed = createWoodcutCatPlateTexture('sealed');
      catTexAlive = createWoodcutCatPlateTexture('alive');
      catTexDead = createWoodcutCatPlateTexture('dead');

      standaloneTextures.push(
        rainGlass,
        chalkTex,
        clockDialTex,
        paperTex,
        draftTex,
        geigerTex,
        swTex,
        durDialTex,
        shadowTex,
        dustTex,
        catTexSealed,
        catTexAlive,
        catTexDead,
      );

      roomHandle = buildStudyRoom({
        width: 7.4,
        depth: 5.9,
        height: 3.45,
        parquet,
        walnut,
        plaster,
        rainGlass,
        windowZ: -0.82,
        rainDropsEnabled: q !== 'low',
      });
      root.add(roomHandle.group);

      // Lighting rig balanced for rich chiaroscuro without crushed shadows.
      hemiLight = new THREE.HemisphereLight('#b2cee5', '#73563f', 0.86);
      root.add(hemiLight);

      moonLight = new THREE.DirectionalLight('#aecfe8', 1.18);
      moonLight.position.set(4.1, 2.75, -0.75);
      moonLight.target.position.set(0.1, 0.9, -0.9);
      root.add(moonLight, moonLight.target);

      fillLight = new THREE.PointLight('#ffe2b8', 2.95, 14.0, 1.2);
      fillLight.position.set(0.15, 2.55, 1.15);
      root.add(fillLight);

      // Bookshelves (InstancedMesh) & Vienna pendulum clock.
      const shelfLeft = buildBookshelf(1.56, 2.42, 0.36, walnut, 1935);
      shelfLeft.position.set(-2.58, 0, -2.74);
      root.add(shelfLeft);

      const shelfRight = buildBookshelf(1.04, 2.38, 0.36, walnut, 1929);
      shelfRight.position.set(2.94, 0, -2.74);
      root.add(shelfRight);

      const boardMat = new THREE.MeshStandardMaterial({ map: walnut.map, roughness: 0.55 });
      const boardGroup = new THREE.Group();
      boardGroup.position.set(0.06, 2.02, -2.86);
      boardGroup.add(new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.22, 0.05), boardMat));
      const boardFace = new THREE.Mesh(
        new THREE.PlaneGeometry(2.12, 1.06),
        new THREE.MeshStandardMaterial({ map: chalkTex, roughness: 0.88, metalness: 0.02 }),
      );
      boardFace.position.z = 0.028;
      boardGroup.add(boardFace);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.04, 0.11), boardMat);
      rail.position.set(0, -0.61, 0.055);
      boardGroup.add(rail);
      root.add(boardGroup);

      clockHandle = buildPendulumClock(walnut, brass, clockDialTex);
      clockHandle.group.position.set(1.82, 2.00, -2.81);
      root.add(clockHandle.group);

      // Large oiled walnut laboratory workbench & leather chair.
      const desk = buildWalnutDesk(2.36, 1.02, 0.78, walnut, brass, shadowTex);
      desk.position.set(0, 0, -0.78);
      root.add(desk);

      const chair = buildLeatherChair(walnut);
      chair.position.set(-0.96, 0, -1.66);
      chair.rotation.y = 0.34;
      root.add(chair);

      // Banker's lamp (single shadow-casting SpotLight + soft bounce + volumetric cone on High).
      lampHandle = buildBankersLamp(brass);
      lampHandle.group.position.set(0.94, 0.78, -1.10);
      lampHandle.group.rotation.y = -0.58;
      lampHandle.setBrightness(1.0, q === 'high');
      root.add(lampHandle.group);

      // ── Hero Apparatus on Bench (y = 0.78) ───────────────────────────────
      // 1. 1935 Thought-Experiment Draft Sheet
      const draftGroup = new THREE.Group();
      draftGroup.position.set(-0.90, 0.78, -0.44);
      draftGroup.rotation.y = 0.14;
      const draftStack = buildPaperStack(paperTex, 4, 1935);
      draftGroup.add(draftStack);
      const topDraft = new THREE.Mesh(
        new THREE.PlaneGeometry(0.24, 0.30),
        new THREE.MeshStandardMaterial({ map: draftTex, roughness: 0.86 }),
      );
      topDraft.rotation.x = -Math.PI / 2;
      topDraft.position.y = 0.015;
      draftGroup.add(topDraft);
      root.add(draftGroup);

      // 2. Simulated Radioactive Atom Chamber
      const atomGroup = buildAtomChamber(brass, shadowTex);
      atomGroup.position.set(-0.80, 0.78, -0.88);
      root.add(atomGroup);

      // 3. Virtual Geiger-Müller Decay Detector
      const detectorGroup = buildGeigerDetector(walnut, brass, geigerTex, shadowTex);
      detectorGroup.position.set(-0.36, 0.78, -0.90);
      root.add(detectorGroup);

      // 4. Duration / Half-Life Control Dial
      const dialGroup = buildDurationDial(walnut, brass, durDialTex);
      dialGroup.position.set(-0.38, 0.78, -0.48);
      updateDurationKnobAngle();
      knobAngleCurr = knobAngleTarget;
      if (durationKnobPivot) durationKnobPivot.rotation.y = knobAngleCurr;
      root.add(dialGroup);

      // 5. Connectable Braided Cloth Cable
      const cableGroup = buildConnectableCable(brass);
      if (cableUnpluggedGroup) cableUnpluggedGroup.visible = !cableConnected;
      if (cablePluggedGroup) cablePluggedGroup.visible = cableConnected;
      root.add(cableGroup);

      // 6. Symbolic Cat Woodcut Plaque (starts on brass-rimmed felt tray)
      const tray = new THREE.Mesh(
        new THREE.BoxGeometry(0.23, 0.012, 0.12),
        new THREE.MeshStandardMaterial({ color: '#1b2e25', roughness: 0.92 }),
      );
      tray.position.set(CAT_TRAY_POS.x, 0.786, CAT_TRAY_POS.z);
      root.add(tray);

      catTokenGroup = buildSymbolicCatToken(walnut, brass);
      catTokenGroup.position.copy(catPlaced ? CAT_BOX_POS : CAT_TRAY_POS);
      updateCatPlateAppearance();
      root.add(catTokenGroup);

      // 7. Hollow Experimental Sealed Box (Lid + Latch + Side Outcome Flag/Lamp)
      const boxBuilt = buildExperimentalBox(walnut, brass, shadowTex);
      boxBuilt.group.position.set(0.42, 0.78, -0.84);
      if (lidPivot) lidPivot.rotation.x = lidAngle;
      if (latchPivot) latchPivot.rotation.x = latchAngle;
      updateOutcomeIndicator();
      root.add(boxBuilt.group);

      // 8. Mechanical Brass Timer & Start Lever
      const timerGroup = buildTimerAndLever(walnut, brass, swTex);
      timerGroup.position.set(0.04, 0.78, -0.48);
      if (timerLeverPivot) timerLeverPivot.rotation.x = leverAngle;
      root.add(timerGroup);

      // 9. Prediction Slip Card + Inkwell & Quill
      const predGroup = new THREE.Group();
      predGroup.position.set(0.84, 0.78, -0.60);
      predGroup.rotation.y = -0.22;
      predSlipMat = new THREE.MeshStandardMaterial({ map: paperTex, color: '#f0e7d6', roughness: 0.85 });
      const slipMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.008, 0.22), predSlipMat);
      slipMesh.position.y = 0.004;
      slipMesh.castShadow = true;
      predGroup.add(slipMesh);
      updatePredictionSlipTint();
      root.add(predGroup);

      const inkwell = buildInkwellAndQuill(brass);
      inkwell.position.set(1.02, 0.78, -0.48);
      root.add(inkwell);

      // 10. Leather Observation Ledger Book
      const ledgerGroup = new THREE.Group();
      ledgerGroup.position.set(0.92, 0.78, -0.84);
      ledgerGroup.rotation.y = -0.35;
      const ledgerCover = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.036, 0.30),
        new THREE.MeshStandardMaterial({ color: '#472522', roughness: 0.72 }),
      );
      ledgerCover.position.y = 0.018;
      ledgerCover.castShadow = true;
      ledgerGroup.add(ledgerCover);
      const ledgerPages = new THREE.Mesh(
        new THREE.BoxGeometry(0.225, 0.028, 0.285),
        new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.86 }),
      );
      ledgerPages.position.set(0.004, 0.018, 0);
      ledgerGroup.add(ledgerPages);
      root.add(ledgerGroup);

      // Atmospheric floating dust motes.
      dustHandle = createDustMotes(
        175,
        {
          min: new THREE.Vector3(-1.3, 0.88, -1.7),
          max: new THREE.Vector3(2.6, 2.65, 0.9),
        },
        dustTex,
      );
      root.add(dustHandle.points);

      ctx.scene.add(root);

      // Register disjoint obj-* interactable targets (UX spec §D.9).
      interactables = [
        {
          id: 'obj-ch1-draft',
          mesh: draftGroup,
          label: '1935 Thought-Experiment Draft',
          actionHint: 'Inspect Schrödinger’s paper setup (Step 1)',
          enabled: true,
          stationId: 'ch1-desk',
          onInteract: () => handleStep1Draft(),
        },
        {
          id: 'obj-ch1-atom-vial',
          mesh: atomGroup,
          label: 'Simulated Radioactive Atom',
          actionHint: 'Inspect decay source (Step 2)',
          enabled: false,
          stationId: 'ch1-desk',
          onInteract: () => handleStep2Atom(),
        },
        {
          id: 'obj-ch1-detector',
          mesh: detectorGroup,
          label: 'Virtual Geiger-Müller Detector',
          actionHint: 'Examine decay detector (Step 3)',
          enabled: false,
          stationId: 'ch1-desk',
          onInteract: () => handleStep3Detector(),
        },
        {
          id: 'obj-ch1-duration-dial',
          mesh: dialGroup,
          label: 'Duration Control Dial',
          actionHint: 'Cycle duration t / T½ (Step 4)',
          enabled: false,
          stationId: 'ch1-desk',
          onInteract: () => handleDialTurn(),
        },
        {
          id: 'obj-ch1-cable',
          mesh: cableGroup,
          label: 'Braided Coupling Cable',
          actionHint: 'Connect detector to indicator (Step 5)',
          enabled: false,
          stationId: 'ch1-desk',
          onInteract: () => handleStep5Cable(),
        },
        {
          id: 'obj-ch1-cat-token',
          mesh: catTokenGroup,
          label: 'Symbolic Cat Plaque',
          actionHint: 'Place woodcut symbol in chamber (Step 6)',
          enabled: false,
          stationId: 'ch1-box',
          onInteract: () => handleStep6Cat(),
        },
        {
          id: 'obj-ch1-box-lid',
          mesh: boxBuilt.lidMeshGroup,
          label: 'Experimental Chamber Lid',
          actionHint: 'Close or open chamber lid',
          enabled: false,
          stationId: 'ch1-box',
          onInteract: () => {
            if (resultObserved) {
              if (boxOpen) closeBoxAfterResult();
              else reopenExistingBox();
            } else if (boxOpen) {
              handleStep7Close();
            } else {
              handleStep10OpenBox();
            }
          },
        },
        {
          id: 'obj-ch1-timer-lever',
          mesh: timerGroup,
          label: 'Mechanical Brass Timer & Lever',
          actionHint: 'Pull lever to start decay interval (Step 8)',
          enabled: false,
          stationId: 'ch1-desk',
          onInteract: () => handleStep8StartTimer(),
        },
        {
          id: 'obj-ch1-prediction-slip',
          mesh: predGroup,
          label: 'Prediction Slip',
          actionHint: 'Cycle prediction: Alive / Dead / Undecided (Step 9)',
          enabled: false,
          stationId: 'ch1-desk',
          onInteract: () => cyclePredictionFrom3d(),
        },
        {
          id: 'obj-ch1-box-latch',
          mesh: boxBuilt.latchMeshGroup,
          label: 'Brass Chamber Latch',
          actionHint: 'Unlatch and open sealed box (Step 10)',
          enabled: false,
          stationId: 'ch1-box',
          onInteract: () => {
            if (resultObserved && boxOpen) closeBoxAfterResult();
            else handleStep10OpenBox();
          },
        },
        {
          id: 'obj-ch1-ledger',
          mesh: ledgerGroup,
          label: 'Observation Ledger',
          actionHint: 'Open notebook explanation & references',
          enabled: true,
          stationId: 'ch1-desk',
          onInteract: () => openReviewExplanation(),
        },
        {
          id: 'obj-ch1-chalkboard',
          mesh: boardGroup,
          label: 'Study Chalkboard',
          actionHint: 'Read 1935 superposition & half-life equations',
          enabled: true,
          stationId: 'ch1-chalkboard',
          onInteract: () => {
            ctx?.showToast('|ψ(t)⟩ = α|undecayed, intact⟩ + β|decayed, triggered⟩ · P(t) = 1 − 2^(−t/T½)', 'warm');
          },
        },
      ];

      // Register gentle warm emissive cue targets for current step.
      const registerPulse = (id: string, mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null) => {
        if (!mat) return;
        pulseTargets.push({
          interactableId: id,
          mat,
          baseEmissive: mat.emissive.clone(),
          baseIntensity: mat.emissiveIntensity,
        });
      };
      registerPulse('obj-ch1-draft', topDraft.material as THREE.MeshStandardMaterial);
      registerPulse('obj-ch1-atom-vial', atomCoreMat);
      registerPulse('obj-ch1-detector', detectorLampMat);
      registerPulse('obj-ch1-cat-token', catPlateMat);
      registerPulse('obj-ch1-prediction-slip', predSlipMat);

      syncInteractables();
      renderQuickControls();
      pushNotebook();

      // Initial camera pose & ambience.
      ctx.controller.setCameraPose(SPAWN_POS, { lookAt: SPAWN_LOOK }, true);
      ctx.audio.setAmbience('study-rain');
      ctx.audio.setClockRate(1.0);
      ctx.narration.trigger('ch1.enter');
      if (isViewingRestoredBox && activeRecord) {
        ctx.showToast(
          `Restored recorded box ${activeRecord.boxId} (${activeRecord.outcome.toUpperCase()}, opened ${activeRecord.openedCount}×).`,
          'info',
        );
      }
    },

    update(dt: number, elapsed: number): void {
      if (!ctx) return;
      const q = ctx.getEffectiveQuality();
      const reduced = ctx.getSettings().reducedMotion;

      roomHandle?.updateRain(dt, elapsed, q !== 'low');
      clockHandle?.update(elapsed, timerRunning ? 1.8 : 1.0);
      dustHandle?.update(elapsed, ctx.graphics.getDustParticleScale());

      // Gentle living banker's lamp warmth pulse.
      const lampPulse = reduced ? 1.0 : 0.97 + Math.sin(elapsed * 2.3) * 0.025 + Math.sin(elapsed * 6.1) * 0.006;
      lampHandle?.setBrightness(lampPulse, q === 'high');

      // Auto-complete Step 1 when player walks forward to the laboratory desk.
      if (stepReached === 0 && !resultObserved) {
        const camPos = ctx.camera.position;
        spawnWalkedDist += camPos.distanceTo(lastCamPos);
        lastCamPos.copy(camPos);
        const horizDist = Math.hypot(camPos.x - DESK_CENTER.x, camPos.z - DESK_CENTER.z);
        if ((spawnWalkedDist >= 0.35 && horizDist < 2.25) || ctx.controller.getActiveStationId() === 'ch1-desk') {
          handleStep1Draft();
        }
      }

      // Atom nucleus orbital animation (dimmed gently when decayed/observed).
      if (atomNucleusGroup && atomCoreMat) {
        const decayedState = resultObserved && activeRecord?.decayed;
        const speed = decayedState ? 0.25 : 1.15;
        atomShells.forEach((ring, idx) => {
          ring.rotation.x += dt * speed * (0.6 + idx * 0.25);
          ring.rotation.y += dt * speed * (0.45 + idx * 0.3);
        });
        atomCoreMat.emissiveIntensity = decayedState
          ? 0.14
          : 0.58 + (reduced ? 0 : Math.sin(elapsed * 2.8) * 0.14);
      }

      // Smooth mechanical animations (lid, latch, lever, knob, cat token slide, needle).
      const animRate = reduced ? 1 : Math.min(1, dt * 7.5);
      lidAngle = THREE.MathUtils.lerp(lidAngle, lidTarget, animRate);
      latchAngle = THREE.MathUtils.lerp(latchAngle, latchTarget, animRate);
      leverAngle = THREE.MathUtils.lerp(leverAngle, leverTarget, animRate);
      knobAngleCurr = THREE.MathUtils.lerp(knobAngleCurr, knobAngleTarget, animRate);
      detectorNeedleCurr = THREE.MathUtils.lerp(detectorNeedleCurr, detectorNeedleTarget, Math.min(1, dt * 6.5));
      catLerp = THREE.MathUtils.lerp(catLerp, catLerpTarget, reduced ? 1 : Math.min(1, dt * 5.2));

      if (lidPivot) lidPivot.rotation.x = lidAngle;
      if (latchPivot) latchPivot.rotation.x = latchAngle;
      if (timerLeverPivot) timerLeverPivot.rotation.x = leverAngle;
      if (durationKnobPivot) durationKnobPivot.rotation.y = knobAngleCurr;
      if (detectorNeedlePivot) detectorNeedlePivot.rotation.z = -detectorNeedleCurr;

      const targetRevealRise = catPlaced && resultObserved && boxOpen && Math.abs(lidAngle) > 0.7 ? 0.255 : 0;
      catRevealRise = THREE.MathUtils.lerp(catRevealRise, targetRevealRise, reduced ? 1 : Math.min(1, dt * 6.0));
      if (catTokenGroup) {
        const lift = Math.sin(catLerp * Math.PI) * 0.16;
        catTokenGroup.position.lerpVectors(CAT_TRAY_POS, CAT_BOX_POS, catLerp);
        catTokenGroup.position.y += lift + catRevealRise;
      }
      if (catRiserStem) {
        const showStem = catPlaced && catRevealRise > 0.008;
        catRiserStem.visible = showStem;
        if (showStem) {
          catRiserStem.scale.y = Math.max(0.01, catRevealRise);
          catRiserStem.position.y = -catRevealRise / 2;
        }
      }

      if (boxInnerLight) {
        const openFrac = Math.max(0, Math.min(1, Math.abs(lidAngle) / 1.82));
        boxInnerLight.intensity = 0.48 * openFrac;
        if (resultObserved && activeRecord) {
          boxInnerLight.color.set(activeRecord.outcome === 'alive' ? '#cde6d4' : '#e6cab8');
        } else {
          boxInnerLight.color.set('#ffdca8');
        }
      }

      // Stopwatch sweep hand reflects elapsed/duration.
      if (stopwatchHandPivot) {
        const shownSec = timerRunning || timerDone ? elapsedRunSec : durationSec;
        stopwatchHandPivot.rotation.z = -(shownSec / MAX_DURATION_S) * Math.PI * 2;
      }

      // Live timer interval tick + subtle stochastic Geiger clicks scaled by decay constant.
      if (timerRunning) {
        elapsedRunSec += dt;
        geigerAccumSec += dt;
        const lam = decayConstant(halfLifeSec);
        if (geigerAccumSec >= 0.45) {
          geigerAccumSec = 0;
          if (Math.random() < Math.min(0.45, lam * 8)) {
            ctx.audio.playGeigerClick(0.38, -0.25);
          }
        }

        const whole = Math.floor(elapsedRunSec);
        if (whole !== lastControlsTimerInt) {
          lastControlsTimerInt = whole;
          const tRead = document.getElementById('ch1-timer-readout');
          if (tRead) tRead.textContent = `${Math.min(durationSec, whole)}s / ${durationSec}s`;
        }
        if (elapsed - lastNotebookElapsedUpdate >= 0.25) {
          lastNotebookElapsedUpdate = elapsed;
          pushNotebook();
        }
        if (elapsedRunSec >= durationSec) {
          finishTimerInterval();
        }
      }

      // Subtle museum-warm current-step target cue (never overrides active hover highlight).
      const activeId = getActivePulseId();
      const hoveredId = ctx.interaction.getHovered()?.id ?? null;
      for (const pt of pulseTargets) {
        if (hoveredId === pt.interactableId) continue;
        if (activeId === pt.interactableId && !reduced) {
          const wave = 0.5 + 0.5 * Math.sin(elapsed * 3.1);
          pt.mat.emissive.set('#c89c52');
          pt.mat.emissiveIntensity = pt.baseIntensity + 0.08 + wave * 0.14;
        } else {
          pt.mat.emissive.copy(pt.baseEmissive);
          pt.mat.emissiveIntensity = pt.baseIntensity;
        }
      }
    },

    getStations(): StationDefinition[] {
      return STATIONS;
    },

    getInteractiveObjects(): Interactable[] {
      return interactables;
    },

    getRoomBounds(): RoomBounds {
      const deskBox = new THREE.Box3(
        new THREE.Vector3(-1.28, 0, -1.36),
        new THREE.Vector3(1.28, 1.0, -0.20),
      );
      return {
        minX: -3.2,
        maxX: 3.1,
        minZ: -2.2,
        maxZ: 2.55,
        floorY: 0,
        eyeHeight: 1.56,
        obstacles: [deskBox],
      };
    },

    getPhysicsSnapshot(): Record<string, unknown> {
      const p = getProbabilities();
      return {
        step: stepReached,
        boxId: activeRecord?.boxId ?? currentBoxId,
        seed: activeRecord?.seed ?? currentSeed,
        outcome: activeRecord?.outcome ?? null,
        decayed: activeRecord?.decayed ?? null,
        openedCount: activeRecord?.openedCount ?? 0,
        trialsCount: ctx?.resultsDb.getState().ch1.trials.length ?? 0,
        halfLifeSec,
        durationSec,
        elapsedSec: Math.round(elapsedRunSec * 100) / 100,
        decayProbability: Math.round(p.pFinalDec * 100000) / 100000,
        timerRunning,
        timerDone,
        boxOpen,
        cableConnected,
        catPlaced,
        prediction: predictionChosen || activeRecord ? prediction : null,
        predictionMatched: activeRecord
          ? activeRecord.prediction === 'undecided'
            ? null
            : activeRecord.prediction === activeRecord.outcome
          : null,
        hesitationTriggered,
      };
    },

    setDebugState(patch: Record<string, unknown>): void {
      // Never mutates a committed sealed outcome.
      if (typeof patch.halfLifeSec === 'number' && !resultObserved) {
        halfLifeSec = clampHalfLife(patch.halfLifeSec);
        ctx?.resultsDb.updateCh1PendingConfig({ halfLifeSec });
        pushNotebook();
      }
      if (typeof patch.durationSec === 'number' && !resultObserved) {
        durationSec = clampDuration(patch.durationSec);
        updateDurationKnobAngle();
        ctx?.resultsDb.updateCh1PendingConfig({ durationSec });
        renderQuickControls();
        pushNotebook();
      }
      if (
        (patch.prediction === 'alive' || patch.prediction === 'dead' || patch.prediction === 'undecided') &&
        !resultObserved
      ) {
        handleStep9Predict(patch.prediction);
      }
      if (patch.fastForwardTimer === true && timerRunning) {
        fastForwardTimer();
      }
      if (patch.sealHesitationTrigger === true && !resultObserved && timerDone && predictionChosen && !boxOpen) {
        clearHesitationTimer();
        hesitationTriggered = true;
        ctx?.narration.trigger('ch1.hesitate_open');
      }
      if (patch.closeBox === true && resultObserved && boxOpen) {
        closeBoxAfterResult();
      }
      if (patch.openBox === true) {
        handleStep10OpenBox();
      }
    },

    dispose(): void {
      clearHesitationTimer();
      if (controlsRoot) {
        controlsRoot.textContent = '';
        controlsRoot = null;
      }
      ctx?.audio.setClockRate(1.0);
      if (root) {
        ctx?.scene.remove(root);
        disposeObjectTree(root);
        root = null;
      }
      for (const set of textureSets) set.dispose();
      textureSets = [];
      for (const tex of standaloneTextures) tex.dispose();
      standaloneTextures = [];

      catTexSealed = null;
      catTexAlive = null;
      catTexDead = null;
      roomHandle = null;
      lampHandle = null;
      clockHandle = null;
      dustHandle = null;
      hemiLight = null;
      moonLight = null;
      fillLight = null;
      boxInnerLight = null;
      atomNucleusGroup = null;
      atomShells = [];
      atomCoreMat = null;
      detectorNeedlePivot = null;
      detectorLampMat = null;
      durationKnobPivot = null;
      cableUnpluggedGroup = null;
      cablePluggedGroup = null;
      outcomeLampMat = null;
      outcomeFlagPivot = null;
      catTokenGroup = null;
      catRiserStem = null;
      catPlateMat = null;
      lidPivot = null;
      latchPivot = null;
      stopwatchHandPivot = null;
      timerLeverPivot = null;
      predSlipMat = null;
      pulseTargets = [];
      interactables = [];
      ctx = null;
    },
  };
}
