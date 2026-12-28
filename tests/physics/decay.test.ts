import { describe, it, expect } from 'vitest';
import {
  T_HALF_DEFAULT,
  commitSealedBox,
  conditionalDecayProbability,
  decayConstant,
  decayProbability,
  deriveNextTrialSeed,
  evaluateSealedBox,
  meanLifetime,
  mulberry32,
  reopenSealedBox,
  sampleDecayCurve,
  survivalProbability,
} from '../../src/physics/decay';

describe('decay.ts — radioactive decay & immutable sealed box', () => {
  it('matches exact half-life reference table for T_HALF = 60 s', () => {
    const table: Array<[number, number, number]> = [
      [0, 1.0, 0.0],
      [15, 0.8408964153, 0.1591035847],
      [30, 0.7071067812, 0.2928932188],
      [60, 0.5, 0.5],
      [120, 0.25, 0.75],
      [180, 0.125, 0.875],
    ];

    for (const [t, expectedUndecayed, expectedDecayed] of table) {
      expect(survivalProbability(t, T_HALF_DEFAULT)).toBeCloseTo(expectedUndecayed, 9);
      expect(decayProbability(t, T_HALF_DEFAULT)).toBeCloseTo(expectedDecayed, 9);
      expect(survivalProbability(t, T_HALF_DEFAULT) + decayProbability(t, T_HALF_DEFAULT)).toBeCloseTo(1, 15);
      // Cross-check exp(-ln(2)*t/T) against 2^(-t/T)
      expect(Math.abs(survivalProbability(t, T_HALF_DEFAULT) - Math.pow(2, -t / T_HALF_DEFAULT))).toBeLessThan(1e-14);
    }

    expect(decayConstant(60)).toBeCloseTo(Math.LN2 / 60, 15);
    expect(meanLifetime(60)).toBeCloseTo(60 / Math.LN2, 12);
    expect(conditionalDecayProbability(60, 60)).toBeCloseTo(0.5, 15);
  });

  it('throws RangeError for invalid half-life, negative duration, or non-finite values', () => {
    expect(() => decayConstant(0)).toThrow(RangeError);
    expect(() => decayConstant(-10)).toThrow(RangeError);
    expect(() => decayConstant(Number.NaN)).toThrow(RangeError);
    expect(() => decayConstant(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => decayProbability(-0.01, 60)).toThrow(RangeError);
    expect(() => decayProbability(Number.NaN, 60)).toThrow(RangeError);
    expect(() => survivalProbability(10, 0)).toThrow(RangeError);
    expect(() => evaluateSealedBox({ seed: Number.NaN, durationSec: 60 })).toThrow(RangeError);
    expect(() => sampleDecayCurve(60, 180, 1)).toThrow(RangeError);
  });

  it('matches exact mulberry32(1935) reference vector deterministically', () => {
    const rngA = mulberry32(1935);
    const rngB = mulberry32(1935);
    const expected = [0.6434814609, 0.6555594844, 0.2580684591, 0.0039509311, 0.5285493517];

    for (const ref of expected) {
      const a = rngA();
      const b = rngB();
      expect(a).toBe(b);
      expect(a).toBeCloseTo(ref, 9);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(1);
    }
  });

  it('uses strict roll < pDecayed so t = 0 never decays and very large t always decays', () => {
    for (const seed of [0, 1, 42, 1935, 99999]) {
      const atZero = evaluateSealedBox({ seed, durationSec: 0, halfLifeSec: 60 });
      expect(atZero.decayProbability).toBe(0);
      expect(atZero.decayed).toBe(false);
      expect(atZero.outcome).toBe('alive');

      const farFuture = evaluateSealedBox({ seed, durationSec: 60 * 60, halfLifeSec: 60 });
      expect(farFuture.decayProbability).toBe(1);
      expect(farFuture.decayed).toBe(true);
      expect(farFuture.outcome).toBe('dead');
    }
  });

  it('keeps committed box immutable on reopen while generating independent new trials', () => {
    const box = commitSealedBox({
      seed: 1935,
      durationSec: 60,
      halfLifeSec: 60,
      prediction: 'alive',
    });
    expect(box.locked).toBe(true);
    expect(box.openedCount).toBe(1);
    // mulberry32(1935) first draw is ~0.6435 >= 0.5 => undecayed ('alive')
    expect(box.outcome).toBe('alive');

    const reopened1 = reopenSealedBox(box);
    const reopened2 = reopenSealedBox(reopened1);
    expect(reopened2.boxId).toBe(box.boxId);
    expect(reopened2.outcome).toBe(box.outcome);
    expect(reopened2.decayed).toBe(box.decayed);
    expect(reopened2.seed).toBe(box.seed);
    expect(reopened2.openedCount).toBe(3);

    const nextSeed = deriveNextTrialSeed(box.seed, 1);
    expect(nextSeed).not.toBe(box.seed);
    const newTrial = commitSealedBox({ seed: nextSeed, durationSec: 60, halfLifeSec: 60 });
    expect(newTrial.boxId).not.toBe(box.boxId);
  });

  it('matches ensemble decay statistics across 20,000 independent seeds', () => {
    const n = 20_000;
    let decayedAtOne = 0;
    let decayedAtTwo = 0;
    for (let i = 0; i < n; i += 1) {
      if (evaluateSealedBox({ seed: i + 1, durationSec: 60, halfLifeSec: 60 }).decayed) decayedAtOne += 1;
      if (evaluateSealedBox({ seed: i + 1, durationSec: 120, halfLifeSec: 60 }).decayed) decayedAtTwo += 1;
    }
    expect(Math.abs(decayedAtOne / n - 0.5)).toBeLessThan(0.015);
    expect(Math.abs(decayedAtTwo / n - 0.75)).toBeLessThan(0.015);
  });

  it('handles subnormal halfLifeSec at t = 0 without NaN and preserves small-t expm1 precision', () => {
    for (const halfLife of [Number.MIN_VALUE, 1e-320, 1e-309]) {
      expect(survivalProbability(0, halfLife)).toBe(1);
      expect(decayProbability(0, halfLife)).toBe(0);
      const evaluated = evaluateSealedBox({ seed: 1935, durationSec: 0, halfLifeSec: halfLife });
      expect(evaluated.decayProbability).toBe(0);
      expect(evaluated.decayed).toBe(false);
      expect(evaluated.outcome).toBe('alive');
    }

    const tinyT = 1e-18;
    const expectedTinyDecay = Math.LN2 * tinyT;
    expect(decayProbability(tinyT, 1)).toBeCloseTo(expectedTinyDecay, 30);
    expect(decayProbability(tinyT, 1)).toBeGreaterThan(0);
  });
});
