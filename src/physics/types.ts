// Pure domain & persistence types for THE OTHER OUTCOME.
// STRICT BOUNDARY: ZERO imports from Three.js, DOM, window, document, src/core, src/ui, or src/chapters.

export type ChapterId = 'intro' | 'ch1' | 'ch2' | 'ch3' | 'ch4';

export type EpistemicKind =
  | 'established-phenomenon'
  | 'mathematical-prediction'
  | 'thought-experiment'
  | 'interpretation'
  | 'educational-visualization'
  | 'open-question';

export type EpistemologicalLabel =
  | 'Experimentally Established Phenomenon'
  | 'Mathematical Prediction'
  | 'Thought Experiment'
  | 'Interpretation'
  | 'Educational Visualization'
  | 'Unresolved Scientific Question';

export interface EpistemicBadge {
  kind: EpistemicKind;
  label: EpistemologicalLabel;
  note?: string;
}

export interface ScientificReference {
  id: string;
  authors: string;
  year: string;
  title: string;
  publication: string;
  type: 'primary' | 'textbook' | 'review' | 'encyclopedia';
  note: string;
  /** Optional informational citation URL — NEVER auto-fetched at runtime. */
  url?: string;
}

export interface InterpretationRow {
  id:
    | 'wavefunction'
    | 'measurement'
    | 'observer'
    | 'probability'
    | 'cat'
    | 'empirical'
    | 'open-questions';
  aspect: string;
  copenhagen: string;
  manyWorlds: string;
  epistemicKind: EpistemicKind;
  sharedPredictionNote?: string;
}

// ── Ch 01: Schrödinger's Cat ──────────────────────────────────────────────
export type PredictionChoice = 'alive' | 'dead' | 'undecided';
export type CatOutcome = 'alive' | 'dead';

export interface SealedBoxRecord {
  /** Unique identifier for this physical run (e.g., `box-1935-<seedhex>`). */
  boxId: string;
  /** Unsigned 32-bit seed used with mulberry32 to commit the single outcome. */
  seed: number;
  halfLifeSec: number;
  durationSec: number;
  /** P(decayed) = 1 - 2^(-durationSec / halfLifeSec), strictly in [0, 1]. */
  decayProbability: number;
  prediction: PredictionChoice;
  decayed: boolean;
  outcome: CatOutcome;
  /** True once opened (outcome can never change when reopening this box). */
  locked: true;
  sealedAtIso: string;
  openedAtIso: string;
  /** Incremented every time the player reopens THIS same box. */
  openedCount: number;
}

export interface Ch1TrialRecord extends SealedBoxRecord {
  predictionMatched: boolean | null; // null when prediction === 'undecided'
}

export interface Ch1SaveState {
  /** The most recent immutable sealed box shared with Ch 02 & Ch 03 revisit. */
  activeSealedBox: SealedBoxRecord | null;
  /** Chronological history of all completed runs (newest last). */
  trials: Ch1TrialRecord[];
  /** Draft configuration before sealing/opening the next box. */
  pendingConfig: {
    halfLifeSec: number;
    durationSec: number;
    prediction: PredictionChoice;
    stepReached: number;
  };
}

// ── Ch 02: Many-Worlds ────────────────────────────────────────────────────
export type Ch2BranchId = 'A' | 'B'; // A = alive (warm amber), B = dead (cool slate)
export type Ch2Perspective = 'hub' | Ch2BranchId;

export interface Ch2SaveState {
  sourceBoxId: string | null;
  initialObservedOutcome: CatOutcome | null;
  branchRevealed: boolean;
  viewedBranches: Ch2BranchId[];
  activePerspective: Ch2Perspective;
  branchWeights: { alive: number; dead: number } | null;
  completedReflection: boolean;
  lastVisitedIso: string | null;
}

// ── Ch 03: Copenhagen ─────────────────────────────────────────────────────
export type Ch3BasisId = 'Z' | 'X' | 'Y' | 'gamma';
export type Ch3OutcomeLabel = '0' | '1' | '+' | '-' | '+i' | '-i' | 'gamma+' | 'gamma-';

export interface Ch3PreparedState {
  preset: 'zero' | 'plus' | 'custom';
  thetaRad: number; // [0, Math.PI]
  phiRad: number;   // [0, 2*Math.PI)
}

export interface Ch3TrialRecord {
  trialId: string;
  timestampIso: string;
  preparedThetaRad: number;
  preparedPhiRad: number;
  basis: Ch3BasisId;
  gammaRad: number;
  /** Born rule probabilities [P(outcome0), P(outcome1)] immediately before measurement. */
  probPlus: number;
  probMinus: number;
  outcomeIndex: 0 | 1;
  outcomeLabel: Ch3OutcomeLabel;
  isRepeatSameBasis: boolean;
  previousTrialId: string | null;
  seed: number;
}

export interface Ch3BasisComparison {
  id: string;
  basisA: Ch3BasisId;
  basisB: Ch3BasisId;
  trialsA: number;
  trialsB: number;
  empiricalFracA0: number;
  empiricalFracB0: number;
  theoreticalFracA0: number;
  theoreticalFracB0: number;
  recordedAtIso: string;
}

export interface Ch3SaveState {
  lastPreparedState: Ch3PreparedState;
  lastBasis: Ch3BasisId;
  lastGammaRad: number;
  trials: Ch3TrialRecord[];
  basisComparisons: Ch3BasisComparison[];
  revisitedCh1BoxId: string | null;
  comparisonModalOpened: boolean;
}

// ── Ch 04: Double-Slit ────────────────────────────────────────────────────
export type DoubleSlitScenarioId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type EmissionRateMultiplier = 1 | 10 | 50 | 250;

export interface Ch4ScenarioSnapshot {
  scenarioId: DoubleSlitScenarioId;
  slitLeftOpen: boolean;
  slitRightOpen: boolean;
  detectorConnected: boolean;
  monitorOn: boolean;
  /** Path distinguishability D in [0, 1]. */
  distinguishabilityD: number;
  /** Fringe visibility V = sqrt(1 - D^2) in [0, 1]. */
  visibilityV: number;
  emissionRate: EmissionRateMultiplier;
  totalHits: number;
  leftSlitRecorded: number;
  rightSlitRecorded: number;
  /** 256 normalized/integer screen histogram bin counts for faithful restore. */
  binCounts: number[];
  /** Scenario-specific insight proof flags. */
  recordedWithoutWatchingConfirmed: boolean;
  watchingWithoutDetectionConfirmed: boolean;
  updatedAtIso: string;
}

export interface Ch4SaveState {
  activeScenario: DoubleSlitScenarioId;
  scenarios: Partial<Record<DoubleSlitScenarioId, Ch4ScenarioSnapshot>>;
  completedScenarios: DoubleSlitScenarioId[];
  totalElectronsFired: number;
}

// ── Settings & UI State ───────────────────────────────────────────────────
export type GraphicsPreset = 'low' | 'medium' | 'high' | 'auto';
export type TouchControlsMode = 'auto' | 'always' | 'hidden';

export interface SettingsState {
  graphicsPreset: GraphicsPreset;
  masterVolume: number;      // [0, 1]
  sfxVolume: number;         // [0, 1]
  sfxMuted: boolean;
  narrationVolume: number;   // [0, 1]
  narrationMuted: boolean;
  narrationRate: number;     // [0.75, 1.5]
  narrationVoiceUri: string | null;
  subtitlesEnabled: boolean;
  seatedMode: boolean;
  headBobEnabled: boolean;
  reducedMotion: boolean;
  touchControlsMode: TouchControlsMode;
  invertLookY: boolean;
  mouseSensitivity: number;  // [0.4, 2.0]
}

export interface UiSaveState {
  notebookCollapsed: boolean;
  goDeeperOpenByChapter: Partial<Record<ChapterId, boolean>>;
  referencesOpenByChapter: Partial<Record<ChapterId, boolean>>;
  equationsVisibleByChapter: Partial<Record<ChapterId, boolean>>;
  lastChapter: ChapterId;
  visitedChapters: ChapterId[];
  completedChapters: ChapterId[];
}

export const SAVE_SCHEMA_VERSION = 1 as const;

export interface SaveState {
  schemaVersion: typeof SAVE_SCHEMA_VERSION;
  updatedAtIso: string;
  ch1: Ch1SaveState;
  ch2: Ch2SaveState;
  ch3: Ch3SaveState;
  ch4: Ch4SaveState;
  settings: SettingsState;
  ui: UiSaveState;
  /** Dialogue IDs with dedupScope === 'global' already heard. */
  globalPlayedDialogueIds: string[];
}

export interface ResultsSummary {
  ch1Outcome: CatOutcome | null;
  ch1TrialsCount: number;
  ch2BranchesViewed: Ch2BranchId[];
  ch3TrialsCount: number;
  ch4CompletedScenarios: DoubleSlitScenarioId[];
  ch4TotalElectrons: number;
  completedChapters: ChapterId[];
}

/** Pure in-memory/serializable ledger interface (implemented in src/physics/resultsDb.ts). */
export interface ResultsDb {
  getState(): SaveState;
  getDefaultState(): SaveState;
  migrate(raw: unknown): SaveState;
  recordCh1BoxOpen(record: Omit<SealedBoxRecord, 'locked' | 'openedCount'>): {
    record: SealedBoxRecord;
    wasAlreadyOpen: boolean;
  };
  reopenCh1Box(): SealedBoxRecord | null;
  updateCh1PendingConfig(patch: Partial<Ch1SaveState['pendingConfig']>): void;
  setCh2State(patch: Partial<Ch2SaveState>): Ch2SaveState;
  markCh2BranchViewed(branch: Ch2BranchId): Ch2SaveState;
  recordCh3Trial(trial: Ch3TrialRecord): Ch3SaveState;
  recordCh3BasisComparison(comp: Ch3BasisComparison): Ch3SaveState;
  setCh3Preferences(
    patch: Partial<
      Pick<
        Ch3SaveState,
        'lastPreparedState' | 'lastBasis' | 'lastGammaRad' | 'revisitedCh1BoxId' | 'comparisonModalOpened'
      >
    >,
  ): void;
  saveCh4ScenarioSnapshot(snapshot: Ch4ScenarioSnapshot): Ch4SaveState;
  resetCh4Scenario(scenarioId: DoubleSlitScenarioId): Ch4SaveState;
  markChapterVisited(id: ChapterId): void;
  markChapterCompleted(id: ChapterId): void;
  updateSettings(patch: Partial<SettingsState>): SettingsState;
  updateUi(patch: Partial<UiSaveState>): UiSaveState;
  markGlobalDialoguePlayed(dialogueId: string): void;
  getSummary(): ResultsSummary;
  exportJson(): string;
  importJson(json: string): SaveState;
  resetAll(preserveSettings?: boolean): SaveState;
}
