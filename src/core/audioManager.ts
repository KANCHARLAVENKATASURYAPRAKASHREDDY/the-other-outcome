// Procedural Web Audio API synthesizer for environmental ambience and foley.
// 100% offline, zero external audio assets, safe no-op when AudioContext is unavailable.

import type { AmbienceProfile, AudioManagerApi } from './types';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number, pink: boolean): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (!pink) {
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  // Paul Kellet pink noise filter.
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
    b6 = white * 0.115926;
  }
  return buffer;
}

export function createAudioManager(): AudioManagerApi {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let sfxGain: GainNode | null = null;
  let ambienceGain: GainNode | null = null;
  let whiteNoiseBuffer: AudioBuffer | null = null;
  let pinkNoiseBuffer: AudioBuffer | null = null;

  let ambienceNodes: AudioNode[] = [];
  let ambienceProfile: AmbienceProfile = 'none';
  let clockTimer: ReturnType<typeof setInterval> | null = null;
  let clockMultiplier = 1.0;
  let tickFlip = false;

  let masterVolume = 0.8;
  let sfxVolume = 0.75;
  let sfxMuted = false;

  const updateGains = (): void => {
    if (!ctx || !masterGain || !sfxGain || !ambienceGain) return;
    const t = ctx.currentTime;
    const effectiveSfx = sfxMuted ? 0 : sfxVolume;
    masterGain.gain.setTargetAtTime(masterVolume, t, 0.04);
    sfxGain.gain.setTargetAtTime(effectiveSfx, t, 0.04);
    ambienceGain.gain.setTargetAtTime(effectiveSfx * 0.5, t, 0.18);
  };

  const ensureContext = (): AudioContext | null => {
    if (ctx) return ctx;
    if (typeof window === 'undefined') return null;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      ctx = new AudioCtor();
      masterGain = ctx.createGain();
      sfxGain = ctx.createGain();
      ambienceGain = ctx.createGain();
      sfxGain.connect(masterGain);
      ambienceGain.connect(masterGain);
      masterGain.connect(ctx.destination);
      whiteNoiseBuffer = createNoiseBuffer(ctx, 1.5, false);
      pinkNoiseBuffer = createNoiseBuffer(ctx, 3.0, true);
      updateGains();
      return ctx;
    } catch {
      ctx = null;
      return null;
    }
  };

  const connectPanned = (node: AudioNode, target: AudioNode, pan?: number): void => {
    if (!ctx) return;
    if (typeof ctx.createStereoPanner === 'function' && pan !== undefined) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      node.connect(panner);
      panner.connect(target);
    } else {
      node.connect(target);
    }
  };

  const stopAmbienceNodes = (): void => {
    if (clockTimer !== null) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
    for (const node of ambienceNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore nodes already stopped.
      }
    }
    ambienceNodes = [];
  };

  const startClockLoop = (): void => {
    if (clockTimer !== null) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
    if (ambienceProfile !== 'study-rain' && ambienceProfile !== 'lab-vintage') {
      return;
    }
    const intervalMs = Math.max(260, Math.round(1000 / Math.max(0.4, clockMultiplier)));
    clockTimer = setInterval(() => {
      if (ctx && ctx.state === 'running' && !sfxMuted) {
        api.playClockTick(0.35);
      }
    }, intervalMs);
  };

  const buildAmbience = (): void => {
    stopAmbienceNodes();
    if (!ctx || !ambienceGain || ambienceProfile === 'none') return;

    if (ambienceProfile === 'study-rain' && pinkNoiseBuffer) {
      // Filtered pink noise with slow wind-gust LFO for rain on leaded window glass.
      const src = ctx.createBufferSource();
      src.buffer = pinkNoiseBuffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 920;
      filter.Q.value = 0.65;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.085;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.24;

      src.connect(filter);
      filter.connect(bedGain);
      connectPanned(bedGain, ambienceGain, 0.35);

      src.start();
      lfo.start();
      ambienceNodes.push(src, filter, lfo, lfoGain, bedGain);
      startClockLoop();
      return;
    }

    if (ambienceProfile === 'lab-vintage' && pinkNoiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = pinkNoiseBuffer;
      src.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;

      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.14;

      src.connect(lp);
      lp.connect(bedGain);
      bedGain.connect(ambienceGain);
      src.start();
      ambienceNodes.push(src, lp, bedGain);
      startClockLoop();
      return;
    }

    if (ambienceProfile === 'cleanroom-hvac' && pinkNoiseBuffer) {
      // Subtle muted HVAC air-handling hum (non-harsh, precision laboratory atmosphere).
      const src = ctx.createBufferSource();
      src.buffer = pinkNoiseBuffer;
      src.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 210;

      const hum = ctx.createOscillator();
      hum.type = 'sine';
      hum.frequency.value = 60;
      const humGain = ctx.createGain();
      humGain.gain.value = 0.018;

      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.18;

      src.connect(lp);
      lp.connect(bedGain);
      bedGain.connect(ambienceGain);
      hum.connect(humGain);
      humGain.connect(ambienceGain);

      src.start();
      hum.start();
      ambienceNodes.push(src, lp, bedGain, hum, humGain);
    }
  };

  const api: AudioManagerApi = {
    async unlock(): Promise<void> {
      const c = ensureContext();
      if (!c) return;
      if (c.state === 'suspended') {
        try {
          await c.resume();
        } catch {
          return;
        }
      }
      if (ambienceProfile !== 'none' && ambienceNodes.length === 0) {
        buildAmbience();
      }
    },

    setMasterVolume(v: number): void {
      masterVolume = clamp(v, 0, 1);
      updateGains();
    },

    setSfxVolume(v: number): void {
      sfxVolume = clamp(v, 0, 1);
      updateGains();
    },

    setSfxMuted(m: boolean): void {
      sfxMuted = m;
      updateGains();
    },

    setAmbience(profile: AmbienceProfile): void {
      if (profile === ambienceProfile && ambienceNodes.length > 0) return;
      ambienceProfile = profile;
      if (ctx && ctx.state === 'running') {
        buildAmbience();
      } else {
        stopAmbienceNodes();
      }
    },

    setClockRate(multiplier: number): void {
      clockMultiplier = clamp(multiplier, 0.4, 3.0);
      if (clockTimer !== null) {
        startClockLoop();
      }
    },

    playClockTick(pan = 0.35): void {
      if (!ctx || !sfxGain || sfxMuted || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      tickFlip = !tickFlip;

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(tickFlip ? 1180 : 980, t);
      osc.frequency.exponentialRampToValueAtTime(240, t + 0.022);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.09, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);

      osc.connect(env);
      connectPanned(env, sfxGain, pan);
      osc.start(t);
      osc.stop(t + 0.04);
    },

    playGeigerClick(intensity = 1.0, pan = 0): void {
      if (!ctx || !sfxGain || !whiteNoiseBuffer || sfxMuted || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = whiteNoiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 3400 + Math.random() * 900;
      hp.Q.value = 2.2;

      const env = ctx.createGain();
      const peak = clamp(intensity, 0.2, 1.5) * 0.24;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak, t + 0.001);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);

      src.connect(hp);
      hp.connect(env);
      connectPanned(env, sfxGain, pan);
      src.start(t, Math.random() * 0.5, 0.02);
    },

    playSwitchClack(heavy = false): void {
      if (!ctx || !sfxGain || !whiteNoiseBuffer || sfxMuted || ctx.state !== 'running') return;
      const t = ctx.currentTime;

      const body = ctx.createOscillator();
      body.type = 'square';
      body.frequency.setValueAtTime(heavy ? 185 : 310, t);
      body.frequency.exponentialRampToValueAtTime(heavy ? 62 : 95, t + 0.045);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = heavy ? 520 : 900;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(heavy ? 0.28 : 0.16, t + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.08 : 0.045));

      body.connect(lp);
      lp.connect(env);
      env.connect(sfxGain);
      body.start(t);
      body.stop(t + 0.09);

      const click = ctx.createBufferSource();
      click.buffer = whiteNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      const cEnv = ctx.createGain();
      cEnv.gain.setValueAtTime(0.0001, t);
      cEnv.gain.linearRampToValueAtTime(0.18, t + 0.002);
      cEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);
      click.connect(bp);
      bp.connect(cEnv);
      cEnv.connect(sfxGain);
      click.start(t, Math.random() * 0.3, 0.025);
    },

    playLidCreak(opening: boolean): void {
      if (!ctx || !sfxGain || sfxMuted || ctx.state !== 'running') return;
      const t = ctx.currentTime;

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(opening ? 145 : 225, t);
      osc.frequency.linearRampToValueAtTime(opening ? 240 : 120, t + 0.28);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 420;
      bp.Q.value = 4.0;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.085, t + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);

      osc.connect(bp);
      bp.connect(env);
      env.connect(sfxGain);
      osc.start(t);
      osc.stop(t + 0.35);

      if (!opening) {
        // Soft wooden lid closing thud.
        const thud = ctx.createOscillator();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(118, t + 0.26);
        thud.frequency.exponentialRampToValueAtTime(42, t + 0.42);
        const tEnv = ctx.createGain();
        tEnv.gain.setValueAtTime(0.0001, t + 0.26);
        tEnv.gain.linearRampToValueAtTime(0.24, t + 0.27);
        tEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);
        thud.connect(tEnv);
        tEnv.connect(sfxGain);
        thud.start(t + 0.26);
        thud.stop(t + 0.46);
      }
    },

    playPageTurn(): void {
      if (!ctx || !sfxGain || !pinkNoiseBuffer || sfxMuted || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = pinkNoiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(850, t);
      bp.frequency.exponentialRampToValueAtTime(2200, t + 0.14);
      bp.Q.value = 1.4;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.24, t + 0.035);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

      src.connect(bp);
      bp.connect(env);
      env.connect(sfxGain);
      src.start(t, Math.random() * 0.6, 0.25);
    },

    playGlassClink(): void {
      if (!ctx || !sfxGain || sfxMuted || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      for (const [freq, gainPeak, dur] of [
        [2180, 0.09, 0.22],
        [3410, 0.05, 0.16],
      ] as const) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(gainPeak, t + 0.003);
        env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(env);
        env.connect(sfxGain);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      }
    },

    playCableLatch(): void {
      if (!ctx || !sfxGain || sfxMuted || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, t);
      osc.frequency.exponentialRampToValueAtTime(165, t + 0.06);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.22, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      osc.connect(env);
      env.connect(sfxGain);
      osc.start(t);
      osc.stop(t + 0.095);
    },

    playElectronPing(normX: number): void {
      if (!ctx || !sfxGain || sfxMuted || ctx.state !== 'running') return;
      const clampedX = clamp(normX, -1, 1);
      const t = ctx.currentTime;
      // Subtle crystalline ping softly pitched by normalized impact coordinate x.
      const freq = 520 + (clampedX + 1) * 185;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.045, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);

      osc.connect(env);
      connectPanned(env, sfxGain, clampedX * 0.65);
      osc.start(t);
      osc.stop(t + 0.065);
    },

    playLampFlicker(): void {
      if (!ctx || !sfxGain || sfxMuted || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(118, t);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 180;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.06, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      env.gain.linearRampToValueAtTime(0.04, t + 0.075);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      osc.connect(bp);
      bp.connect(env);
      env.connect(sfxGain);
      osc.start(t);
      osc.stop(t + 0.16);
    },

    playBranchReveal(): void {
      if (!ctx || !sfxGain || sfxMuted || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      for (const [freq, pan] of [
        [220, -0.4],
        [330, 0.0],
        [440, 0.4],
      ] as const) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.055, t + 0.35);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
        osc.connect(env);
        connectPanned(env, sfxGain, pan);
        osc.start(t);
        osc.stop(t + 1.9);
      }
    },

    dispose(): void {
      stopAmbienceNodes();
      if (ctx) {
        try {
          void ctx.close();
        } catch {
          // Ignore close errors.
        }
        ctx = null;
      }
      masterGain = null;
      sfxGain = null;
      ambienceGain = null;
      whiteNoiseBuffer = null;
      pinkNoiseBuffer = null;
    },
  };

  return api;
}
