// Pure in-memory/serializable experimental results ledger across chapters.
// Re-exports all domain & persistence types from ./types.
// ZERO imports from Three.js, DOM, window, document, src/core, src/ui, or src/chapters.

import { T_HALF_DEFAULT, commitSealedBox, reopenSealedBox } from './decay';
import {
  SAVE_SCHEMA_VERSION,
  type CatOutcome,
  type Ch1SaveState,
  type Ch1TrialRecord,
  type Ch2BranchId,
  type Ch2Perspective,
  type Ch2SaveState,
  type Ch3BasisComparison,
  type Ch3BasisId,
  type Ch3SaveState,
  type Ch3TrialRecord,
  type Ch4SaveState,
  type Ch4ScenarioSnapshot,
  type ChapterId,
  type DoubleSlitScenarioId,
  type GraphicsPreset,
  type PredictionChoice,
  type ResultsDb,
  type ResultsSummary,
  type SaveState,
  type SealedBoxRecord,
  type SettingsState,
  type TouchControlsMode,
  type UiSaveState,
} from './types';

export * from './types';

const VALID_CHAPTERS: ReadonlySet<ChapterId> = new Set(['intro', 'ch1', 'ch2', 'ch3', 'ch4']);
const VALID_PREDICTIONS: ReadonlySet<PredictionChoice> = new Set(['alive', 'dead', 'undecided']);
const VALID_OUTCOMES: ReadonlySet<CatOutcome> = new Set(['alive', 'dead']);
const VALID_BRANCHES: ReadonlySet<Ch2BranchId> = new Set(['A', 'B']);
const VALID_PERSPECTIVES: ReadonlySet<Ch2Perspective> = new Set(['hub', 'A', 'B']);
const VALID_BASES: ReadonlySet<Ch3BasisId> = new Set(['Z', 'X', 'Y', 'gamma']);
const VALID_OUTCOME_LABELS: ReadonlySet<string> = new Set([
  '0',
  '1',
  '+',
  '-',
  '+i',
  '-i',
  'gamma+',
  'gamma-',
]);
const VALID_SCENARIOS: ReadonlySet<DoubleSlitScenarioId> = new Set(['A', 'B', 'C', 'D', 'E', 'F']);
const VALID_PRESETS: ReadonlySet<GraphicsPreset> = new Set(['low', 'medium', 'high', 'auto']);
const VALID_TOUCH_MODES: ReadonlySet<TouchControlsMode> = new Set(['auto', 'always', 'hidden']);

/** Deterministic default seed used when entering Ch 02 or Ch 03 directly before completing Ch 01. */
export const FALLBACK_CH1_SEED = 1935;
export const FALLBACK_CH1_BOX_ID = 'box-1935-direct-init';

function clamp(v: number, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function asIso(v: unknown, fallback: string): string {
  return typeof v === 'string' && v.length >= 10 ? v : fallback;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isValidUnitProb(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
}

function sanitizeCount(v: unknown, fallback: number, max = 100_000_000): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  if (v < 0) return fallback;
  if (v === 0) return 0;
  return Math.min(max, Math.floor(v));
}

function sanitizeSealedBox(raw: unknown): SealedBoxRecord | null {
  if (!isObject(raw)) return null;
  if (typeof raw.boxId !== 'string' || raw.boxId.trim().length === 0) return null;
  if (typeof raw.seed !== 'number' || !Number.isFinite(raw.seed)) return null;
  if (typeof raw.halfLifeSec !== 'number' || !Number.isFinite(raw.halfLifeSec) || raw.halfLifeSec <= 0) return null;
  if (typeof raw.durationSec !== 'number' || !Number.isFinite(raw.durationSec) || raw.durationSec < 0) return null;
  if (!isValidUnitProb(raw.decayProbability)) return null;
  if (typeof raw.decayed !== 'boolean') return null;
  if (!VALID_OUTCOMES.has(raw.outcome as CatOutcome)) return null;
  const outcome = raw.outcome as CatOutcome;
  if (raw.decayed !== (outcome === 'dead')) return null;
  const prediction: PredictionChoice = VALID_PREDICTIONS.has(raw.prediction as PredictionChoice)
    ? (raw.prediction as PredictionChoice)
    : 'undecided';
  const nowIso = new Date().toISOString();
  return Object.freeze({
    boxId: raw.boxId,
    seed: raw.seed >>> 0,
    halfLifeSec: raw.halfLifeSec,
    durationSec: raw.durationSec,
    decayProbability: raw.decayProbability,
    prediction,
    decayed: raw.decayed,
    outcome,
    locked: true as const,
    sealedAtIso: asIso(raw.sealedAtIso, nowIso),
    openedAtIso: asIso(raw.openedAtIso, nowIso),
    openedCount: Math.max(1, Math.floor(clamp(raw.openedCount as number, 1, 1_000_000, 1))),
  });
}

function sanitizeTrialRecord(raw: unknown): Ch1TrialRecord | null {
  const box = sanitizeSealedBox(raw);
  if (!box || !isObject(raw)) return null;
  const predictionMatched =
    box.prediction === 'undecided'
      ? null
      : typeof raw.predictionMatched === 'boolean'
        ? raw.predictionMatched
        : box.prediction === box.outcome;
  return Object.freeze({
    ...box,
    predictionMatched,
  });
}

function sanitizeCh3TrialRecord(raw: unknown): Ch3TrialRecord | null {
  if (!isObject(raw)) return null;
  if (typeof raw.trialId !== 'string' || raw.trialId.trim().length === 0) return null;
  if (typeof raw.timestampIso !== 'string' || raw.timestampIso.length < 10) return null;
  if (typeof raw.preparedThetaRad !== 'number' || !Number.isFinite(raw.preparedThetaRad)) return null;
  if (typeof raw.preparedPhiRad !== 'number' || !Number.isFinite(raw.preparedPhiRad)) return null;
  if (!VALID_BASES.has(raw.basis as Ch3BasisId)) return null;
  if (typeof raw.gammaRad !== 'number' || !Number.isFinite(raw.gammaRad)) return null;
  if (!isValidUnitProb(raw.probPlus) || !isValidUnitProb(raw.probMinus)) return null;
  if (raw.outcomeIndex !== 0 && raw.outcomeIndex !== 1) return null;
  if (typeof raw.outcomeLabel !== 'string' || !VALID_OUTCOME_LABELS.has(raw.outcomeLabel)) return null;
  if (typeof raw.isRepeatSameBasis !== 'boolean') return null;
  if (raw.previousTrialId !== null && typeof raw.previousTrialId !== 'string') return null;
  if (typeof raw.seed !== 'number' || !Number.isFinite(raw.seed)) return null;
  return {
    trialId: raw.trialId,
    timestampIso: raw.timestampIso,
    preparedThetaRad: clamp(raw.preparedThetaRad, 0, Math.PI, Math.PI / 2),
    preparedPhiRad: raw.preparedPhiRad,
    basis: raw.basis as Ch3BasisId,
    gammaRad: raw.gammaRad,
    probPlus: raw.probPlus,
    probMinus: raw.probMinus,
    outcomeIndex: raw.outcomeIndex,
    outcomeLabel: raw.outcomeLabel as Ch3TrialRecord['outcomeLabel'],
    isRepeatSameBasis: raw.isRepeatSameBasis,
    previousTrialId: raw.previousTrialId,
    seed: raw.seed >>> 0,
  };
}

function sanitizeCh3BasisComparison(raw: unknown): Ch3BasisComparison | null {
  if (!isObject(raw)) return null;
  if (typeof raw.id !== 'string' || raw.id.trim().length === 0) return null;
  if (!VALID_BASES.has(raw.basisA as Ch3BasisId) || !VALID_BASES.has(raw.basisB as Ch3BasisId)) return null;
  if (typeof raw.trialsA !== 'number' || !Number.isFinite(raw.trialsA) || raw.trialsA < 0) return null;
  if (typeof raw.trialsB !== 'number' || !Number.isFinite(raw.trialsB) || raw.trialsB < 0) return null;
  if (
    !isValidUnitProb(raw.empiricalFracA0) ||
    !isValidUnitProb(raw.empiricalFracB0) ||
    !isValidUnitProb(raw.theoreticalFracA0) ||
    !isValidUnitProb(raw.theoreticalFracB0)
  ) {
    return null;
  }
  if (typeof raw.recordedAtIso !== 'string' || raw.recordedAtIso.length < 10) return null;
  return {
    id: raw.id,
    basisA: raw.basisA as Ch3BasisId,
    basisB: raw.basisB as Ch3BasisId,
    trialsA: Math.floor(raw.trialsA),
    trialsB: Math.floor(raw.trialsB),
    empiricalFracA0: raw.empiricalFracA0,
    empiricalFracB0: raw.empiricalFracB0,
    theoreticalFracA0: raw.theoreticalFracA0,
    theoreticalFracB0: raw.theoreticalFracB0,
    recordedAtIso: raw.recordedAtIso,
  };
}

function uniquePush<T>(arr: T[], item: T): T[] {
  return arr.includes(item) ? arr : [...arr, item];
}

function cloneState(state: SaveState): SaveState {
  return JSON.parse(JSON.stringify(state)) as SaveState;
}

export function createDefaultSaveState(nowIso: string = new Date().toISOString()): SaveState {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    updatedAtIso: nowIso,
    ch1: {
      activeSealedBox: null,
      trials: [],
      pendingConfig: {
        halfLifeSec: T_HALF_DEFAULT,
        durationSec: T_HALF_DEFAULT,
        prediction: 'undecided',
        stepReached: 0,
      },
    },
    ch2: {
      sourceBoxId: null,
      initialObservedOutcome: null,
      branchRevealed: false,
      viewedBranches: [],
      activePerspective: 'hub',
      branchWeights: null,
      completedReflection: false,
      lastVisitedIso: null,
    },
    ch3: {
      lastPreparedState: {
        preset: 'plus',
        thetaRad: Math.PI / 2,
        phiRad: 0,
      },
      lastBasis: 'Z',
      lastGammaRad: Math.PI / 3,
      trials: [],
      basisComparisons: [],
      revisitedCh1BoxId: null,
      comparisonModalOpened: false,
    },
    ch4: {
      activeScenario: 'B',
      scenarios: {},
      completedScenarios: [],
      totalElectronsFired: 0,
    },
    settings: {
      graphicsPreset: 'auto',
      masterVolume: 0.8,
      sfxVolume: 0.75,
      sfxMuted: false,
      narrationVolume: 0.9,
      narrationMuted: false,
      narrationRate: 1.0,
      narrationVoiceUri: null,
      subtitlesEnabled: true,
      seatedMode: false,
      headBobEnabled: true,
      reducedMotion: false,
      touchControlsMode: 'auto',
      invertLookY: false,
      mouseSensitivity: 1.0,
    },
    ui: {
      notebookCollapsed: false,
      goDeeperOpenByChapter: {},
      referencesOpenByChapter: {},
      equationsVisibleByChapter: {},
      lastChapter: 'intro',
      visitedChapters: [],
      completedChapters: [],
    },
    globalPlayedDialogueIds: [],
  };
}

export function migrateSaveState(raw: unknown): SaveState {
  const defaults = createDefaultSaveState();
  if (!isObject(raw)) {
    return defaults;
  }

  // Settings
  const rawSettings = isObject(raw.settings) ? raw.settings : {};
  const settings: SettingsState = {
    graphicsPreset: VALID_PRESETS.has(rawSettings.graphicsPreset as GraphicsPreset)
      ? (rawSettings.graphicsPreset as GraphicsPreset)
      : defaults.settings.graphicsPreset,
    masterVolume: clamp(rawSettings.masterVolume as number, 0, 1, defaults.settings.masterVolume),
    sfxVolume: clamp(rawSettings.sfxVolume as number, 0, 1, defaults.settings.sfxVolume),
    sfxMuted: typeof rawSettings.sfxMuted === 'boolean' ? rawSettings.sfxMuted : defaults.settings.sfxMuted,
    narrationVolume: clamp(rawSettings.narrationVolume as number, 0, 1, defaults.settings.narrationVolume),
    narrationMuted:
      typeof rawSettings.narrationMuted === 'boolean'
        ? rawSettings.narrationMuted
        : defaults.settings.narrationMuted,
    narrationRate: clamp(rawSettings.narrationRate as number, 0.75, 1.5, defaults.settings.narrationRate),
    narrationVoiceUri:
      typeof rawSettings.narrationVoiceUri === 'string' && rawSettings.narrationVoiceUri.length > 0
        ? rawSettings.narrationVoiceUri
        : null,
    subtitlesEnabled:
      typeof rawSettings.subtitlesEnabled === 'boolean'
        ? rawSettings.subtitlesEnabled
        : defaults.settings.subtitlesEnabled,
    seatedMode: typeof rawSettings.seatedMode === 'boolean' ? rawSettings.seatedMode : defaults.settings.seatedMode,
    headBobEnabled:
      typeof rawSettings.headBobEnabled === 'boolean'
        ? rawSettings.headBobEnabled
        : defaults.settings.headBobEnabled,
    reducedMotion:
      typeof rawSettings.reducedMotion === 'boolean' ? rawSettings.reducedMotion : defaults.settings.reducedMotion,
    touchControlsMode: VALID_TOUCH_MODES.has(rawSettings.touchControlsMode as TouchControlsMode)
      ? (rawSettings.touchControlsMode as TouchControlsMode)
      : defaults.settings.touchControlsMode,
    invertLookY: typeof rawSettings.invertLookY === 'boolean' ? rawSettings.invertLookY : defaults.settings.invertLookY,
    mouseSensitivity: clamp(rawSettings.mouseSensitivity as number, 0.4, 2.0, defaults.settings.mouseSensitivity),
  };

  // UI
  const rawUi = isObject(raw.ui) ? raw.ui : {};
  const boolMap = (src: unknown): Partial<Record<ChapterId, boolean>> => {
    const out: Partial<Record<ChapterId, boolean>> = {};
    if (!isObject(src)) return out;
    for (const [k, v] of Object.entries(src)) {
      if (VALID_CHAPTERS.has(k as ChapterId) && typeof v === 'boolean') {
        out[k as ChapterId] = v;
      }
    }
    return out;
  };
  const ui: UiSaveState = {
    notebookCollapsed:
      typeof rawUi.notebookCollapsed === 'boolean' ? rawUi.notebookCollapsed : defaults.ui.notebookCollapsed,
    goDeeperOpenByChapter: boolMap(rawUi.goDeeperOpenByChapter),
    referencesOpenByChapter: boolMap(rawUi.referencesOpenByChapter),
    equationsVisibleByChapter: boolMap(rawUi.equationsVisibleByChapter),
    lastChapter: VALID_CHAPTERS.has(rawUi.lastChapter as ChapterId)
      ? (rawUi.lastChapter as ChapterId)
      : defaults.ui.lastChapter,
    visitedChapters: Array.isArray(rawUi.visitedChapters)
      ? [...new Set(rawUi.visitedChapters.filter((c): c is ChapterId => VALID_CHAPTERS.has(c as ChapterId)))]
      : [],
    completedChapters: Array.isArray(rawUi.completedChapters)
      ? [...new Set(rawUi.completedChapters.filter((c): c is ChapterId => VALID_CHAPTERS.has(c as ChapterId)))]
      : [],
  };

  // Ch 01 (deduplicate trials by boxId while keeping the first committed record and max openedCount)
  const rawCh1 = isObject(raw.ch1) ? raw.ch1 : {};
  const rawPending = isObject(rawCh1.pendingConfig) ? rawCh1.pendingConfig : {};
  const dedupedTrials: Ch1TrialRecord[] = [];
  if (Array.isArray(rawCh1.trials)) {
    const seenIdx = new Map<string, number>();
    for (const item of rawCh1.trials) {
      const sanitized = sanitizeTrialRecord(item);
      if (!sanitized) continue;
      const existingIdx = seenIdx.get(sanitized.boxId);
      if (existingIdx === undefined) {
        seenIdx.set(sanitized.boxId, dedupedTrials.length);
        dedupedTrials.push(sanitized);
      } else {
        const prev = dedupedTrials[existingIdx];
        if (
          sanitized.outcome === prev.outcome &&
          sanitized.decayed === prev.decayed &&
          sanitized.seed === prev.seed &&
          sanitized.openedCount > prev.openedCount
        ) {
          dedupedTrials[existingIdx] = Object.freeze({
            ...prev,
            openedCount: sanitized.openedCount,
          });
        }
      }
    }
  }
  const ch1: Ch1SaveState = {
    activeSealedBox: sanitizeSealedBox(rawCh1.activeSealedBox),
    trials: dedupedTrials,
    pendingConfig: {
      halfLifeSec: clamp(rawPending.halfLifeSec as number, 1, 3600, T_HALF_DEFAULT),
      durationSec: clamp(rawPending.durationSec as number, 0, 180, T_HALF_DEFAULT),
      prediction: VALID_PREDICTIONS.has(rawPending.prediction as PredictionChoice)
        ? (rawPending.prediction as PredictionChoice)
        : 'undecided',
      stepReached: Math.floor(clamp(rawPending.stepReached as number, 0, 11, 0)),
    },
  };

  // Ch 02
  const rawCh2 = isObject(raw.ch2) ? raw.ch2 : {};
  const rawWeights = isObject(rawCh2.branchWeights) ? rawCh2.branchWeights : null;
  const ch2: Ch2SaveState = {
    sourceBoxId: typeof rawCh2.sourceBoxId === 'string' ? rawCh2.sourceBoxId : null,
    initialObservedOutcome: VALID_OUTCOMES.has(rawCh2.initialObservedOutcome as CatOutcome)
      ? (rawCh2.initialObservedOutcome as CatOutcome)
      : null,
    branchRevealed: typeof rawCh2.branchRevealed === 'boolean' ? rawCh2.branchRevealed : false,
    viewedBranches: Array.isArray(rawCh2.viewedBranches)
      ? [...new Set(rawCh2.viewedBranches.filter((b): b is Ch2BranchId => VALID_BRANCHES.has(b as Ch2BranchId)))]
      : [],
    activePerspective: VALID_PERSPECTIVES.has(rawCh2.activePerspective as Ch2Perspective)
      ? (rawCh2.activePerspective as Ch2Perspective)
      : 'hub',
    branchWeights:
      rawWeights &&
      typeof rawWeights.alive === 'number' &&
      Number.isFinite(rawWeights.alive) &&
      typeof rawWeights.dead === 'number' &&
      Number.isFinite(rawWeights.dead)
        ? {
            alive: clamp(rawWeights.alive, 0, 1, 0.5),
            dead: clamp(rawWeights.dead, 0, 1, 0.5),
          }
        : null,
    completedReflection: typeof rawCh2.completedReflection === 'boolean' ? rawCh2.completedReflection : false,
    lastVisitedIso: typeof rawCh2.lastVisitedIso === 'string' ? rawCh2.lastVisitedIso : null,
  };

  // Ch 03
  const rawCh3 = isObject(raw.ch3) ? raw.ch3 : {};
  const rawPrep = isObject(rawCh3.lastPreparedState) ? rawCh3.lastPreparedState : {};
  const ch3Preset =
    rawPrep.preset === 'zero' || rawPrep.preset === 'plus' || rawPrep.preset === 'custom'
      ? rawPrep.preset
      : defaults.ch3.lastPreparedState.preset;
  const ch3: Ch3SaveState = {
    lastPreparedState: {
      preset: ch3Preset,
      thetaRad: clamp(rawPrep.thetaRad as number, 0, Math.PI, defaults.ch3.lastPreparedState.thetaRad),
      phiRad: clamp(rawPrep.phiRad as number, 0, 2 * Math.PI, defaults.ch3.lastPreparedState.phiRad),
    },
    lastBasis: VALID_BASES.has(rawCh3.lastBasis as Ch3BasisId)
      ? (rawCh3.lastBasis as Ch3BasisId)
      : defaults.ch3.lastBasis,
    lastGammaRad: clamp(rawCh3.lastGammaRad as number, 0, 2 * Math.PI, defaults.ch3.lastGammaRad),
    trials: Array.isArray(rawCh3.trials)
      ? rawCh3.trials
          .map(sanitizeCh3TrialRecord)
          .filter((t): t is Ch3TrialRecord => t !== null)
          .slice(-500)
      : [],
    basisComparisons: Array.isArray(rawCh3.basisComparisons)
      ? rawCh3.basisComparisons
          .map(sanitizeCh3BasisComparison)
          .filter((c): c is Ch3BasisComparison => c !== null)
          .slice(-50)
      : [],
    revisitedCh1BoxId: typeof rawCh3.revisitedCh1BoxId === 'string' ? rawCh3.revisitedCh1BoxId : null,
    comparisonModalOpened:
      typeof rawCh3.comparisonModalOpened === 'boolean' ? rawCh3.comparisonModalOpened : false,
  };

  // Ch 04
  const rawCh4 = isObject(raw.ch4) ? raw.ch4 : {};
  const scenarios: Partial<Record<DoubleSlitScenarioId, Ch4ScenarioSnapshot>> = {};
  if (isObject(rawCh4.scenarios)) {
    for (const [k, v] of Object.entries(rawCh4.scenarios)) {
      if (VALID_SCENARIOS.has(k as DoubleSlitScenarioId) && isObject(v)) {
        const binCounts =
          Array.isArray(v.binCounts) && v.binCounts.length === 256
            ? v.binCounts.map((c) => sanitizeCount(c, 0, 100_000_000))
            : new Array<number>(256).fill(0);
        const d = clamp(v.distinguishabilityD as number, 0, 1, 0);
        scenarios[k as DoubleSlitScenarioId] = {
          scenarioId: k as DoubleSlitScenarioId,
          slitLeftOpen: typeof v.slitLeftOpen === 'boolean' ? v.slitLeftOpen : true,
          slitRightOpen: typeof v.slitRightOpen === 'boolean' ? v.slitRightOpen : true,
          detectorConnected: typeof v.detectorConnected === 'boolean' ? v.detectorConnected : false,
          monitorOn: typeof v.monitorOn === 'boolean' ? v.monitorOn : false,
          distinguishabilityD: d,
          visibilityV: Math.sqrt(Math.max(0, 1 - d * d)),
          emissionRate:
            v.emissionRate === 1 || v.emissionRate === 10 || v.emissionRate === 50 || v.emissionRate === 250
              ? v.emissionRate
              : 10,
          totalHits: sanitizeCount(v.totalHits, 0, 100_000_000),
          leftSlitRecorded: sanitizeCount(v.leftSlitRecorded, 0, 100_000_000),
          rightSlitRecorded: sanitizeCount(v.rightSlitRecorded, 0, 100_000_000),
          binCounts,
          recordedWithoutWatchingConfirmed:
            typeof v.recordedWithoutWatchingConfirmed === 'boolean' ? v.recordedWithoutWatchingConfirmed : false,
          watchingWithoutDetectionConfirmed:
            typeof v.watchingWithoutDetectionConfirmed === 'boolean' ? v.watchingWithoutDetectionConfirmed : false,
          updatedAtIso: asIso(v.updatedAtIso, defaults.updatedAtIso),
        };
      }
    }
  }
  const ch4: Ch4SaveState = {
    activeScenario: VALID_SCENARIOS.has(rawCh4.activeScenario as DoubleSlitScenarioId)
      ? (rawCh4.activeScenario as DoubleSlitScenarioId)
      : 'B',
    scenarios,
    completedScenarios: Array.isArray(rawCh4.completedScenarios)
      ? [
          ...new Set(
            rawCh4.completedScenarios.filter((s): s is DoubleSlitScenarioId =>
              VALID_SCENARIOS.has(s as DoubleSlitScenarioId),
            ),
          ),
        ]
      : [],
    totalElectronsFired: sanitizeCount(rawCh4.totalElectronsFired, 0, 1_000_000_000),
  };

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    updatedAtIso: asIso(raw.updatedAtIso, defaults.updatedAtIso),
    ch1,
    ch2,
    ch3,
    ch4,
    settings,
    ui,
    globalPlayedDialogueIds: Array.isArray(raw.globalPlayedDialogueIds)
      ? [...new Set(raw.globalPlayedDialogueIds.filter((id): id is string => typeof id === 'string'))]
      : [],
  };
}

/**
 * Pure in-memory/serializable experimental ledger implementing `ResultsDb`.
 * Guarantees immutability of already-opened Ch 01 sealed boxes.
 */
export function createResultsDb(initialState?: unknown): ResultsDb {
  let state: SaveState = initialState ? migrateSaveState(initialState) : createDefaultSaveState();

  const touch = (): void => {
    state.updatedAtIso = new Date().toISOString();
  };

  const reopenAndSyncBox = (existing: SealedBoxRecord): SealedBoxRecord => {
    const reopened = reopenSealedBox(existing);
    state.ch1.activeSealedBox = reopened;
    const idx = state.ch1.trials.findIndex((t) => t.boxId === reopened.boxId);
    if (idx >= 0) {
      const prev = state.ch1.trials[idx];
      state.ch1.trials[idx] = Object.freeze({
        ...reopened,
        predictionMatched: prev.predictionMatched,
      });
    }
    return reopened;
  };

  const db: ResultsDb = {
    getState(): SaveState {
      return cloneState(state);
    },

    getDefaultState(): SaveState {
      return createDefaultSaveState();
    },

    migrate(raw: unknown): SaveState {
      return migrateSaveState(raw);
    },

    recordCh1BoxOpen(recordInput: Omit<SealedBoxRecord, 'locked' | 'openedCount'>): {
      record: SealedBoxRecord;
      wasAlreadyOpen: boolean;
    } {
      // Immutability check: reopening the same boxId NEVER mutates outcome/decayed/seed.
      if (state.ch1.activeSealedBox && state.ch1.activeSealedBox.boxId === recordInput.boxId) {
        const reopened = reopenAndSyncBox(state.ch1.activeSealedBox);
        touch();
        return { record: reopened, wasAlreadyOpen: true };
      }

      const existingTrial = state.ch1.trials.find((t) => t.boxId === recordInput.boxId);
      if (existingTrial) {
        const reopened = reopenAndSyncBox(existingTrial);
        touch();
        return { record: reopened, wasAlreadyOpen: true };
      }

      if (typeof recordInput.boxId !== 'string' || recordInput.boxId.trim().length === 0) {
        throw new RangeError('recordCh1BoxOpen requires a non-empty boxId');
      }
      if (typeof recordInput.seed !== 'number' || !Number.isFinite(recordInput.seed)) {
        throw new RangeError(`recordCh1BoxOpen received invalid seed: ${recordInput.seed}`);
      }
      if (typeof recordInput.halfLifeSec !== 'number' || !Number.isFinite(recordInput.halfLifeSec) || recordInput.halfLifeSec <= 0) {
        throw new RangeError(`recordCh1BoxOpen received invalid halfLifeSec: ${recordInput.halfLifeSec}`);
      }
      if (typeof recordInput.durationSec !== 'number' || !Number.isFinite(recordInput.durationSec) || recordInput.durationSec < 0) {
        throw new RangeError(`recordCh1BoxOpen received invalid durationSec: ${recordInput.durationSec}`);
      }
      if (!isValidUnitProb(recordInput.decayProbability)) {
        throw new RangeError(`recordCh1BoxOpen received decayProbability outside [0, 1]: ${recordInput.decayProbability}`);
      }
      if (!VALID_OUTCOMES.has(recordInput.outcome) || typeof recordInput.decayed !== 'boolean') {
        throw new RangeError('recordCh1BoxOpen received invalid decayed/outcome values');
      }
      if (recordInput.decayed !== (recordInput.outcome === 'dead')) {
        throw new RangeError(
          `recordCh1BoxOpen received contradictory decayed=${recordInput.decayed} and outcome='${recordInput.outcome}'`,
        );
      }
      const prediction: PredictionChoice = VALID_PREDICTIONS.has(recordInput.prediction)
        ? recordInput.prediction
        : 'undecided';
      const nowIso = new Date().toISOString();

      const locked: SealedBoxRecord = Object.freeze({
        ...recordInput,
        seed: recordInput.seed >>> 0,
        prediction,
        sealedAtIso: asIso(recordInput.sealedAtIso, nowIso),
        openedAtIso: asIso(recordInput.openedAtIso, nowIso),
        locked: true as const,
        openedCount: 1,
      });
      const trial: Ch1TrialRecord = Object.freeze({
        ...locked,
        predictionMatched: locked.prediction === 'undecided' ? null : locked.prediction === locked.outcome,
      });
      state.ch1.activeSealedBox = locked;
      state.ch1.trials.push(trial);
      state.ch1.pendingConfig.stepReached = 11;
      touch();
      return { record: locked, wasAlreadyOpen: false };
    },

    reopenCh1Box(): SealedBoxRecord | null {
      if (!state.ch1.activeSealedBox) return null;
      const reopened = reopenAndSyncBox(state.ch1.activeSealedBox);
      touch();
      return reopened;
    },

    updateCh1PendingConfig(patch: Partial<Ch1SaveState['pendingConfig']>): void {
      state.ch1.pendingConfig = {
        ...state.ch1.pendingConfig,
        ...patch,
      };
      touch();
    },

    setCh2State(patch: Partial<Ch2SaveState>): Ch2SaveState {
      state.ch2 = {
        ...state.ch2,
        ...patch,
        viewedBranches: patch.viewedBranches ? [...new Set(patch.viewedBranches)] : [...state.ch2.viewedBranches],
      };
      touch();
      return { ...state.ch2, viewedBranches: [...state.ch2.viewedBranches] };
    },

    markCh2BranchViewed(branch: Ch2BranchId): Ch2SaveState {
      state.ch2.viewedBranches = uniquePush(state.ch2.viewedBranches, branch);
      state.ch2.activePerspective = branch;
      state.ch2.lastVisitedIso = new Date().toISOString();
      touch();
      return { ...state.ch2, viewedBranches: [...state.ch2.viewedBranches] };
    },

    recordCh3Trial(trial: Ch3TrialRecord): Ch3SaveState {
      state.ch3.trials.push({ ...trial });
      if (state.ch3.trials.length > 500) {
        state.ch3.trials = state.ch3.trials.slice(-500);
      }
      state.ch3.lastBasis = trial.basis;
      state.ch3.lastGammaRad = trial.gammaRad;
      touch();
      return cloneState(state).ch3;
    },

    recordCh3BasisComparison(comp: Ch3BasisComparison): Ch3SaveState {
      state.ch3.basisComparisons.push({ ...comp });
      if (state.ch3.basisComparisons.length > 50) {
        state.ch3.basisComparisons = state.ch3.basisComparisons.slice(-50);
      }
      touch();
      return cloneState(state).ch3;
    },

    setCh3Preferences(
      patch: Partial<
        Pick<
          Ch3SaveState,
          'lastPreparedState' | 'lastBasis' | 'lastGammaRad' | 'revisitedCh1BoxId' | 'comparisonModalOpened'
        >
      >,
    ): void {
      state.ch3 = {
        ...state.ch3,
        ...patch,
      };
      touch();
    },

    saveCh4ScenarioSnapshot(snapshot: Ch4ScenarioSnapshot): Ch4SaveState {
      if (!VALID_SCENARIOS.has(snapshot.scenarioId)) {
        return cloneState(state).ch4;
      }
      const prev = state.ch4.scenarios[snapshot.scenarioId];
      const prevHits = prev ? sanitizeCount(prev.totalHits, 0, 100_000_000) : 0;
      const totalHits = sanitizeCount(snapshot.totalHits, prevHits, 100_000_000);
      const leftSlitRecorded = sanitizeCount(snapshot.leftSlitRecorded, 0, 100_000_000);
      const rightSlitRecorded = sanitizeCount(snapshot.rightSlitRecorded, 0, 100_000_000);
      const d = clamp(snapshot.distinguishabilityD, 0, 1, prev?.distinguishabilityD ?? 0);
      const binCounts =
        Array.isArray(snapshot.binCounts) && snapshot.binCounts.length === 256
          ? snapshot.binCounts.map((c) => sanitizeCount(c, 0, 100_000_000))
          : new Array<number>(256).fill(0);
      const emissionRate =
        snapshot.emissionRate === 1 ||
        snapshot.emissionRate === 10 ||
        snapshot.emissionRate === 50 ||
        snapshot.emissionRate === 250
          ? snapshot.emissionRate
          : (prev?.emissionRate ?? 10);

      const deltaHits = Math.max(0, totalHits - prevHits);
      const baseFired = sanitizeCount(state.ch4.totalElectronsFired, 0, 1_000_000_000);

      state.ch4.activeScenario = snapshot.scenarioId;
      state.ch4.scenarios[snapshot.scenarioId] = {
        scenarioId: snapshot.scenarioId,
        slitLeftOpen: typeof snapshot.slitLeftOpen === 'boolean' ? snapshot.slitLeftOpen : (prev?.slitLeftOpen ?? true),
        slitRightOpen:
          typeof snapshot.slitRightOpen === 'boolean' ? snapshot.slitRightOpen : (prev?.slitRightOpen ?? true),
        detectorConnected:
          typeof snapshot.detectorConnected === 'boolean'
            ? snapshot.detectorConnected
            : (prev?.detectorConnected ?? false),
        monitorOn: typeof snapshot.monitorOn === 'boolean' ? snapshot.monitorOn : (prev?.monitorOn ?? false),
        distinguishabilityD: d,
        visibilityV: Math.sqrt(Math.max(0, 1 - d * d)),
        emissionRate,
        totalHits,
        leftSlitRecorded,
        rightSlitRecorded,
        binCounts,
        recordedWithoutWatchingConfirmed:
          typeof snapshot.recordedWithoutWatchingConfirmed === 'boolean'
            ? snapshot.recordedWithoutWatchingConfirmed
            : (prev?.recordedWithoutWatchingConfirmed ?? false),
        watchingWithoutDetectionConfirmed:
          typeof snapshot.watchingWithoutDetectionConfirmed === 'boolean'
            ? snapshot.watchingWithoutDetectionConfirmed
            : (prev?.watchingWithoutDetectionConfirmed ?? false),
        updatedAtIso: asIso(snapshot.updatedAtIso, new Date().toISOString()),
      };
      state.ch4.totalElectronsFired = Math.min(1_000_000_000, baseFired + deltaHits);
      if (totalHits > 0) {
        state.ch4.completedScenarios = uniquePush(state.ch4.completedScenarios, snapshot.scenarioId);
      }
      touch();
      return cloneState(state).ch4;
    },

    resetCh4Scenario(scenarioId: DoubleSlitScenarioId): Ch4SaveState {
      if (!VALID_SCENARIOS.has(scenarioId)) {
        return cloneState(state).ch4;
      }
      const prev = state.ch4.scenarios[scenarioId];
      // Reset the scenario screen counts to zero while preserving cumulative totalElectronsFired.
      state.ch4.scenarios[scenarioId] = {
        scenarioId,
        slitLeftOpen: prev?.slitLeftOpen ?? true,
        slitRightOpen: prev?.slitRightOpen ?? true,
        detectorConnected: prev?.detectorConnected ?? false,
        monitorOn: prev?.monitorOn ?? false,
        distinguishabilityD: prev?.distinguishabilityD ?? 0,
        visibilityV: prev?.visibilityV ?? 1,
        emissionRate: prev?.emissionRate ?? 10,
        totalHits: 0,
        leftSlitRecorded: 0,
        rightSlitRecorded: 0,
        binCounts: new Array<number>(256).fill(0),
        recordedWithoutWatchingConfirmed: prev?.recordedWithoutWatchingConfirmed ?? false,
        watchingWithoutDetectionConfirmed: prev?.watchingWithoutDetectionConfirmed ?? false,
        updatedAtIso: new Date().toISOString(),
      };
      touch();
      return cloneState(state).ch4;
    },

    markChapterVisited(id: ChapterId): void {
      state.ui.lastChapter = id;
      state.ui.visitedChapters = uniquePush(state.ui.visitedChapters, id);
      touch();
    },

    markChapterCompleted(id: ChapterId): void {
      state.ui.completedChapters = uniquePush(state.ui.completedChapters, id);
      touch();
    },

    updateSettings(patch: Partial<SettingsState>): SettingsState {
      const prev = state.settings;
      const nextVoiceUri =
        patch.narrationVoiceUri === undefined
          ? prev.narrationVoiceUri
          : patch.narrationVoiceUri === null
            ? null
            : typeof patch.narrationVoiceUri === 'string' && patch.narrationVoiceUri.length > 0
              ? patch.narrationVoiceUri
              : null;
      state.settings = {
        graphicsPreset:
          patch.graphicsPreset !== undefined && VALID_PRESETS.has(patch.graphicsPreset)
            ? patch.graphicsPreset
            : prev.graphicsPreset,
        masterVolume: clamp(patch.masterVolume ?? prev.masterVolume, 0, 1, prev.masterVolume),
        sfxVolume: clamp(patch.sfxVolume ?? prev.sfxVolume, 0, 1, prev.sfxVolume),
        sfxMuted: typeof patch.sfxMuted === 'boolean' ? patch.sfxMuted : prev.sfxMuted,
        narrationVolume: clamp(patch.narrationVolume ?? prev.narrationVolume, 0, 1, prev.narrationVolume),
        narrationMuted: typeof patch.narrationMuted === 'boolean' ? patch.narrationMuted : prev.narrationMuted,
        narrationRate: clamp(patch.narrationRate ?? prev.narrationRate, 0.75, 1.5, prev.narrationRate),
        narrationVoiceUri: nextVoiceUri,
        subtitlesEnabled: typeof patch.subtitlesEnabled === 'boolean' ? patch.subtitlesEnabled : prev.subtitlesEnabled,
        seatedMode: typeof patch.seatedMode === 'boolean' ? patch.seatedMode : prev.seatedMode,
        headBobEnabled: typeof patch.headBobEnabled === 'boolean' ? patch.headBobEnabled : prev.headBobEnabled,
        reducedMotion: typeof patch.reducedMotion === 'boolean' ? patch.reducedMotion : prev.reducedMotion,
        touchControlsMode:
          patch.touchControlsMode !== undefined && VALID_TOUCH_MODES.has(patch.touchControlsMode)
            ? patch.touchControlsMode
            : prev.touchControlsMode,
        invertLookY: typeof patch.invertLookY === 'boolean' ? patch.invertLookY : prev.invertLookY,
        mouseSensitivity: clamp(patch.mouseSensitivity ?? prev.mouseSensitivity, 0.4, 2.0, prev.mouseSensitivity),
      };
      touch();
      return { ...state.settings };
    },

    updateUi(patch: Partial<UiSaveState>): UiSaveState {
      state.ui = {
        ...state.ui,
        ...patch,
        goDeeperOpenByChapter: patch.goDeeperOpenByChapter
          ? { ...state.ui.goDeeperOpenByChapter, ...patch.goDeeperOpenByChapter }
          : { ...state.ui.goDeeperOpenByChapter },
        referencesOpenByChapter: patch.referencesOpenByChapter
          ? { ...state.ui.referencesOpenByChapter, ...patch.referencesOpenByChapter }
          : { ...state.ui.referencesOpenByChapter },
        equationsVisibleByChapter: patch.equationsVisibleByChapter
          ? { ...state.ui.equationsVisibleByChapter, ...patch.equationsVisibleByChapter }
          : { ...state.ui.equationsVisibleByChapter },
      };
      touch();
      return cloneState(state).ui;
    },

    markGlobalDialoguePlayed(dialogueId: string): void {
      state.globalPlayedDialogueIds = uniquePush(state.globalPlayedDialogueIds, dialogueId);
      touch();
    },

    getSummary(): ResultsSummary {
      return {
        ch1Outcome: state.ch1.activeSealedBox?.outcome ?? null,
        ch1TrialsCount: state.ch1.trials.length,
        ch2BranchesViewed: [...state.ch2.viewedBranches],
        ch3TrialsCount: state.ch3.trials.length,
        ch4CompletedScenarios: [...state.ch4.completedScenarios],
        ch4TotalElectrons: state.ch4.totalElectronsFired,
        completedChapters: [...state.ui.completedChapters],
      };
    },

    exportJson(): string {
      return JSON.stringify(state);
    },

    importJson(json: string): SaveState {
      try {
        const parsed = JSON.parse(json) as unknown;
        state = migrateSaveState(parsed);
      } catch {
        state = createDefaultSaveState();
      }
      return cloneState(state);
    },

    resetAll(preserveSettings = true): SaveState {
      const preserved = preserveSettings ? { ...state.settings } : null;
      state = createDefaultSaveState();
      if (preserved) {
        state.settings = preserved;
      }
      return cloneState(state);
    },
  };

  return db;
}

/**
 * Guarantees a valid, deterministic Ch 01 sealed box record when a player enters
 * Ch 02 (Many-Worlds) or Ch 03 (Copenhagen) directly before completing Ch 01.
 * Reuses the existing immutable box if already present.
 */
export function ensureCh1SealedBox(
  db: ResultsDb,
  seed: number = FALLBACK_CH1_SEED,
): { box: SealedBoxRecord; initializedFallback: boolean } {
  const existing = db.getState().ch1.activeSealedBox;
  if (existing) {
    return { box: existing, initializedFallback: false };
  }
  const fallback = commitSealedBox({
    boxId: FALLBACK_CH1_BOX_ID,
    seed,
    halfLifeSec: T_HALF_DEFAULT,
    durationSec: T_HALF_DEFAULT,
    prediction: 'undecided',
  });
  const { record } = db.recordCh1BoxOpen({
    boxId: fallback.boxId,
    seed: fallback.seed,
    halfLifeSec: fallback.halfLifeSec,
    durationSec: fallback.durationSec,
    decayProbability: fallback.decayProbability,
    prediction: fallback.prediction,
    decayed: fallback.decayed,
    outcome: fallback.outcome,
    sealedAtIso: fallback.sealedAtIso,
    openedAtIso: fallback.openedAtIso,
  });
  return { box: record, initializedFallback: true };
}
