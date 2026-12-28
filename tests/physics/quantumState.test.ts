import { describe, it, expect } from 'vitest';
import { mulberry32 } from '../../src/physics/decay';
import {
  KET_0,
  KET_1,
  KET_MINUS,
  KET_MINUS_I,
  KET_PLUS,
  KET_PLUS_I,
  blochVector,
  getBasisEigenstates,
  measureProbabilities,
  normalizeState,
  performMeasurement,
  stateFidelity,
  stateFromAngles,
  stateNormSquared,
  toMeasurementBasis,
  wrapAngle2Pi,
  type MeasurementBasis,
} from '../../src/physics/quantumState';

interface VectorCase {
  name: string;
  theta: number;
  phi: number;
  bloch: [number, number, number];
  Z: [number, number];
  X: [number, number];
  Y: [number, number];
  gPi3: [number, number];
  gPi2: [number, number];
  gPi: [number, number];
}

const VERIFIED_VECTORS: VectorCase[] = [
  {
    name: '|0>',
    theta: 0,
    phi: 0,
    bloch: [0, 0, 1],
    Z: [1, 0],
    X: [0.5, 0.5],
    Y: [0.5, 0.5],
    gPi3: [0.75, 0.25],
    gPi2: [0.5, 0.5],
    gPi: [0, 1],
  },
  {
    name: '|1>',
    theta: Math.PI,
    phi: 0,
    bloch: [0, 0, -1],
    Z: [0, 1],
    X: [0.5, 0.5],
    Y: [0.5, 0.5],
    gPi3: [0.25, 0.75],
    gPi2: [0.5, 0.5],
    gPi: [1, 0],
  },
  {
    name: '|+>',
    theta: Math.PI / 2,
    phi: 0,
    bloch: [1, 0, 0],
    Z: [0.5, 0.5],
    X: [1, 0],
    Y: [0.5, 0.5],
    gPi3: [0.933013, 0.066987],
    gPi2: [1, 0],
    gPi: [0.5, 0.5],
  },
  {
    name: '|->',
    theta: Math.PI / 2,
    phi: Math.PI,
    bloch: [-1, 0, 0],
    Z: [0.5, 0.5],
    X: [0, 1],
    Y: [0.5, 0.5],
    gPi3: [0.066987, 0.933013],
    gPi2: [0, 1],
    gPi: [0.5, 0.5],
  },
  {
    name: '|+i>',
    theta: Math.PI / 2,
    phi: Math.PI / 2,
    bloch: [0, 1, 0],
    Z: [0.5, 0.5],
    X: [0.5, 0.5],
    Y: [1, 0],
    gPi3: [0.5, 0.5],
    gPi2: [0.5, 0.5],
    gPi: [0.5, 0.5],
  },
  {
    name: '|-i>',
    theta: Math.PI / 2,
    phi: (3 * Math.PI) / 2,
    bloch: [0, -1, 0],
    Z: [0.5, 0.5],
    X: [0.5, 0.5],
    Y: [0, 1],
    gPi3: [0.5, 0.5],
    gPi2: [0.5, 0.5],
    gPi: [0.5, 0.5],
  },
  {
    name: 'General 1 (pi/3, pi/4)',
    theta: Math.PI / 3,
    phi: Math.PI / 4,
    bloch: [0.612372, 0.612372, 0.5],
    Z: [0.75, 0.25],
    X: [0.806186, 0.193814],
    Y: [0.806186, 0.193814],
    gPi3: [0.890165, 0.109835],
    gPi2: [0.806186, 0.193814],
    gPi: [0.25, 0.75],
  },
  {
    name: 'General 2 (2pi/3, pi/6)',
    theta: (2 * Math.PI) / 3,
    phi: Math.PI / 6,
    bloch: [0.75, 0.433013, -0.5],
    Z: [0.25, 0.75],
    X: [0.875, 0.125],
    Y: [0.716506, 0.283494],
    gPi3: [0.69976, 0.30024],
    gPi2: [0.875, 0.125],
    gPi: [0.75, 0.25],
  },
];

describe('quantumState.ts — qubit states, Bloch vector, Born rule & collapse', () => {
  it('matches all 8-state x 6-basis verified reference vectors to 1e-6', () => {
    const tol = 1e-6;
    const bases: Array<[keyof Pick<VectorCase, 'Z' | 'X' | 'Y' | 'gPi3' | 'gPi2' | 'gPi'>, MeasurementBasis]> = [
      ['Z', 'Z'],
      ['X', 'X'],
      ['Y', 'Y'],
      ['gPi3', { kind: 'XZ', gamma: Math.PI / 3 }],
      ['gPi2', { kind: 'XZ', gamma: Math.PI / 2 }],
      ['gPi', { kind: 'XZ', gamma: Math.PI }],
    ];

    for (const tc of VERIFIED_VECTORS) {
      const state = stateFromAngles(tc.theta, tc.phi);
      expect(Math.abs(stateNormSquared(state) - 1)).toBeLessThan(1e-12);

      const r = blochVector(state);
      expect(Math.abs(r.x - tc.bloch[0])).toBeLessThan(tol);
      expect(Math.abs(r.y - tc.bloch[1])).toBeLessThan(tol);
      expect(Math.abs(r.z - tc.bloch[2])).toBeLessThan(tol);
      expect(Math.abs(r.x * r.x + r.y * r.y + r.z * r.z - 1)).toBeLessThan(1e-12);

      for (const [key, basis] of bases) {
        const res = measureProbabilities(state, basis);
        const [expPlus, expMinus] = tc[key];
        expect(Math.abs(res.pPlus - expPlus), `${tc.name} ${key} pPlus`).toBeLessThan(tol);
        expect(Math.abs(res.pMinus - expMinus), `${tc.name} ${key} pMinus`).toBeLessThan(tol);
        expect(Math.abs(res.pPlus + res.pMinus - 1)).toBeLessThan(1e-12);
      }
    }
  });

  it('satisfies Born-Bloch identity for arbitrary XZ(gamma) angle', () => {
    const gamma = Math.PI / 3;
    for (const state of [KET_0, KET_1, KET_PLUS, KET_MINUS, KET_PLUS_I, KET_MINUS_I, stateFromAngles(1.1, 0.7)]) {
      const r = blochVector(state);
      const probs = measureProbabilities(state, { kind: 'XZ', gamma });
      const formula = 0.5 * (1 + r.x * Math.sin(gamma) + r.z * Math.cos(gamma));
      expect(Math.abs(probs.pPlus - formula)).toBeLessThan(1e-12);
    }
  });

  it('enforces exact 100% repeatability in same basis and randomization in complementary basis', () => {
    const rng = mulberry32(1927);
    const first = performMeasurement(KET_PLUS, 'Z', rng);
    const collapsed = first.collapsedState;

    // Immediate repeated Z measurements must match the collapsed outcome 100% of the time.
    for (let i = 0; i < 25; i += 1) {
      const repeat = performMeasurement(collapsed, 'Z', rng);
      expect(repeat.outcomeIndex).toBe(first.outcomeIndex);
      expect(repeat.outcomeLabel).toBe(first.outcomeLabel);
      expect(stateFidelity(repeat.collapsedState, collapsed)).toBeCloseTo(1, 12);
    }

    // Switching to complementary X basis must immediately restore 50/50 probabilities.
    const xProbs = measureProbabilities(collapsed, 'X');
    expect(xProbs.pPlus).toBeCloseTo(0.5, 12);
    expect(xProbs.pMinus).toBeCloseTo(0.5, 12);

    let plusCount = 0;
    const trials = 4000;
    for (let i = 0; i < trials; i += 1) {
      if (performMeasurement(collapsed, 'X', rng).outcomeIndex === 0) {
        plusCount += 1;
      }
    }
    expect(Math.abs(plusCount / trials - 0.5)).toBeLessThan(0.03);
  });

  it('drops degenerate azimuthal phase at Bloch poles and preserves relative phase in X/Y', () => {
    expect(blochVector(stateFromAngles(0, 1.23))).toEqual({ x: 0, y: 0, z: 1 });
    expect(blochVector(stateFromAngles(Math.PI, 2.71))).toEqual({ x: 0, y: 0, z: -1 });
    expect(measureProbabilities(KET_PLUS, 'Z').pPlus).toBeCloseTo(0.5, 12);
    expect(measureProbabilities(KET_PLUS_I, 'Z').pPlus).toBeCloseTo(0.5, 12);
    expect(measureProbabilities(KET_PLUS, 'X').pPlus).toBeCloseTo(1.0, 12);
    expect(measureProbabilities(KET_PLUS_I, 'X').pPlus).toBeCloseTo(0.5, 12);
    expect(measureProbabilities(KET_PLUS_I, 'Y').pPlus).toBeCloseTo(1.0, 12);
  });

  it('throws RangeError on zero-norm vectors, NaN angles, or invalid basis gamma', () => {
    expect(() => normalizeState({ alpha: { re: 0, im: 0 }, beta: { re: 0, im: 0 } })).toThrow(RangeError);
    expect(() => stateFromAngles(Number.NaN, 0)).toThrow(RangeError);
    expect(() => stateFromAngles(Math.PI / 2, Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => measureProbabilities(KET_0, { kind: 'XZ', gamma: Number.NaN })).toThrow(RangeError);
    expect(() => performMeasurement(KET_0, 'Z', () => 1.0)).toThrow(RangeError);
    expect(() => performMeasurement(KET_0, 'Z', () => -0.1)).toThrow(RangeError);
  });

  it('keeps wrapAngle2Pi strictly within [0, 2*pi) without emitting -0', () => {
    const TWO_PI = 2 * Math.PI;
    for (const angle of [-1e-17, -1e-16, -5e-324, -TWO_PI, -2 * TWO_PI, -0, 0, TWO_PI]) {
      const wrapped = wrapAngle2Pi(angle);
      expect(wrapped).toBeGreaterThanOrEqual(0);
      expect(wrapped).toBeLessThan(TWO_PI);
      expect(Object.is(wrapped, -0)).toBe(false);
    }

    expect(wrapAngle2Pi(-1e-17)).toBe(0);
    expect(getBasisEigenstates({ kind: 'XZ', gamma: -1e-17 }).gammaRad).toBe(0);
    const mb = toMeasurementBasis('gamma', -1e-17);
    expect(typeof mb === 'object' && mb.gamma).toBe(0);
  });
});
