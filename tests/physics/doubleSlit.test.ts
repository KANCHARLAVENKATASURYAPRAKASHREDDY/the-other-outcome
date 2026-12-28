import { describe, it, expect } from 'vitest';
import { mulberry32 } from '../../src/physics/decay';
import {
  DEFAULT_SLIT_PARAMS,
  buildDistribution,
  electronKineticEnergyEV,
  envelopeNormalizedVisibility,
  evaluateIntensityAtX,
  evaluateSlitAmplitudes,
  findIntensityPeaks,
  helstromGuessAccuracy,
  sampleElectronImpact,
  scenarioToConfig,
  sinc,
  totalVariationDistance,
  visibilityFromDistinguishability,
} from '../../src/physics/doubleSlit';

describe('doubleSlit.ts — wavefront interference, Englert duality, Scenarios A-F & CDF sampling', () => {
  it('handles sinc(0) via Taylor guard without NaN and computes ~601 eV for 50 pm electrons', () => {
    expect(sinc(0)).toBe(1);
    expect(Number.isFinite(sinc(1e-13))).toBe(true);
    expect(sinc(1e-13)).toBeCloseTo(1, 15);
    expect(evaluateIntensityAtX(-DEFAULT_SLIT_PARAMS.slitSeparationM / 2, scenarioToConfig('A'))).toBeCloseTo(1, 6);

    const ke = electronKineticEnergyEV(50.0e-12);
    expect(ke.kineticEnergyNonRelEV).toBeCloseTo(601.648, 1);
    expect(ke.kineticEnergyRelEV).toBeCloseTo(601.294, 1);
  });

  it('satisfies Englert duality V^2 + D^2 = 1 and Helstrom bound exactly across D in [0, 1]', () => {
    expect(visibilityFromDistinguishability(0)).toBeCloseTo(1.0, 12);
    expect(visibilityFromDistinguishability(0.5)).toBeCloseTo(0.8660254, 6);
    expect(visibilityFromDistinguishability(0.6)).toBeCloseTo(0.8, 12);
    expect(visibilityFromDistinguishability(0.8)).toBeCloseTo(0.6, 12);
    expect(visibilityFromDistinguishability(1.0)).toBeCloseTo(0.0, 12);

    for (const d of [0, 0.25, 0.5, 0.6, 0.8, 1.0]) {
      const cfg = scenarioToConfig('F', { distinguishabilityD: d });
      const dist = buildDistribution(cfg);
      expect(Math.abs(dist.visibilityV ** 2 + dist.distinguishabilityD ** 2 - 1)).toBeLessThan(1e-12);
      expect(dist.dualitySum).toBeCloseTo(1.0, 12);
      expect(dist.helstromAccuracy).toBeCloseTo(helstromGuessAccuracy(d), 12);
    }

    expect(() => visibilityFromDistinguishability(-0.01)).toThrow(RangeError);
    expect(() => visibilityFromDistinguishability(1.01)).toThrow(RangeError);
  });

  it('matches exact intensity table across x positions and ensures non-negative intensity everywhere', () => {
    const cfgA = scenarioToConfig('A', { singleSlitSide: 'L' });
    const cfgB = scenarioToConfig('B');
    const cfgF06 = scenarioToConfig('F', { distinguishabilityD: 0.6 });
    const cfgF08 = scenarioToConfig('F', { distinguishabilityD: 0.8 });
    const cfgC = scenarioToConfig('C');

    const rows: Array<[number, number, number, number, number, number]> = [
      [0.0, 1.0, 3.999999, 3.599999, 3.199999, 2.0],
      [0.05e-3, 0.967371, 0.0, 0.387012, 0.774025, 1.935062],
      [0.1e-3, 0.874844, 3.50056, 3.150504, 2.800448, 1.75028],
      [0.2e-3, 0.572363, 2.291146, 2.062032, 1.832917, 1.145573],
      [0.3e-3, 0.25423, 1.018288, 0.916459, 0.81463, 0.509144],
      [0.4e-3, 0.054544, 0.218786, 0.196907, 0.175029, 0.109393],
      [0.5e-3, 0.0, 0.0, 0.0, 0.0, 0.0],
      [0.715e-3, 0.04719, 0.14986, 0.138764, 0.127668, 0.094381],
    ];

    for (const [x, iL, iB, i06, i08, iC] of rows) {
      expect(evaluateIntensityAtX(x, cfgA)).toBeCloseTo(iL, 5);
      expect(evaluateIntensityAtX(x, cfgB)).toBeCloseTo(iB, 5);
      expect(evaluateIntensityAtX(x, cfgF06)).toBeCloseTo(i06, 5);
      expect(evaluateIntensityAtX(x, cfgF08)).toBeCloseTo(i08, 5);
      expect(evaluateIntensityAtX(x, cfgC)).toBeCloseTo(iC, 5);
      expect(evaluateIntensityAtX(x, cfgB)).toBeGreaterThanOrEqual(0);
    }

    // Fine scan around the razor-thin beta1=pi..beta2=pi strip confirming signed cross term >= 0.
    for (let x = 0.499e-3; x <= 0.501e-3; x += 1e-8) {
      expect(evaluateIntensityAtX(x, cfgB)).toBeGreaterThanOrEqual(0);
    }
    const amps = evaluateSlitAmplitudes(0.5e-3);
    expect(amps.crossTermSigned).toBeLessThanOrEqual(1e-12);
  });

  it('computes envelope-normalized visibility accurately (1.0, 0.866025, 0.0)', () => {
    expect(envelopeNormalizedVisibility(0, 0.05e-3, scenarioToConfig('B'))).toBeCloseTo(1.0, 5);
    expect(
      envelopeNormalizedVisibility(0, 0.05e-3, scenarioToConfig('F', { distinguishabilityD: 0.5 })),
    ).toBeCloseTo(0.866025, 4);
    expect(envelopeNormalizedVisibility(0, 0.05e-3, scenarioToConfig('C'))).toBeLessThan(1e-6);
  });

  it('verifies Scenario B vs C flux conservation, TVD > 0.30, symmetry, monotonicity, and plateau-aware 9 central fringes', () => {
    const distB = buildDistribution(scenarioToConfig('B'));
    const distC = buildDistribution(scenarioToConfig('C'));

    expect(Math.abs(distB.totalIntensity / distC.totalIntensity - 1)).toBeLessThan(0.002);
    expect(totalVariationDistance(distB.pmf, distC.pmf)).toBeGreaterThan(0.3);

    // Exact symmetry and CDF monotonicity/endpoint.
    for (let i = 0; i < 256; i += 1) {
      expect(Math.abs(distB.intensities[i] - distB.intensities[255 - i])).toBeLessThan(1e-12);
      if (i > 0) {
        expect(distB.cdf[i]).toBeGreaterThanOrEqual(distB.cdf[i - 1]);
      }
    }
    expect(distB.cdf[0]).toBeGreaterThan(0);
    expect(distB.cdf[255]).toBe(1.0);
    expect(distC.cdf[255]).toBe(1.0);

    // Scenario C must decrease monotonically across [0, 0.475 mm] (no fringe oscillations).
    let prev = evaluateIntensityAtX(0, scenarioToConfig('C'));
    for (let x = 0.005e-3; x <= 0.475e-3; x += 0.005e-3) {
      const curr = evaluateIntensityAtX(x, scenarioToConfig('C'));
      expect(curr).toBeLessThanOrEqual(prev + 1e-12);
      prev = curr;
    }

    // Plateau-aware peak finder must detect all 9 bright central fringes (m = -4..+4) inside [-0.46, +0.46] mm.
    const peaks = findIntensityPeaks(distB.binCentersM, distB.intensities).filter(
      (p) => Math.abs(p.xM) < 0.46e-3,
    );
    expect(peaks.length).toBe(9);
  });

  it('proves Scenario D matches C PDF/CDF identically while logging hidden slitRecord, and Scenario E restores B', () => {
    const distB = buildDistribution(scenarioToConfig('B'));
    const distC = buildDistribution(scenarioToConfig('C'));
    const cfgD = scenarioToConfig('D');
    const distD = buildDistribution(cfgD);
    const distE = buildDistribution(scenarioToConfig('E'));

    expect(cfgD.monitorOn).toBe(false);
    expect(cfgD.detectorConnected).toBe(true);

    for (let i = 0; i < 256; i += 1) {
      expect(distD.pmf[i]).toBe(distC.pmf[i]);
      expect(distD.cdf[i]).toBe(distC.cdf[i]);
      expect(distE.pmf[i]).toBe(distB.pmf[i]);
    }

    const rng = mulberry32(2013);
    const recorded: Array<'L' | 'R'> = [];
    for (let i = 0; i < 100; i += 1) {
      const sample = sampleElectronImpact(distD, rng);
      expect(sample).not.toBeNull();
      expect(sample!.slitRecord === 'L' || sample!.slitRecord === 'R').toBe(true);
      recorded.push(sample!.slitRecord!);
    }
    expect(recorded.length).toBe(100);
    expect(recorded.includes('L')).toBe(true);
    expect(recorded.includes('R')).toBe(true);

    // Scenario E must NOT log slit records.
    const sampleE = sampleElectronImpact(distE, rng);
    expect(sampleE!.slitRecord).toBeNull();
  });

  it('passes 20,000-sample chi-squared goodness-of-fit test on Scenario B CDF', () => {
    const distB = buildDistribution(scenarioToConfig('B'));
    const rng = mulberry32(42);
    const nSamples = 20_000;
    const coarseBins = 32;
    const observed = new Float64Array(coarseBins);
    const expected = new Float64Array(coarseBins);

    for (let i = 0; i < 256; i += 1) {
      expected[Math.floor(i / 8)] += distB.pmf[i] * nSamples;
    }

    for (let s = 0; s < nSamples; s += 1) {
      const hit = sampleElectronImpact(distB, rng);
      expect(hit).not.toBeNull();
      observed[Math.floor(hit!.binIndex / 8)] += 1;
    }

    let chi2 = 0;
    let activeBins = 0;
    for (let b = 0; b < coarseBins; b += 1) {
      if (expected[b] >= 5) {
        const diff = observed[b] - expected[b];
        chi2 += (diff * diff) / expected[b];
        activeBins += 1;
      }
    }
    const df = activeBins - 1;
    const reducedChi2 = chi2 / df;
    expect(activeBins).toBeGreaterThanOrEqual(28);
    expect(reducedChi2).toBeLessThan(1.8);
  });

  it('avoids catastrophic cancellation in r2 - r1 phase across default and huge beamline distances L', () => {
    const cases: Array<{ params: typeof DEFAULT_SLIT_PARAMS; xM: number }> = [
      { params: DEFAULT_SLIT_PARAMS, xM: 0.0004130815407703853 },
      {
        params: { ...DEFAULT_SLIT_PARAMS, screenDistanceM: 100, screenHalfWidthM: 0.15 },
        xM: 0.05,
      },
      {
        params: { ...DEFAULT_SLIT_PARAMS, screenDistanceM: 1e5, screenHalfWidthM: 150 },
        xM: 62.015,
      },
    ];

    for (const { params, xM } of cases) {
      const amps = evaluateSlitAmplitudes(xM, params);
      const exactDr = (-2 * xM * params.slitSeparationM) / (amps.r1 + amps.r2);
      const k = (2 * Math.PI) / params.wavelengthM;
      const expectedCross = amps.amp1 * amps.amp2 * Math.cos(k * exactDr);
      expect(Math.abs(amps.crossTermSigned - expectedCross)).toBeLessThan(1e-12);
    }
  });
});
