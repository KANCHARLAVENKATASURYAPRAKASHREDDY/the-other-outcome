// Epistemological taxonomy (exact Section 10 labels), Copenhagen vs. Many-Worlds
// comparison matrix, historical Copenhagen variants, and mandatory guardrails.
// Pure domain module: ZERO imports from Three.js, DOM, or UI layers.

import type {
  Ch2BranchId,
  EpistemicBadge,
  EpistemicKind,
  EpistemologicalLabel,
  InterpretationRow,
  SealedBoxRecord,
} from './types';

export const EPISTEMIC_LABELS: Readonly<Record<EpistemicKind, EpistemologicalLabel>> = Object.freeze({
  'established-phenomenon': 'Experimentally Established Phenomenon',
  'mathematical-prediction': 'Mathematical Prediction',
  'thought-experiment': 'Thought Experiment',
  interpretation: 'Interpretation',
  'educational-visualization': 'Educational Visualization',
  'open-question': 'Unresolved Scientific Question',
});

export function getEpistemicBadge(kind: EpistemicKind, note?: string): EpistemicBadge {
  return {
    kind,
    label: EPISTEMIC_LABELS[kind],
    ...(note ? { note } : {}),
  };
}

/** Exact verbatim ending reflection required by Ch 02 (ORIGINAL_REQUEST.md §7). */
export const CH2_ENDING_QUESTION =
  'If every version of you remembers only one outcome, how could you ever know that another version exists?';

export const CH1_THOUGHT_EXPERIMENT_DISCLAIMER =
  'Schrödinger proposed this in 1935 as a thought experiment — a critique of naive quantum extrapolation — never performed on a real cat.';

export const CH2_MANDATORY_DISCLAIMERS = Object.freeze({
  interpretation:
    'Many-Worlds is an interpretation of quantum mechanics, not an experimentally confirmed fact about parallel universes.',
  noChoiceSplitting:
    'Human decisions do not magically create universes; effective branching in this formulation arises from physical entangling interactions and decoherence.',
  noCommunication:
    'Branches are effectively decoupled by decoherence. No physical travel, signaling, or communication between branches is possible.',
  educationalVisualization:
    'This dual-laboratory view and Branch A / Branch B replay are strictly educational gameplay visualizations. Real decoherence is a continuous, approximate process rather than two neat clones, and no observer inside either branch can step across.',
  bornRuleCaveat:
    'In a deterministic universal wavefunction, deriving why observers assign Born-rule weights |α|² remains an active, debated foundational question without universal consensus.',
});

export const CH3_NO_CONSCIOUSNESS_DISCLAIMER =
  'Macroscopic irreversible registration by a physical apparatus produces a measurement record. Human consciousness and eyesight are NOT required for quantum measurement.';

export interface HistoricalCopenhagenVariant {
  id: 'bohr' | 'heisenberg' | 'von-neumann';
  thinker: string;
  era: string;
  summary: string;
  caution?: string;
}

export const HISTORICAL_COPENHAGEN_VARIANTS: ReadonlyArray<HistoricalCopenhagenVariant> = Object.freeze([
  {
    id: 'bohr',
    thinker: 'Niels Bohr — Complementarity',
    era: '1927–1935',
    summary:
      'Experimental arrangements must be described in ordinary classical language to communicate unambiguous records. Mutually exclusive setups reveal complementary aspects (such as Z vs X basis, or path vs interference), without invoking consciousness or a literal dynamical implosion of a physical wave.',
  },
  {
    id: 'heisenberg',
    thinker: 'Werner Heisenberg — Potentia & Actualization',
    era: '1927–1958',
    summary:
      'In Physics and Philosophy (1958), described quantum probability waves as a quantitative version of Aristotelian potentia (objective tendencies), with measurement registering an actualized event and discontinuously updating the mathematical description.',
  },
  {
    id: 'von-neumann',
    thinker: 'John von Neumann & Textbook Projection Postulate',
    era: '1932 / 1955',
    summary:
      'Formalized the split between continuous unitary evolution (Process 2) and discontinuous state projection (Process 1), showing that the boundary ("Heisenberg cut") between quantum system and classical apparatus can be shifted mathematically.',
    caution:
      'Historical caution: modern scholarship (e.g. Laudisa 2025, arXiv:2508.15871) stresses that attributing a literal "human consciousness causes collapse" doctrine to von Neumann is a persistent myth/misreading.',
  },
]);

export const COMPARISON_ROWS: ReadonlyArray<InterpretationRow> = Object.freeze([
  {
    id: 'wavefunction',
    aspect: 'Wavefunction Ontology',
    copenhagen:
      'Varies across variants: an epistemic/predictive tool (Bohr/Heisenberg) or a real state undergoing collapse (textbook von Neumann view). Not treated as containing co-existing macroscopic worlds.',
    manyWorlds:
      'Fundamental physical entity: the universal wavefunction |Ψ⟩ describes all reality objectively, including detectors and observers.',
    epistemicKind: 'interpretation',
  },
  {
    id: 'measurement',
    aspect: 'Measurement Process',
    copenhagen:
      'Special process: interaction with a macroscopic measuring apparatus yields one definite outcome (modeled in textbooks by the non-unitary projection postulate / "collapse").',
    manyWorlds:
      'Ordinary unitary physical interaction: entangles system, apparatus, and environment; decoherence suppresses interference between branches without collapse.',
    epistemicKind: 'interpretation',
    sharedPredictionNote: 'Environmental decoherence itself is an experimentally established phenomenon and mathematical prediction.',
  },
  {
    id: 'observer',
    aspect: 'Role of the Observer',
    copenhagen:
      'Reports experimental conditions and definite apparatus records in classical language. Human consciousness and eyesight are NOT required.',
    manyWorlds:
      'Physical quantum subsystem inside the universal state; after decoherence, each branch\'s observer state is correlated with only one outcome.',
    epistemicKind: 'interpretation',
  },
  {
    id: 'probability',
    aspect: 'Probability & Born Rule',
    copenhagen:
      'Postulated via the Born rule (P = |⟨m_k|ψ⟩|²) as intrinsic quantum indeterminism for individual outcomes.',
    manyWorlds:
      'All outcomes occur across branches; Born weights |α|² match observed frequencies, yet deriving why rational agents assign Born probabilities in a deterministic multiverse remains actively debated.',
    epistemicKind: 'open-question',
    sharedPredictionNote: 'Observed Born-rule frequencies are an experimentally established phenomenon.',
  },
  {
    id: 'cat',
    aspect: "Schrödinger's Cat Verdict",
    copenhagen:
      'Never both alive and dead classically: Bohr holds properties are undefined independently of the apparatus; textbook collapse yields one definite outcome (alive OR dead) upon irreversible amplification, though the exact boundary is unspecified.',
    manyWorlds:
      'Universal state retains both decohered terms (α|alive, obs_alive⟩ + β|dead, obs_dead⟩). Each branch experiences one definite cat and remembers only its own outcome.',
    epistemicKind: 'thought-experiment',
  },
  {
    id: 'empirical',
    aspect: 'Empirical Equivalence',
    copenhagen:
      'Predicts the exact same laboratory statistics (Born rule, double-slit fringes, repeat measurements) as standard Everettian QM for all currently feasible macroscopic experiments.',
    manyWorlds:
      'Makes the exact same statistical predictions as textbook QM; hypothetical reversible-observer tests lie far beyond current experimental reach for macroscopic observers.',
    epistemicKind: 'established-phenomenon',
    sharedPredictionNote: 'Practical testability distinguishing collapse from no-collapse for macroscopic observers remains an unresolved scientific question.',
  },
  {
    id: 'open-questions',
    aspect: 'Key Open Questions',
    copenhagen:
      'The Heisenberg cut / measurement problem: precisely where, when, and by what physical criterion does unitary evolution give way to definite collapse?',
    manyWorlds:
      'Probability & preferred basis: can the Born rule be derived without circularity, and does emergent ontology from decoherence suffice to define definite "worlds" cleanly?',
    epistemicKind: 'open-question',
  },
]);

export interface ManyWorldsBranchModel {
  branchId: Ch2BranchId;
  outcome: 'alive' | 'dead';
  label: string;
  atomStateLabel: string;
  detectorStateLabel: string;
  observerMemoryLabel: string;
  weight: number;
  amplitudeMagnitude: number;
  isPlayersRecordedBranch: boolean;
}

export interface ManyWorldsPresentation {
  sourceBoxId: string;
  durationSec: number;
  halfLifeSec: number;
  branches: readonly [ManyWorldsBranchModel, ManyWorldsBranchModel];
  disclaimers: typeof CH2_MANDATORY_DISCLAIMERS;
  endingQuestion: string;
  /** Always false: cross-branch travel or signaling is physically impossible in Everettian QM. */
  crossBranchCommunicationAllowed: false;
  isEducationalVisualization: true;
}

/** Construct a read-only Everettian branch presentation synchronized to a recorded Ch 01 box. */
export function buildManyWorldsPresentation(box: SealedBoxRecord): ManyWorldsPresentation {
  const weightDead = Math.max(0, Math.min(1, box.decayProbability));
  const weightAlive = Math.max(0, Math.min(1, 1 - weightDead));

  const branchA: ManyWorldsBranchModel = {
    branchId: 'A',
    outcome: 'alive',
    label: 'Branch A — Alive',
    atomStateLabel: '|undecayed⟩',
    detectorStateLabel: '|quiet⟩',
    observerMemoryLabel: 'Notebook records ALIVE only',
    weight: weightAlive,
    amplitudeMagnitude: Math.sqrt(weightAlive),
    isPlayersRecordedBranch: box.outcome === 'alive',
  };

  const branchB: ManyWorldsBranchModel = {
    branchId: 'B',
    outcome: 'dead',
    label: 'Branch B — Dead',
    atomStateLabel: '|decayed⟩',
    detectorStateLabel: '|triggered⟩',
    observerMemoryLabel: 'Notebook records DEAD only',
    weight: weightDead,
    amplitudeMagnitude: Math.sqrt(weightDead),
    isPlayersRecordedBranch: box.outcome === 'dead',
  };

  return {
    sourceBoxId: box.boxId,
    durationSec: box.durationSec,
    halfLifeSec: box.halfLifeSec,
    branches: [branchA, branchB],
    disclaimers: CH2_MANDATORY_DISCLAIMERS,
    endingQuestion: CH2_ENDING_QUESTION,
    crossBranchCommunicationAllowed: false,
    isEducationalVisualization: true,
  };
}
