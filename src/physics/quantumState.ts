// Exact two-level quantum state (qubit), Bloch vector, Born rule, and Lüders projection collapse.
// Pure math module: ZERO imports from Three.js, DOM, or UI layers.

import type { Ch3BasisId, Ch3OutcomeLabel } from './types';

export interface Complex {
  readonly re: number;
  readonly im: number;
}

export interface QubitState {
  readonly alpha: Complex;
  readonly beta: Complex;
}

export interface BlochVector {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export type MeasurementBasis =
  | 'Z'
  | 'X'
  | 'Y'
  | { readonly kind: 'XZ'; readonly gamma: number };

export interface BasisEigenstates {
  readonly basisId: Ch3BasisId;
  readonly gammaRad: number;
  readonly labelPlus: Ch3OutcomeLabel;
  readonly labelMinus: Ch3OutcomeLabel;
  readonly eigenPlus: QubitState;
  readonly eigenMinus: QubitState;
}

export interface BasisProbabilities {
  readonly basisId: Ch3BasisId;
  readonly gammaRad: number;
  readonly labelPlus: Ch3OutcomeLabel;
  readonly labelMinus: Ch3OutcomeLabel;
  readonly pPlus: number;
  readonly pMinus: number;
  readonly eigenPlus: QubitState;
  readonly eigenMinus: QubitState;
}

export interface MeasurementResult {
  readonly outcomeIndex: 0 | 1;
  readonly outcomeLabel: Ch3OutcomeLabel;
  readonly collapsedState: QubitState;
  readonly roll: number;
  readonly probabilities: BasisProbabilities;
}

const INV_SQRT2 = 1 / Math.SQRT2;
const ZERO_NORM_EPS = 1e-30;
const TWO_PI = 2 * Math.PI;

export function complex(re: number, im = 0): Complex {
  if (!Number.isFinite(re) || !Number.isFinite(im)) {
    throw new RangeError(`Complex components must be finite; received (${re}, ${im})`);
  }
  return { re, im };
}

export function cAdd(a: Complex, b: Complex): Complex {
  return { re: a.re + b.re, im: a.im + b.im };
}

export function cSub(a: Complex, b: Complex): Complex {
  return { re: a.re - b.re, im: a.im - b.im };
}

export function cMul(a: Complex, b: Complex): Complex {
  return {
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  };
}

export function cConj(a: Complex): Complex {
  return { re: a.re, im: a.im === 0 ? 0 : -a.im };
}

export function cAbsSq(a: Complex): number {
  return a.re * a.re + a.im * a.im;
}

export function cAbs(a: Complex): number {
  return Math.hypot(a.re, a.im);
}

export function cScale(a: Complex, s: number): Complex {
  return { re: a.re * s, im: a.im * s };
}

export function cExpI(phi: number): Complex {
  if (!Number.isFinite(phi)) {
    throw new RangeError(`Phase angle must be finite; received ${phi}`);
  }
  return { re: Math.cos(phi), im: Math.sin(phi) };
}

/** Wrap angle into [0, 2*pi). */
export function wrapAngle2Pi(angleRad: number): number {
  if (!Number.isFinite(angleRad)) {
    throw new RangeError(`Angle must be finite; received ${angleRad}`);
  }
  const mod = angleRad % TWO_PI;
  const w = mod < 0 ? mod + TWO_PI : mod;
  return w >= TWO_PI || w === 0 ? 0 : w;
}

function assertValidComplex(c: Complex, name: string): void {
  if (!c || !Number.isFinite(c.re) || !Number.isFinite(c.im)) {
    throw new RangeError(`${name} must have finite real and imaginary components`);
  }
}

export function stateNormSquared(state: QubitState): number {
  assertValidComplex(state.alpha, 'alpha');
  assertValidComplex(state.beta, 'beta');
  return cAbsSq(state.alpha) + cAbsSq(state.beta);
}

/** Normalize an arbitrary nonzero qubit state vector. Throws RangeError on zero-norm or NaN. */
export function normalizeState(state: QubitState): QubitState {
  const normSq = stateNormSquared(state);
  if (!Number.isFinite(normSq) || normSq <= ZERO_NORM_EPS) {
    throw new RangeError(`Cannot normalize zero-norm or invalid qubit state (normSq=${normSq})`);
  }
  const invNorm = 1 / Math.sqrt(normSq);
  return {
    alpha: cScale(state.alpha, invNorm),
    beta: cScale(state.beta, invNorm),
  };
}

/** Construct |psi(theta, phi)> = cos(theta/2)|0> + exp(i*phi)*sin(theta/2)|1>. */
export function stateFromAngles(thetaRad: number, phiRad = 0): QubitState {
  if (!Number.isFinite(thetaRad) || !Number.isFinite(phiRad)) {
    throw new RangeError(`Angles must be finite; received theta=${thetaRad}, phi=${phiRad}`);
  }
  // Exact canonical poles remove degenerate azimuthal phase noise.
  if (Math.abs(thetaRad) < 1e-15) {
    return KET_0;
  }
  if (Math.abs(thetaRad - Math.PI) < 1e-15) {
    return KET_1;
  }
  const half = thetaRad / 2;
  const sinHalf = Math.sin(half);
  const phase = cExpI(phiRad);
  return normalizeState({
    alpha: { re: Math.cos(half), im: 0 },
    beta: { re: sinHalf * phase.re, im: sinHalf * phase.im },
  });
}

/** Inner product <bra|ket> = conj(bra.alpha)*ket.alpha + conj(bra.beta)*ket.beta. */
export function innerProduct(bra: QubitState, ket: QubitState): Complex {
  assertValidComplex(bra.alpha, 'bra.alpha');
  assertValidComplex(bra.beta, 'bra.beta');
  assertValidComplex(ket.alpha, 'ket.alpha');
  assertValidComplex(ket.beta, 'ket.beta');
  return cAdd(cMul(cConj(bra.alpha), ket.alpha), cMul(cConj(bra.beta), ket.beta));
}

/** Born rule probability |<eigenstate|state>|^2. */
export function bornProbability(eigenstate: QubitState, state: QubitState): number {
  const normE = normalizeState(eigenstate);
  const normS = normalizeState(state);
  const amp = innerProduct(normE, normS);
  const p = cAbsSq(amp);
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  return p;
}

/** Bloch vector (x, y, z) = (<sigma_x>, <sigma_y>, <sigma_z>) for a normalized pure state. */
export function blochVector(state: QubitState): BlochVector {
  const s = normalizeState(state);
  const alphaStarBeta = cMul(cConj(s.alpha), s.beta);
  const x = 2 * alphaStarBeta.re;
  const y = 2 * alphaStarBeta.im;
  const z = cAbsSq(s.alpha) - cAbsSq(s.beta);
  // Eliminate signed -0 in test/display output.
  return {
    x: x === 0 ? 0 : x,
    y: y === 0 ? 0 : y,
    z: z === 0 ? 0 : z,
  };
}

/** Recover (theta, phi) Bloch angles from a normalized pure state. */
export function anglesFromState(state: QubitState): { thetaRad: number; phiRad: number } {
  const r = blochVector(state);
  const zClamped = Math.max(-1, Math.min(1, r.z));
  const thetaRad = Math.acos(zClamped);
  const phiRad = Math.hypot(r.x, r.y) < 1e-12 ? 0 : wrapAngle2Pi(Math.atan2(r.y, r.x));
  return { thetaRad, phiRad };
}

// Canonical pure basis eigenstates (global phase stripped).
export const KET_0: QubitState = Object.freeze({
  alpha: Object.freeze({ re: 1, im: 0 }),
  beta: Object.freeze({ re: 0, im: 0 }),
});

export const KET_1: QubitState = Object.freeze({
  alpha: Object.freeze({ re: 0, im: 0 }),
  beta: Object.freeze({ re: 1, im: 0 }),
});

export const KET_PLUS: QubitState = Object.freeze({
  alpha: Object.freeze({ re: INV_SQRT2, im: 0 }),
  beta: Object.freeze({ re: INV_SQRT2, im: 0 }),
});

export const KET_MINUS: QubitState = Object.freeze({
  alpha: Object.freeze({ re: INV_SQRT2, im: 0 }),
  beta: Object.freeze({ re: -INV_SQRT2, im: 0 }),
});

export const KET_PLUS_I: QubitState = Object.freeze({
  alpha: Object.freeze({ re: INV_SQRT2, im: 0 }),
  beta: Object.freeze({ re: 0, im: INV_SQRT2 }),
});

export const KET_MINUS_I: QubitState = Object.freeze({
  alpha: Object.freeze({ re: INV_SQRT2, im: 0 }),
  beta: Object.freeze({ re: 0, im: -INV_SQRT2 }),
});

export function toMeasurementBasis(basisId: Ch3BasisId, gammaRad = 0): MeasurementBasis {
  if (basisId === 'gamma') {
    return { kind: 'XZ', gamma: wrapAngle2Pi(gammaRad) };
  }
  return basisId;
}

/** Return orthonormal eigenstates (+, -) for Z, X, Y, or XZ(gamma) with sigma_gamma = sin(g) sigma_x + cos(g) sigma_z. */
export function getBasisEigenstates(basis: MeasurementBasis): BasisEigenstates {
  if (basis === 'Z') {
    return {
      basisId: 'Z',
      gammaRad: 0,
      labelPlus: '0',
      labelMinus: '1',
      eigenPlus: KET_0,
      eigenMinus: KET_1,
    };
  }
  if (basis === 'X') {
    return {
      basisId: 'X',
      gammaRad: Math.PI / 2,
      labelPlus: '+',
      labelMinus: '-',
      eigenPlus: KET_PLUS,
      eigenMinus: KET_MINUS,
    };
  }
  if (basis === 'Y') {
    return {
      basisId: 'Y',
      gammaRad: Math.PI / 2,
      labelPlus: '+i',
      labelMinus: '-i',
      eigenPlus: KET_PLUS_I,
      eigenMinus: KET_MINUS_I,
    };
  }
  const gammaRad = wrapAngle2Pi(basis.gamma);
  const half = gammaRad / 2;
  const cg = Math.cos(half);
  const sg = Math.sin(half);
  return {
    basisId: 'gamma',
    gammaRad,
    labelPlus: 'gamma+',
    labelMinus: 'gamma-',
    eigenPlus: {
      alpha: { re: cg, im: 0 },
      beta: { re: sg, im: 0 },
    },
    eigenMinus: {
      alpha: { re: -sg, im: 0 },
      beta: { re: cg, im: 0 },
    },
  };
}

/** Compute exact Born rule probabilities P(+) and P(-) for measuring `state` in `basis`. */
export function measureProbabilities(state: QubitState, basis: MeasurementBasis): BasisProbabilities {
  const s = normalizeState(state);
  const b = getBasisEigenstates(basis);
  const rawPlus = bornProbability(b.eigenPlus, s);
  const rawMinus = bornProbability(b.eigenMinus, s);
  const sum = rawPlus + rawMinus;
  const pPlus = sum > 0 ? Math.max(0, Math.min(1, rawPlus / sum)) : 0.5;
  const pMinus = Math.max(0, Math.min(1, 1 - pPlus));
  return {
    basisId: b.basisId,
    gammaRad: b.gammaRad,
    labelPlus: b.labelPlus,
    labelMinus: b.labelMinus,
    pPlus,
    pMinus,
    eigenPlus: b.eigenPlus,
    eigenMinus: b.eigenMinus,
  };
}

/**
 * Perform an ideal projective (Lüders/von Neumann) measurement in `basis`.
 * Returns canonical collapsed eigenstate (global phase dropped) ensuring exact 100% repeatability
 * upon immediate re-measurement in the same basis.
 */
export function performMeasurement(
  state: QubitState,
  basis: MeasurementBasis,
  rng: () => number,
): MeasurementResult {
  const probabilities = measureProbabilities(state, basis);
  const roll = rng();
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) {
    throw new RangeError(`PRNG roll must lie in [0, 1); received ${roll}`);
  }
  const outcomeIndex: 0 | 1 = roll < probabilities.pPlus ? 0 : 1;
  return {
    outcomeIndex,
    outcomeLabel: outcomeIndex === 0 ? probabilities.labelPlus : probabilities.labelMinus,
    collapsedState: outcomeIndex === 0 ? probabilities.eigenPlus : probabilities.eigenMinus,
    roll,
    probabilities,
  };
}

/** Compare two states up to unobservable global phase: returns fidelity |<a|b>|^2 in [0, 1]. */
export function stateFidelity(a: QubitState, b: QubitState): number {
  return bornProbability(a, b);
}
