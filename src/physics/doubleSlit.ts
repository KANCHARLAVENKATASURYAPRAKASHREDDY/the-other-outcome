// Exact single- & double-slit electron wavefront model, Englert duality (V^2 + D^2 = 1),
// Scenarios A-F, 256-bin normalized CDF, and inverse-transform sampling.
// Pure math module: ZERO imports from Three.js, DOM, or UI layers.

import type { DoubleSlitScenarioId } from './types';

export interface DoubleSlitParams {
  /** Electron de Broglie wavelength (m). Default: 50.0 pm (~601.3 eV relativistic). */
  wavelengthM: number;
  /** Individual slit width a (m). Default: 50 nm. */
  slitWidthM: number;
  /** Center-to-center slit separation d (m). Default: 250 nm (d/a = 5.0 => 9 central fringes). */
  slitSeparationM: number;
  /** Barrier-to-screen distance L (m). Default: 0.50 m. */
  screenDistanceM: number;
  /** Screen half-width xHalf (m). Default: 0.75 mm (full central lobe + first side lobes). */
  screenHalfWidthM: number;
  /** Number of discrete histogram/CDF bins. Default: 256. */
  numBins: number;
}

export const DEFAULT_SLIT_PARAMS: Readonly<DoubleSlitParams> = Object.freeze({
  wavelengthM: 50.0e-12,
  slitWidthM: 50.0e-9,
  slitSeparationM: 250.0e-9,
  screenDistanceM: 0.5,
  screenHalfWidthM: 0.75e-3,
  numBins: 256,
});

export interface SlitConfig {
  scenarioId: DoubleSlitScenarioId;
  slitLeftOpen: boolean;
  slitRightOpen: boolean;
  detectorConnected: boolean;
  /** Display monitor state ONLY — MUST NOT alter physics distribution, CDF, or slitRecord logging. */
  monitorOn: boolean;
  /** Path distinguishability D in [0, 1]. */
  distinguishabilityD: number;
}

export interface SlitAmplitudeAtX {
  r1: number;
  r2: number;
  sinTheta1: number;
  sinTheta2: number;
  beta1: number;
  beta2: number;
  /** Real signed envelope amplitude for slit 1 (sqrt(L/r1) * sinc(beta1)). */
  amp1: number;
  /** Real signed envelope amplitude for slit 2 (sqrt(L/r2) * sinc(beta2)). */
  amp2: number;
  /** Single-slit intensity |psi_1(x)|^2. */
  i1: number;
  /** Single-slit intensity |psi_2(x)|^2. */
  i2: number;
  /** Exact signed Re(psi_1*(x) psi_2(x)) = amp1 * amp2 * cos(k * (r2 - r1)). */
  crossTermSigned: number;
}

export interface DoubleSlitDistribution {
  params: DoubleSlitParams;
  config: SlitConfig;
  binWidthM: number;
  binCentersM: Float64Array;
  intensities: Float64Array;
  pmf: Float64Array;
  cdf: Float64Array;
  totalIntensity: number;
  visibilityV: number;
  distinguishabilityD: number;
  /** Always 1.0 in this symmetric pure-detector model (general real experiments satisfy <= 1). */
  dualitySum: number;
  /** Optimal Helstrom readout accuracy (1 + D) / 2. */
  helstromAccuracy: number;
}

export type SlitRecord = 'L' | 'R' | null;

export interface ElectronImpactSample {
  /** Impact coordinate x in [-screenHalfWidthM, +screenHalfWidthM]. */
  xM: number;
  /** Normalized impact coordinate in [-1, +1] (handy for audio panning/pitch & canvas rendering). */
  normX: number;
  binIndex: number;
  /**
   * Physical path record logged by the detector:
   * - Single slit: 'L' or 'R'
   * - Coherent double slit (D=0 / detector OFF): null
   * - Scenario C / D (D=1, detector ON even when monitor OFF): 'L' or 'R'
   * - Scenario F (0 < D < 1): Helstrom-optimal noisy record with accuracy (1 + D) / 2
   */
  slitRecord: SlitRecord;
}

export interface PeakInfo {
  startIndex: number;
  endIndex: number;
  centerIndex: number;
  xM: number;
  intensity: number;
}

// SI physical constants for optional electron kinetic-energy display helper.
const PLANCK_H = 6.62607015e-34; // J*s (exact SI)
const ELECTRON_MASS_KG = 9.1093837015e-31; // kg
const SPEED_OF_LIGHT = 299792458; // m/s (exact SI)
const ELEMENTARY_CHARGE = 1.602176634e-19; // C (exact SI)

export function validateSlitParams(params: DoubleSlitParams): void {
  if (!Number.isFinite(params.wavelengthM) || params.wavelengthM <= 0) {
    throw new RangeError(`wavelengthM must be finite and > 0; received ${params.wavelengthM}`);
  }
  if (!Number.isFinite(params.slitWidthM) || params.slitWidthM <= 0) {
    throw new RangeError(`slitWidthM must be finite and > 0; received ${params.slitWidthM}`);
  }
  if (!Number.isFinite(params.slitSeparationM) || params.slitSeparationM < params.slitWidthM) {
    throw new RangeError(
      `slitSeparationM (${params.slitSeparationM}) must be finite and >= slitWidthM (${params.slitWidthM})`,
    );
  }
  if (!Number.isFinite(params.screenDistanceM) || params.screenDistanceM <= 0) {
    throw new RangeError(`screenDistanceM must be finite and > 0; received ${params.screenDistanceM}`);
  }
  if (!Number.isFinite(params.screenHalfWidthM) || params.screenHalfWidthM <= 0) {
    throw new RangeError(`screenHalfWidthM must be finite and > 0; received ${params.screenHalfWidthM}`);
  }
  if (!Number.isInteger(params.numBins) || params.numBins < 2) {
    throw new RangeError(`numBins must be an integer >= 2; received ${params.numBins}`);
  }
}

export function validateDistinguishability(d: number): number {
  if (!Number.isFinite(d) || d < 0 || d > 1) {
    throw new RangeError(`distinguishabilityD must be finite and in [0, 1]; received ${d}`);
  }
  return d;
}

/** Numerically safe unnormalized sinc(beta) = sin(beta)/beta with Taylor guard at 0. */
export function sinc(beta: number): number {
  if (!Number.isFinite(beta)) {
    throw new RangeError(`sinc argument must be finite; received ${beta}`);
  }
  if (Math.abs(beta) < 1e-12) {
    return 1 - (beta * beta) / 6;
  }
  return Math.sin(beta) / beta;
}

/** Ideal symmetric pure-detector Englert visibility V = sqrt(1 - D^2). */
export function visibilityFromDistinguishability(distinguishabilityD: number): number {
  const d = validateDistinguishability(distinguishabilityD);
  return Math.sqrt(Math.max(0, 1 - d * d));
}

/** Helstrom optimal single-shot path discrimination probability (1 + D) / 2. */
export function helstromGuessAccuracy(distinguishabilityD: number): number {
  const d = validateDistinguishability(distinguishabilityD);
  return (1 + d) / 2;
}

/** Map Scenario A-F to exact physical apparatus configuration. */
export function scenarioToConfig(
  scenarioId: DoubleSlitScenarioId,
  options?: { singleSlitSide?: 'L' | 'R'; distinguishabilityD?: number; monitorOn?: boolean },
): SlitConfig {
  switch (scenarioId) {
    case 'A': {
      const side = options?.singleSlitSide ?? 'L';
      return {
        scenarioId: 'A',
        slitLeftOpen: side === 'L',
        slitRightOpen: side === 'R',
        detectorConnected: false,
        monitorOn: false,
        distinguishabilityD: 0,
      };
    }
    case 'B':
      return {
        scenarioId: 'B',
        slitLeftOpen: true,
        slitRightOpen: true,
        detectorConnected: false,
        monitorOn: false,
        distinguishabilityD: 0,
      };
    case 'C':
      return {
        scenarioId: 'C',
        slitLeftOpen: true,
        slitRightOpen: true,
        detectorConnected: true,
        monitorOn: true,
        distinguishabilityD: 1,
      };
    case 'D':
      // Recording without watching: IDENTICAL physics to Scenario C; only monitor display is OFF.
      return {
        scenarioId: 'D',
        slitLeftOpen: true,
        slitRightOpen: true,
        detectorConnected: true,
        monitorOn: false,
        distinguishabilityD: 1,
      };
    case 'E':
      // Watching final screen without path detection: detector disconnected -> coherent interference returns.
      return {
        scenarioId: 'E',
        slitLeftOpen: true,
        slitRightOpen: true,
        detectorConnected: false,
        monitorOn: false,
        distinguishabilityD: 0,
      };
    case 'F': {
      const d = validateDistinguishability(options?.distinguishabilityD ?? 0.6);
      return {
        scenarioId: 'F',
        slitLeftOpen: true,
        slitRightOpen: true,
        detectorConnected: d > 0,
        monitorOn: options?.monitorOn ?? d > 0,
        distinguishabilityD: d,
      };
    }
  }
}

/** Compute exact cylindrical wavefront amplitudes & signed cross term Re(psi_1* psi_2) at screen coordinate x. */
export function evaluateSlitAmplitudes(
  xM: number,
  params: DoubleSlitParams = DEFAULT_SLIT_PARAMS,
): SlitAmplitudeAtX {
  validateSlitParams(params);
  if (!Number.isFinite(xM)) {
    throw new RangeError(`Screen coordinate xM must be finite; received ${xM}`);
  }
  const { wavelengthM, slitWidthM, slitSeparationM, screenDistanceM: L } = params;
  const halfD = slitSeparationM / 2;
  const k = (2 * Math.PI) / wavelengthM;

  const dx1 = xM + halfD;
  const dx2 = xM - halfD;
  const r1 = Math.hypot(L, dx1);
  const r2 = Math.hypot(L, dx2);

  const sinTheta1 = dx1 / r1;
  const sinTheta2 = dx2 / r2;

  const beta1 = ((Math.PI * slitWidthM) / wavelengthM) * sinTheta1;
  const beta2 = ((Math.PI * slitWidthM) / wavelengthM) * sinTheta2;

  const amp1 = Math.sqrt(L / r1) * sinc(beta1);
  const amp2 = Math.sqrt(L / r2) * sinc(beta2);

  const i1 = amp1 * amp1;
  const i2 = amp2 * amp2;
  // Exact algebraic identity eliminates catastrophic cancellation in r2 - r1 across all beamline distances L.
  const deltaR = (-2 * xM * slitSeparationM) / (r1 + r2);
  // Exact signed product preserves true Re(psi_1* psi_2) even inside the razor-thin strip between beta_1=pi and beta_2=pi.
  const crossTermSigned = amp1 * amp2 * Math.cos(k * deltaR);

  return {
    r1,
    r2,
    sinTheta1,
    sinTheta2,
    beta1,
    beta2,
    amp1,
    amp2,
    i1,
    i2,
    crossTermSigned,
  };
}

/** Evaluate exact physical intensity I(x) for the given slit configuration. */
export function evaluateIntensityAtX(
  xM: number,
  config: SlitConfig,
  params: DoubleSlitParams = DEFAULT_SLIT_PARAMS,
): number {
  const amps = evaluateSlitAmplitudes(xM, params);
  if (!config.slitLeftOpen && !config.slitRightOpen) {
    return 0;
  }
  if (config.slitLeftOpen && !config.slitRightOpen) {
    return amps.i1;
  }
  if (!config.slitLeftOpen && config.slitRightOpen) {
    return amps.i2;
  }
  const effectiveD = config.detectorConnected ? validateDistinguishability(config.distinguishabilityD) : 0;
  const v = visibilityFromDistinguishability(effectiveD);
  // Clamp tiny floating-point roundoff negatives (<= ~1e-16) to 0.
  const intensity = amps.i1 + amps.i2 + 2 * v * amps.crossTermSigned;
  return intensity < 0 ? 0 : intensity;
}

/** Build normalized discrete PMF and monotone CDF (with cdf[numBins - 1] === 1.0) over screen bins. */
export function buildDistribution(
  config: SlitConfig,
  params: DoubleSlitParams = DEFAULT_SLIT_PARAMS,
): DoubleSlitDistribution {
  validateSlitParams(params);
  const { numBins, screenHalfWidthM } = params;
  const binWidthM = (2 * screenHalfWidthM) / numBins;
  const binCentersM = new Float64Array(numBins);
  const intensities = new Float64Array(numBins);
  const pmf = new Float64Array(numBins);
  const cdf = new Float64Array(numBins);

  const bothOpen = config.slitLeftOpen && config.slitRightOpen;
  const effectiveD =
    bothOpen && config.detectorConnected ? validateDistinguishability(config.distinguishabilityD) : 0;
  const visibilityV = bothOpen ? visibilityFromDistinguishability(effectiveD) : 0;

  let totalIntensity = 0;
  for (let i = 0; i < numBins; i += 1) {
    const xM = -screenHalfWidthM + (i + 0.5) * binWidthM;
    binCentersM[i] = xM;
    const val = evaluateIntensityAtX(xM, config, params);
    intensities[i] = val;
    totalIntensity += val;
  }

  if (!config.slitLeftOpen && !config.slitRightOpen) {
    return {
      params: { ...params },
      config: { ...config },
      binWidthM,
      binCentersM,
      intensities,
      pmf,
      cdf,
      totalIntensity: 0,
      visibilityV: 0,
      distinguishabilityD: 0,
      dualitySum: 0,
      helstromAccuracy: 0.5,
    };
  }

  if (!Number.isFinite(totalIntensity) || totalIntensity <= 0) {
    throw new RangeError(`Total screen intensity must be finite and > 0; received ${totalIntensity}`);
  }

  let running = 0;
  for (let i = 0; i < numBins; i += 1) {
    const p = intensities[i] / totalIntensity;
    pmf[i] = p;
    running += p;
    cdf[i] = running;
  }
  // Guarantee exact upper endpoint to prevent binary-search overrun when u is very close to 1.
  cdf[numBins - 1] = 1.0;

  return {
    params: { ...params },
    config: { ...config },
    binWidthM,
    binCentersM,
    intensities,
    pmf,
    cdf,
    totalIntensity,
    visibilityV,
    distinguishabilityD: effectiveD,
    dualitySum: bothOpen ? visibilityV * visibilityV + effectiveD * effectiveD : 0,
    helstromAccuracy: helstromGuessAccuracy(effectiveD),
  };
}

/** Binary search for the smallest bin index i in [0, cdf.length - 1] such that cdf[i] >= u. */
function searchCdfBin(cdf: Float64Array, u: number): number {
  let lo = 0;
  let hi = cdf.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cdf[mid] < u) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

/**
 * Sample a single individual electron impact via inverse-transform sampling on the exact CDF.
 * Draws up to 4 uniform numbers in [0, 1) from `rng`:
 *   u1: CDF bin selection
 *   u2: intra-bin continuous jitter (prevents pixel striping)
 *   u3: conditional slit origin P(L|x) when detector is active
 *   u4: Helstrom readout noise flip when 0 < D < 1
 */
export function sampleElectronImpact(
  distribution: DoubleSlitDistribution,
  rng: () => number,
): ElectronImpactSample | null {
  const { config, params, cdf, binWidthM } = distribution;
  if (distribution.totalIntensity <= 0 || (!config.slitLeftOpen && !config.slitRightOpen)) {
    return null;
  }

  const u1 = rng();
  const u2 = rng();
  const binIndex = searchCdfBin(cdf, u1);
  const rawX = -params.screenHalfWidthM + (binIndex + u2) * binWidthM;
  const xM = Math.max(-params.screenHalfWidthM, Math.min(params.screenHalfWidthM, rawX));
  const normX = xM / params.screenHalfWidthM;

  let slitRecord: SlitRecord = null;
  if (config.slitLeftOpen && !config.slitRightOpen) {
    slitRecord = 'L';
  } else if (!config.slitLeftOpen && config.slitRightOpen) {
    slitRecord = 'R';
  } else if (config.detectorConnected && distribution.distinguishabilityD > 0) {
    const amps = evaluateSlitAmplitudes(xM, params);
    const denom = amps.i1 + amps.i2;
    const pLeftGivenX = denom > 0 ? amps.i1 / denom : 0.5;
    const u3 = rng();
    const trueSlit: 'L' | 'R' = u3 < pLeftGivenX ? 'L' : 'R';
    if (distribution.distinguishabilityD >= 1) {
      slitRecord = trueSlit;
    } else {
      // Optimal Helstrom readout flips true path with probability (1 - D) / 2 => accuracy (1 + D) / 2.
      const errorProb = (1 - distribution.distinguishabilityD) / 2;
      const u4 = rng();
      slitRecord = u4 < errorProb ? (trueSlit === 'L' ? 'R' : 'L') : trueSlit;
    }
  }

  return {
    xM,
    normX,
    binIndex,
    slitRecord,
  };
}

/**
 * Envelope-normalized visibility between a peak coordinate and trough coordinate:
 * V_env = (I(xPeak)/I_env(xPeak) - I(xTrough)/I_env(xTrough)) / (sum),
 * removing single-slit sinc^2 roll-off bias that would distort raw Michelson contrast.
 */
export function envelopeNormalizedVisibility(
  xPeakM: number,
  xTroughM: number,
  config: SlitConfig,
  params: DoubleSlitParams = DEFAULT_SLIT_PARAMS,
): number {
  const peakAmps = evaluateSlitAmplitudes(xPeakM, params);
  const troughAmps = evaluateSlitAmplitudes(xTroughM, params);
  const envPeak = peakAmps.i1 + peakAmps.i2;
  const envTrough = troughAmps.i1 + troughAmps.i2;
  if (envPeak <= 0 || envTrough <= 0) {
    return 0;
  }
  const rPeak = evaluateIntensityAtX(xPeakM, config, params) / envPeak;
  const rTrough = evaluateIntensityAtX(xTroughM, config, params) / envTrough;
  const denom = rPeak + rTrough;
  if (denom <= 0) {
    return 0;
  }
  return Math.max(0, (rPeak - rTrough) / denom);
}

/**
 * Plateau-aware peak detector safe for even symmetric bin counts (e.g. N=256 where bins 127 & 128 tie at x=0).
 */
export function findIntensityPeaks(
  binCentersM: Float64Array,
  intensities: Float64Array,
  tieTolerance = 1e-12,
  minHeight = 0,
): PeakInfo[] {
  const n = intensities.length;
  if (n !== binCentersM.length || n < 3) {
    return [];
  }
  const peaks: PeakInfo[] = [];
  let i = 1;
  while (i < n - 1) {
    // Expand flat plateau of equal values within tolerance.
    const start = i;
    let end = i;
    while (end + 1 < n - 1 && Math.abs(intensities[end + 1] - intensities[start]) <= tieTolerance) {
      end += 1;
    }
    const leftVal = intensities[start - 1];
    const rightVal = intensities[end + 1];
    const plateauVal = intensities[start];
    if (plateauVal > leftVal + tieTolerance && plateauVal > rightVal + tieTolerance && plateauVal >= minHeight) {
      const centerIndex = (start + end) / 2;
      const xM = 0.5 * (binCentersM[start] + binCentersM[end]);
      peaks.push({
        startIndex: start,
        endIndex: end,
        centerIndex,
        xM,
        intensity: plateauVal,
      });
    }
    i = end + 1;
  }
  return peaks;
}

/** Total Variation Distance between two discrete PMFs: 0.5 * sum |p_i - q_i|. */
export function totalVariationDistance(pmfA: ArrayLike<number>, pmfB: ArrayLike<number>): number {
  if (pmfA.length !== pmfB.length) {
    throw new RangeError(`PMF length mismatch: ${pmfA.length} vs ${pmfB.length}`);
  }
  let sumAbs = 0;
  for (let i = 0; i < pmfA.length; i += 1) {
    sumAbs += Math.abs(pmfA[i] - pmfB[i]);
  }
  return 0.5 * sumAbs;
}

/** Resample histogram counts (e.g. 256 bins) cleanly into a smaller display bin count (e.g. 64) for SVG plots. */
export function downsampleHistogram(counts: ArrayLike<number>, targetBins: number): number[] {
  const n = counts.length;
  if (!Number.isInteger(targetBins) || targetBins < 1 || targetBins > n) {
    throw new RangeError(`Invalid targetBins=${targetBins} for input length ${n}`);
  }
  const result = new Array<number>(targetBins).fill(0);
  for (let i = 0; i < n; i += 1) {
    const dest = Math.min(targetBins - 1, Math.floor((i * targetBins) / n));
    result[dest] += counts[i];
  }
  return result;
}

/** Compute non-relativistic and relativistic electron kinetic energy (eV) from de Broglie wavelength (m). */
export function electronKineticEnergyEV(wavelengthM: number = DEFAULT_SLIT_PARAMS.wavelengthM): {
  momentumKgMs: number;
  kineticEnergyNonRelEV: number;
  kineticEnergyRelEV: number;
} {
  if (!Number.isFinite(wavelengthM) || wavelengthM <= 0) {
    throw new RangeError(`wavelengthM must be finite and > 0; received ${wavelengthM}`);
  }
  const p = PLANCK_H / wavelengthM;
  const kNrJ = (p * p) / (2 * ELECTRON_MASS_KG);
  const mc2 = ELECTRON_MASS_KG * SPEED_OF_LIGHT * SPEED_OF_LIGHT;
  const kRelJ = Math.hypot(p * SPEED_OF_LIGHT, mc2) - mc2;
  return {
    momentumKgMs: p,
    kineticEnergyNonRelEV: kNrJ / ELEMENTARY_CHARGE,
    kineticEnergyRelEV: kRelJ / ELEMENTARY_CHARGE,
  };
}
