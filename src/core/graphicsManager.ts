// Low/Medium/High/Auto graphics presets with rolling 60-frame hysteresis stepping.
// Tuned for Intel i5-1335U / Iris Xe integrated graphics and Android smartphones.

import type { WebGLRenderer } from 'three';
import type { GraphicsPreset } from '../physics/resultsDb';
import type {
  EffectiveQuality,
  GraphicsManagerApi,
  GraphicsQualityConfig,
  GraphicsStats,
} from './types';

export const QUALITY_PRESETS: Readonly<Record<EffectiveQuality, Readonly<GraphicsQualityConfig>>> =
  Object.freeze({
    low: Object.freeze({
      quality: 'low',
      pixelRatioCap: 1.0,
      shadowMapSize: 0,
      shadowsEnabled: false,
      shadowType: 'none',
      dustParticleScale: 0.35,
      dustCount: 90,
      rainDropsEnabled: false,
      pmremEnabled: false,
      volumetricShaftsEnabled: false,
      chartThrottleMs: 150,
    }),
    medium: Object.freeze({
      quality: 'medium',
      pixelRatioCap: 1.25,
      shadowMapSize: 1024,
      shadowsEnabled: true,
      shadowType: 'pcf',
      dustParticleScale: 0.7,
      dustCount: 220,
      rainDropsEnabled: true,
      pmremEnabled: false,
      volumetricShaftsEnabled: false,
      chartThrottleMs: 66,
    }),
    high: Object.freeze({
      quality: 'high',
      pixelRatioCap: 2.0,
      shadowMapSize: 2048,
      shadowsEnabled: true,
      shadowType: 'pcf-soft',
      dustParticleScale: 1.0,
      dustCount: 420,
      rainDropsEnabled: true,
      pmremEnabled: true,
      volumetricShaftsEnabled: true,
      chartThrottleMs: 33,
    }),
  });

const WINDOW_SIZE = 60;
const AUTO_DOWN_THRESHOLD_MS = 38; // ~26.3 FPS sustained
const AUTO_UP_THRESHOLD_MS = 14.5; // ~69 FPS sustained

function detectInitialAutoQuality(): EffectiveQuality {
  if (typeof window === 'undefined') return 'medium';
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const narrowViewport = window.innerWidth > 0 && window.innerWidth <= 768;
  return coarsePointer || narrowViewport ? 'low' : 'medium';
}

export function createGraphicsManager(initialPreset: GraphicsPreset = 'auto'): GraphicsManagerApi {
  let configuredPreset: GraphicsPreset = initialPreset;
  let effectiveQuality: EffectiveQuality =
    initialPreset === 'auto' ? detectInitialAutoQuality() : initialPreset;
  let autoSteppedOnce = false;

  const frameTimesMs: number[] = [];
  let attachedRenderer: WebGLRenderer | null = null;
  const listeners = new Set<(effective: EffectiveQuality) => void>();

  const applyToRenderer = (): void => {
    if (!attachedRenderer) return;
    const cfg = QUALITY_PRESETS[effectiveQuality];
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    attachedRenderer.setPixelRatio(Math.min(dpr, cfg.pixelRatioCap));
    attachedRenderer.shadowMap.enabled = cfg.shadowsEnabled;
    if (cfg.shadowType === 'pcf-soft') {
      // Three.js PCFSoftShadowMap enum value = 2
      attachedRenderer.shadowMap.type = 2;
    } else if (cfg.shadowType === 'pcf') {
      // Three.js PCFShadowMap enum value = 1
      attachedRenderer.shadowMap.type = 1;
    }
    attachedRenderer.shadowMap.needsUpdate = true;
  };

  const notify = (): void => {
    for (const cb of listeners) {
      cb(effectiveQuality);
    }
  };

  const setEffective = (next: EffectiveQuality): void => {
    if (next === effectiveQuality) return;
    effectiveQuality = next;
    applyToRenderer();
    notify();
  };

  const getAvgFrameMs = (): number => {
    if (frameTimesMs.length === 0) return 16.67;
    let sum = 0;
    for (let i = 0; i < frameTimesMs.length; i += 1) {
      sum += frameTimesMs[i];
    }
    return sum / frameTimesMs.length;
  };

  return {
    getConfiguredPreset(): GraphicsPreset {
      return configuredPreset;
    },

    getEffectiveQuality(): EffectiveQuality {
      return effectiveQuality;
    },

    getQualityConfig(): GraphicsQualityConfig {
      return { ...QUALITY_PRESETS[effectiveQuality] };
    },

    setPreset(preset: GraphicsPreset): void {
      configuredPreset = preset;
      autoSteppedOnce = false;
      frameTimesMs.length = 0;
      if (preset === 'auto') {
        setEffective(detectInitialAutoQuality());
      } else {
        setEffective(preset);
      }
      applyToRenderer();
    },

    attachRenderer(renderer: WebGLRenderer): void {
      attachedRenderer = renderer;
      applyToRenderer();
    },

    sampleFrame(dtSec: number): void {
      if (!Number.isFinite(dtSec) || dtSec <= 0) return;
      // Ignore massive background-tab pauses so Auto preset doesn't misfire.
      const frameMs = Math.min(250, dtSec * 1000);
      frameTimesMs.push(frameMs);
      if (frameTimesMs.length > WINDOW_SIZE) {
        frameTimesMs.shift();
      }

      if (configuredPreset !== 'auto' || autoSteppedOnce || frameTimesMs.length < WINDOW_SIZE) {
        return;
      }

      const avg = getAvgFrameMs();
      if (avg > AUTO_DOWN_THRESHOLD_MS) {
        if (effectiveQuality === 'high') {
          autoSteppedOnce = true;
          setEffective('medium');
        } else if (effectiveQuality === 'medium') {
          autoSteppedOnce = true;
          setEffective('low');
        }
      } else if (avg < AUTO_UP_THRESHOLD_MS) {
        if (effectiveQuality === 'low') {
          autoSteppedOnce = true;
          setEffective('medium');
        } else if (effectiveQuality === 'medium') {
          autoSteppedOnce = true;
          setEffective('high');
        }
      }
    },

    getStats(): GraphicsStats {
      const avgFrameMs = getAvgFrameMs();
      const fps = avgFrameMs > 0 ? Math.min(240, 1000 / avgFrameMs) : 0;
      const drawCalls = attachedRenderer?.info.render.calls ?? 0;
      const triangles = attachedRenderer?.info.render.triangles ?? 0;
      const pixelRatio = attachedRenderer?.getPixelRatio() ?? 1;
      return {
        fps: Math.round(fps * 10) / 10,
        avgFrameMs: Math.round(avgFrameMs * 100) / 100,
        drawCalls,
        triangles,
        pixelRatio,
      };
    },

    getShadowMapSize(): 0 | 1024 | 2048 {
      return QUALITY_PRESETS[effectiveQuality].shadowMapSize;
    },

    getDustParticleScale(): number {
      return QUALITY_PRESETS[effectiveQuality].dustParticleScale;
    },

    getChartThrottleMs(): number {
      return QUALITY_PRESETS[effectiveQuality].chartThrottleMs;
    },

    onQualityChange(cb: (effective: EffectiveQuality) => void): () => void {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },

    dispose(): void {
      listeners.clear();
      attachedRenderer = null;
      frameTimesMs.length = 0;
    },
  };
}
