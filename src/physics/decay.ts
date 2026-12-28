// Exact exponential radioactive decay & deterministic sealed-box PRNG.
// Pure math module: ZERO imports from Three.js, DOM, or UI layers.

import type { CatOutcome, PredictionChoice, SealedBoxRecord } from './types';

/** Accelerated gameplay half-life (seconds). Historical 1935 paper used 1 hour; dimensionless ratio t/T_1/2 is identical. */
export const T_HALF_DEFAULT = 60;
export const DEFAULT_HALF_LIFE_S = T_HALF_DEFAULT;
export const MIN_DURATION_S = 0;
export const MAX_DURATION_S = 180;

function assertValidHalfLife(halfLifeSec: number): void {
  if (!Number.isFinite(halfLifeSec) || halfLifeSec <= 0) {
    throw new RangeError(`halfLifeSec must be a finite number > 0; received ${halfLifeSec}`);
  }
}

function assertValidDuration(durationSec: number): void {
  if (!Number.isFinite(durationSec) || durationSec < 0) {
    throw new RangeError(`durationSec must be a finite number >= 0; received ${durationSec}`);
  }
}

function clampUnit(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/** Decay constant lambda = ln(2) / T_{1/2} (s^-1). */
export function decayConstant(halfLifeSec: number = T_HALF_DEFAULT): number {
  assertValidHalfLife(halfLifeSec);
  return Math.LN2 / halfLifeSec;
}

/** Mean lifetime tau = T_{1/2} / ln(2) (s). */
export function meanLifetime(halfLifeSec: number = T_HALF_DEFAULT): number {
  assertValidHalfLife(halfLifeSec);
  return halfLifeSec / Math.LN2;
}

/** Survival (undecayed) probability: exp(-lambda * t) = 2^(-t / T_{1/2}). */
export function survivalProbability(durationSec: number, halfLifeSec: number = T_HALF_DEFAULT): number {
  assertValidDuration(durationSec);
  assertValidHalfLife(halfLifeSec);
  if (durationSec === 0) return 1;
  return clampUnit(Math.exp(-Math.LN2 * (durationSec / halfLifeSec)));
}

/** Decay probability: 1 - exp(-lambda * t) = 1 - 2^(-t / T_{1/2}). */
export function decayProbability(durationSec: number, halfLifeSec: number = T_HALF_DEFAULT): number {
  assertValidDuration(durationSec);
  assertValidHalfLife(halfLifeSec);
  if (durationSec === 0) return 0;
  return clampUnit(-Math.expm1(-Math.LN2 * (durationSec / halfLifeSec)));
}

/** Conditional (Markovian memoryless) probability of decay during [t, t + dt] given survival at t. */
export function conditionalDecayProbability(intervalSec: number, halfLifeSec: number = T_HALF_DEFAULT): number {
  return decayProbability(intervalSec, halfLifeSec);
}

export interface DecayDistribution {
  halfLifeSec: number;
  durationSec: number;
  ratio: number;
  lambda: number;
  tau: number;
  pUndecayed: number;
  pDecayed: number;
}

export function computeDecayDistribution(
  durationSec: number,
  halfLifeSec: number = T_HALF_DEFAULT,
): DecayDistribution {
  const lambda = decayConstant(halfLifeSec);
  const tau = meanLifetime(halfLifeSec);
  const pUndecayed = survivalProbability(durationSec, halfLifeSec);
  const pDecayed = decayProbability(durationSec, halfLifeSec);
  return {
    halfLifeSec,
    durationSec,
    ratio: durationSec / halfLifeSec,
    lambda,
    tau,
    pUndecayed,
    pDecayed,
  };
}

export interface DecayCurvePoint {
  t: number;
  pUndecayed: number;
  pDecayed: number;
}

/** Sample survival & decay curves over [0, maxTimeSec] for live SVG plots. */
export function sampleDecayCurve(
  halfLifeSec: number = T_HALF_DEFAULT,
  maxTimeSec: number = MAX_DURATION_S,
  numPoints = 65,
): DecayCurvePoint[] {
  assertValidHalfLife(halfLifeSec);
  assertValidDuration(maxTimeSec);
  if (!Number.isInteger(numPoints) || numPoints < 2) {
    throw new RangeError(`numPoints must be an integer >= 2; received ${numPoints}`);
  }
  const points: DecayCurvePoint[] = [];
  for (let i = 0; i < numPoints; i += 1) {
    const t = (maxTimeSec * i) / (numPoints - 1);
    const pUndecayed = survivalProbability(t, halfLifeSec);
    points.push({
      t,
      pUndecayed,
      pDecayed: clampUnit(1 - pUndecayed),
    });
  }
  return points;
}

/** Canonical deterministic 32-bit PRNG returning IEEE-754 uniform float in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build deterministic human-readable box identifier from an unsigned 32-bit seed. */
export function makeBoxId(seed: number): string {
  return `box-1935-${(seed >>> 0).toString(16).padStart(8, '0')}`;
}

export interface SealedBoxParams {
  seed: number;
  durationSec: number;
  halfLifeSec?: number;
  prediction?: PredictionChoice;
  boxId?: string;
}

export interface SealedBoxEvaluation {
  boxId: string;
  seed: number;
  halfLifeSec: number;
  durationSec: number;
  decayProbability: number;
  roll: number;
  decayed: boolean;
  outcome: CatOutcome;
  prediction: PredictionChoice;
  predictionMatched: boolean | null;
}

/**
 * Deterministically evaluate a sealed box outcome using strict `roll < pDecayed`.
 * Strict `<` guarantees `t = 0` (`pDecayed === 0`) never decays even if `roll === 0`,
 * and `pDecayed === 1` always decays for `roll` in `[0, 1)`.
 */
export function evaluateSealedBox(params: SealedBoxParams): SealedBoxEvaluation {
  if (!Number.isFinite(params.seed)) {
    throw new RangeError(`seed must be a finite number; received ${params.seed}`);
  }
  const seed = params.seed >>> 0;
  const halfLifeSec = params.halfLifeSec ?? T_HALF_DEFAULT;
  const durationSec = params.durationSec;
  const pDec = decayProbability(durationSec, halfLifeSec);
  const prediction: PredictionChoice = params.prediction ?? 'undecided';

  const rng = mulberry32(seed);
  const roll = rng();
  const decayed = roll < pDec;
  const outcome: CatOutcome = decayed ? 'dead' : 'alive';
  const predictionMatched = prediction === 'undecided' ? null : prediction === outcome;

  return {
    boxId: params.boxId ?? makeBoxId(seed),
    seed,
    halfLifeSec,
    durationSec,
    decayProbability: pDec,
    roll,
    decayed,
    outcome,
    prediction,
    predictionMatched,
  };
}

/**
 * Create a newly committed immutable sealed-box record.
 * To reopen an existing box without re-rolling, pass it to `reopenSealedBox()`.
 */
export function commitSealedBox(
  params: SealedBoxParams & { sealedAtIso?: string; openedAtIso?: string },
): SealedBoxRecord {
  const evaluation = evaluateSealedBox(params);
  const nowIso = new Date().toISOString();
  const sealedAtIso = params.sealedAtIso ?? nowIso;
  const openedAtIso = params.openedAtIso ?? nowIso;

  return Object.freeze({
    boxId: evaluation.boxId,
    seed: evaluation.seed,
    halfLifeSec: evaluation.halfLifeSec,
    durationSec: evaluation.durationSec,
    decayProbability: evaluation.decayProbability,
    prediction: evaluation.prediction,
    decayed: evaluation.decayed,
    outcome: evaluation.outcome,
    locked: true as const,
    sealedAtIso,
    openedAtIso,
    openedCount: 1,
  });
}

/**
 * Reopen an ALREADY committed sealed box.
 * NEVER re-rolls the PRNG — preserves the exact stored outcome and increments `openedCount`.
 */
export function reopenSealedBox(existing: SealedBoxRecord): SealedBoxRecord {
  if (!existing.locked) {
    throw new Error(`Cannot reopen unlocked box ${existing.boxId}`);
  }
  return Object.freeze({
    ...existing,
    locked: true as const,
    openedCount: Math.max(1, existing.openedCount) + 1,
  });
}

/** Generate a fresh 32-bit unsigned seed for an explicit "Repeat Experiment" new trial. */
export function deriveNextTrialSeed(previousSeed: number, trialIndex: number): number {
  const rng = mulberry32(((previousSeed >>> 0) ^ Math.imul(trialIndex + 1, 0x9e3779b1)) >>> 0);
  return Math.floor(rng() * 0xffffffff) >>> 0;
}
