// Core engine, UI, narration, audio, graphics, and QA debug interface contracts.
// Mirrors UX Architecture Spec §B.2–B.6 and provides both *Api and un-suffixed aliases.

import type { Box3, Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type {
  CatOutcome,
  Ch2BranchId,
  Ch2Perspective,
  Ch3BasisId,
  ChapterId,
  DoubleSlitScenarioId,
  EpistemicBadge,
  EpistemicKind,
  GraphicsPreset,
  ResultsDb,
  ResultsSummary,
  SaveState,
  ScientificReference,
  SettingsState,
} from '../physics/resultsDb';

export type Vec3Tuple = [number, number, number];

// ── Notebook & Live SVG Diagram Contracts ─────────────────────────────────
export interface NotebookReading {
  id: string;
  label: string;
  value: string;
  unit?: string;
  tone?: 'neutral' | 'warm' | 'alive' | 'dead' | 'slate' | 'amber';
  mono?: boolean;
}

export interface NotebookDiscovery {
  id: string;
  label: string;
  unlocked: boolean;
  category?: EpistemicKind;
  detail?: string;
}

export interface NotebookEquation {
  id: string;
  label: string;
  /** Offline-safe plain Unicode mathematical expression (zero CDN MathJax). */
  expression: string;
  plainMeaning: string;
  optional: boolean;
}

export interface GoDeeperSection {
  id: string;
  heading: string;
  body: string;
  badge?: EpistemicKind;
  equation?: string;
}

export interface NotebookAction {
  id: string;
  label: string;
  variant: 'primary' | 'secondary' | 'subtle';
  disabled?: boolean;
  onClick: () => void;
}

export type NotebookDiagramData =
  | { kind: 'none' }
  | {
      kind: 'intro-map';
      completed: ChapterId[];
      ch1Outcome: CatOutcome | null;
      registered?: ChapterId[];
    }
  | {
      kind: 'decay-curve';
      halfLifeSec: number;
      currentTimeSec: number;
      maxTimeSec: number;
      decayProb: number;
      sealed: boolean;
      outcome: CatOutcome | null;
    }
  | {
      kind: 'branch-tree';
      weightAlive: number;
      weightDead: number;
      revealed: boolean;
      activePerspective: Ch2Perspective;
      viewedBranches: Ch2BranchId[];
    }
  | {
      kind: 'bloch-born';
      blochX: number;
      blochY: number;
      blochZ: number;
      basis: Ch3BasisId;
      gammaRad: number;
      labelPlus: string;
      labelMinus: string;
      probPlus: number;
      probMinus: number;
      empiricalPlus: number;
      empiricalTotal: number;
      collapsedOutcome: 0 | 1 | null;
    }
  | {
      kind: 'double-slit-pdf';
      scenario: DoubleSlitScenarioId;
      theoreticalPdf: number[];
      histogramCounts: number[];
      distinguishabilityD: number;
      visibilityV: number;
      totalHits: number;
      monitorOn: boolean;
    }
  | {
      kind: 'cat-revisit';
      outcome: CatOutcome;
      decayProb: number;
      lens: 'copenhagen' | 'many-worlds';
    };

export interface NotebookState {
  chapterId: ChapterId;
  chapterNumber: '00' | '01' | '02' | '03' | '04';
  title: string;
  subtitle?: string;
  era: string;
  badge: EpistemicBadge;
  secondaryBadges?: EpistemicBadge[];
  objective: string;
  stepProgress?: { current: number; total: number; label: string };
  explanation: string;
  diagram: NotebookDiagramData;
  readings: NotebookReading[];
  discoveries: NotebookDiscovery[];
  equations: NotebookEquation[];
  reflectionQuestion: string;
  goDeeper: GoDeeperSection[];
  references: ScientificReference[];
  disclaimerBanner?: {
    kind: 'thought-experiment' | 'interpretation' | 'visualization' | 'no-consciousness';
    text: string;
  };
  actions?: NotebookAction[];
}

// ── 3D Scene, Interactables, Stations & Chapter Lifecycle ─────────────────
export interface StationDefinition {
  id: string;
  label: string;
  position: Vec3Tuple;
  lookAt: Vec3Tuple;
  fov?: number;
  hint?: string;
}

export interface InteractPayload {
  source: 'pointer' | 'reticle' | 'keyboard' | 'touch' | 'quick-ui' | 'debug';
  worldPoint?: Vector3;
}

export interface Interactable {
  /** Deterministic 3D object ID, prefixed `obj-` to avoid colliding with DOM IDs. */
  id: string;
  mesh: Object3D;
  label: string;
  actionHint: string;
  onInteract: (payload?: InteractPayload) => void;
  enabled: boolean;
  highlightTarget?: Object3D | Object3D[];
  focusPoint?: Vector3;
  maxDistance?: number;
  disabledHint?: string;
  stationId?: string;
  completed?: boolean;
}

export interface ExperimentStep {
  index: number;
  id: string;
  title: string;
  objective: string;
  completed: boolean;
}

export interface RoomBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  eyeHeight: number;
  obstacles: Box3[];
}

// ── Narration & Dialogue Contracts ────────────────────────────────────────
export type DialoguePriority = 'ambient' | 'normal' | 'outcome' | 'critical';
export type DialogueDedupScope = 'global' | 'chapter' | 'trial' | 'never';

export interface DialogueEvent {
  /** Deterministic unique ID, e.g. `ch1.hesitate_open`. */
  id: string;
  chapterId: ChapterId;
  /** Human-readable trigger key matching UX spec §F. */
  trigger: string;
  speaker: string;
  /** Spoken TTS text and subtitle text. */
  text: string;
  priority: DialoguePriority;
  dedupScope: DialogueDedupScope;
  preemptAmbient?: boolean;
  delayMs?: number;
  minDurationMs?: number;
  /** Optional cooldown in milliseconds (primarily for `never`-scoped repeatable lines). */
  cooldownMs?: number;
  epistemicTag?: EpistemicKind;
  onStart?: () => void;
  onEnd?: () => void;
}

export interface NarrationSnapshot {
  status: 'idle' | 'speaking' | 'paused' | 'muted-subtitle';
  mode: 'web-speech' | 'timed-fallback';
  activeEvent: DialogueEvent | null;
  lastEvent: DialogueEvent | null;
  progress: number; // [0, 1]
  queueLength: number;
  muted: boolean;
  rate: number; // [0.75, 1.5]
  volume: number; // [0, 1]
  voiceUri: string | null;
  voiceCount: number;
  subtitlesEnabled: boolean;
  playedIdsCount: number;
}

export interface NarrationManagerApi {
  registerBank(events: DialogueEvent[]): void;
  enqueue(event: DialogueEvent, opts?: { bypassDedup?: boolean }): boolean;
  trigger(
    dialogueId: string,
    opts?: { bypassDedup?: boolean; delayMs?: number; overrideText?: string },
  ): boolean;
  pause(): void;
  resume(): void;
  togglePause(): void;
  replayLast(): boolean;
  skipCurrent(): void;
  clearQueue(stopActive?: boolean): void;
  resetDedup(scope: 'global' | 'chapter' | 'trial' | 'all', key?: string): void;
  setMuted(muted: boolean): void;
  setRate(rate: number): void;
  setVolume(volume: number): void;
  setVoice(voiceUri: string | null): void;
  setSubtitlesEnabled(enabled: boolean): void;
  getAvailableVoices(): SpeechSynthesisVoice[];
  getState(): NarrationSnapshot;
  subscribe(listener: (snapshot: NarrationSnapshot) => void): () => void;
  tick(dtMs: number): void;
  dispose(): void;
}

export type NarrationManager = NarrationManagerApi;

// ── Supporting Core Subsystem APIs ────────────────────────────────────────
export interface SaveStoreApi {
  load(): SaveState;
  save(state?: SaveState): void;
  flush(): void;
  getDb(): ResultsDb;
  subscribe(listener: (state: SaveState) => void): () => void;
  isMemoryOnly(): boolean;
  clear(preserveSettings?: boolean): SaveState;
}

export type SaveStore = SaveStoreApi;

export type AmbienceProfile = 'none' | 'study-rain' | 'lab-vintage' | 'cleanroom-hvac';

export interface AudioManagerApi {
  unlock(): Promise<void>;
  setMasterVolume(v: number): void;
  setSfxVolume(v: number): void;
  setSfxMuted(m: boolean): void;
  setAmbience(profile: AmbienceProfile): void;
  setClockRate(multiplier: number): void;
  playClockTick(pan?: number): void;
  playGeigerClick(intensity?: number, pan?: number): void;
  playSwitchClack(heavy?: boolean): void;
  playLidCreak(opening: boolean): void;
  playPageTurn(): void;
  playGlassClink(): void;
  playCableLatch(): void;
  playElectronPing(normX: number): void;
  playLampFlicker(): void;
  playBranchReveal(): void;
  dispose(): void;
}

export type AudioManager = AudioManagerApi;

export type EffectiveQuality = Exclude<GraphicsPreset, 'auto'>;

export interface GraphicsQualityConfig {
  quality: EffectiveQuality;
  pixelRatioCap: number;
  shadowMapSize: 0 | 1024 | 2048;
  shadowsEnabled: boolean;
  shadowType: 'none' | 'pcf' | 'pcf-soft';
  dustParticleScale: number;
  dustCount: number;
  rainDropsEnabled: boolean;
  pmremEnabled: boolean;
  volumetricShaftsEnabled: boolean;
  chartThrottleMs: number;
}

export interface GraphicsStats {
  fps: number;
  avgFrameMs: number;
  drawCalls: number;
  triangles: number;
  pixelRatio: number;
}

export interface GraphicsManagerApi {
  getConfiguredPreset(): GraphicsPreset;
  getEffectiveQuality(): EffectiveQuality;
  getQualityConfig(): GraphicsQualityConfig;
  setPreset(preset: GraphicsPreset): void;
  attachRenderer(renderer: WebGLRenderer): void;
  sampleFrame(dtSec: number): void;
  getStats(): GraphicsStats;
  getShadowMapSize(): 0 | 1024 | 2048;
  getDustParticleScale(): number;
  getChartThrottleMs(): number;
  onQualityChange(cb: (effective: EffectiveQuality) => void): () => void;
  dispose(): void;
}

export type GraphicsManager = GraphicsManagerApi;

export interface FirstPersonControllerApi {
  setBounds(bounds: RoomBounds): void;
  setStations(stations: StationDefinition[]): void;
  goToStation(stationId: string, instant?: boolean): boolean;
  nextStation(): void;
  prevStation(): void;
  getActiveStationId(): string | null;
  setCameraPose(
    pos: Vec3Tuple,
    target: { lookAt: Vec3Tuple } | { yaw: number; pitch: number },
    instant?: boolean,
  ): void;
  getCameraPose(): { position: Vec3Tuple; yaw: number; pitch: number; fov: number };
  setSeatedMode(seated: boolean): void;
  setTouchMoveInput(x: number, y: number): void;
  applyLookDelta(dx: number, dy: number): void;
  update(dt: number): void;
  dispose(): void;
}

export interface InteractionManagerApi {
  setInteractables(items: Interactable[]): void;
  getHovered(): Interactable | null;
  triggerHovered(): boolean;
  triggerById(id: string, source?: InteractPayload['source']): { ok: boolean; reason?: string };
  list(): Interactable[];
  update(dt: number): void;
  dispose(): void;
}

export interface ChapterContext {
  scene: Scene;
  camera: PerspectiveCamera;
  resultsDb: ResultsDb;
  saveStore: SaveStoreApi;
  narration: NarrationManagerApi;
  audio: AudioManagerApi;
  graphics: GraphicsManagerApi;
  controller: FirstPersonControllerApi;
  interaction: InteractionManagerApi;
  updateNotebook: (state: NotebookState) => void;
  setQuickControls: (el: HTMLElement | null) => void;
  navigateToChapter: (
    target: ChapterId,
    opts?: { openComparison?: boolean; revisitCat?: boolean },
  ) => Promise<void>;
  openComparisonModal: (initialTab?: 'matrix' | 'cat' | 'empirical') => void;
  showToast: (message: string, tone?: 'info' | 'warm' | 'warn') => void;
  scheduleTimer: (fn: () => void, ms: number) => () => void;
  getEffectiveQuality: () => EffectiveQuality;
  getSettings: () => SettingsState;
  getRegisteredChapters: () => ChapterId[];
  launchOptions?: { openComparison?: boolean; revisitCat?: boolean };
}

export interface ChapterModule {
  id: ChapterId;
  mount: (ctx: ChapterContext) => Promise<void> | void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
  getStations: () => StationDefinition[];
  getInteractiveObjects: () => Interactable[];
  setDebugState?: (patch: Record<string, unknown>) => void;
  getPhysicsSnapshot?: () => Record<string, unknown>;
  getRoomBounds?: () => RoomBounds;
}

export interface ChapterFactory {
  id: ChapterId;
  title: string;
  load: () => Promise<{ default: () => ChapterModule } | { createChapter: () => ChapterModule }>;
}

// ── QA / Debug Handle (window.__TOO_DEBUG__) ──────────────────────────────
export interface DebugInteractableInfo {
  id: string;
  label: string;
  actionHint: string;
  enabled: boolean;
  completed: boolean;
  stationId: string | null;
}

export interface FpsSampleResult {
  avgFps: number;
  minFps: number;
  maxFps: number;
  p95FrameMs: number;
  samples: number;
}

export interface DebugSnapshot {
  version: string;
  chapter: ChapterId;
  activeStationId: string | null;
  seatedMode: boolean;
  notebookCollapsed: boolean;
  effectiveQuality: EffectiveQuality;
  configuredPreset: GraphicsPreset;
  camera: { position: Vec3Tuple; yaw: number; pitch: number; fov: number };
  renderer: { fps: number; drawCalls: number; triangles: number; pixelRatio: number };
  narration: NarrationSnapshot;
  physics: Record<string, unknown>;
  saveSummary: ResultsSummary;
  interactablesCount: number;
}

export interface TooDebugHandle {
  version: string;
  getState(): DebugSnapshot;
  getCurrentChapter(): ChapterId;
  goToChapter(id: ChapterId, opts?: { instant?: boolean }): Promise<void>;
  getCameraPose(): { position: Vec3Tuple; yaw: number; pitch: number; fov: number };
  setCameraPose(pos: Vec3Tuple, target: { lookAt: Vec3Tuple } | { yaw: number; pitch: number }): void;
  getStations(): StationDefinition[];
  goToStation(stationId: string, instant?: boolean): boolean;
  listInteractables(): DebugInteractableInfo[];
  triggerInteractable(id: string): { ok: boolean; reason?: string };
  getPhysicsState(): Record<string, unknown>;
  setChapterDebugState(patch: Record<string, unknown>): void;
  getFpsSample(frames?: number): Promise<FpsSampleResult>;
  getNarrationState(): NarrationSnapshot;
  getSaveSnapshot(): SaveState;
  resetSave(): void;
  getWebglInfo(): { renderer: string; maxTextureSize: number; pixelRatio: number; contextLost: boolean };
}

export type TooDebugApi = TooDebugHandle;

declare global {
  interface Window {
    __TOO_DEBUG__?: TooDebugHandle;
  }
}
