// Procedural PBR CanvasTexture generators for THE OTHER OUTCOME.
// 100% offline, zero external texture assets, deterministic noise for reproducible craft.

import * as THREE from 'three';
import type { CatOutcome, ChapterId } from '../physics/resultsDb';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/** Deterministic PRNG for procedural grain and wear patterns. */
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for procedural texture.');
  }
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  opts: {
    srgb?: boolean;
    repeat?: [number, number];
    anisotropy?: number;
    wrap?: THREE.Wrapping;
  } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  const wrap = opts.wrap ?? THREE.RepeatWrapping;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  if (opts.repeat) {
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  tex.anisotropy = opts.anisotropy ?? 4;
  tex.needsUpdate = true;
  return tex;
}

function bundleSet(
  map: THREE.CanvasTexture,
  bumpMap: THREE.CanvasTexture,
  roughnessMap: THREE.CanvasTexture,
): PbrTextureSet {
  return {
    map,
    bumpMap,
    roughnessMap,
    dispose() {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Oiled European walnut wood planks (albedo, bump, roughness). */
export function createWalnutTextureSet(
  width = 512,
  height = 512,
  repeat: [number, number] = [2, 2],
  seed = 1935,
): PbrTextureSet {
  const rng = makeRng(seed);
  const [albedoC, aCtx] = makeCanvas(width, height);
  const [bumpC, bCtx] = makeCanvas(width, height);
  const [roughC, rCtx] = makeCanvas(width, height);

  aCtx.fillStyle = '#3b281c';
  aCtx.fillRect(0, 0, width, height);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, width, height);
  rCtx.fillStyle = '#929292';
  rCtx.fillRect(0, 0, width, height);

  const plankCount = 4;
  const plankH = height / plankCount;
  for (let p = 0; p < plankCount; p += 1) {
    const y0 = p * plankH;
    const shade = (rng() - 0.5) * 18;
    const baseR = Math.round(62 + shade);
    const baseG = Math.round(42 + shade * 0.72);
    const baseB = Math.round(28 + shade * 0.48);

    aCtx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    aCtx.fillRect(0, y0, width, plankH);

    // Subtle oiled varnish variation per plank.
    const roughBase = Math.round(115 + (rng() - 0.5) * 34);
    rCtx.fillStyle = `rgb(${roughBase},${roughBase},${roughBase})`;
    rCtx.fillRect(0, y0, width, plankH);

    // Longitudinal grain fibers and gentle figure waves.
    const phase = rng() * Math.PI * 2;
    const freq = 0.012 + rng() * 0.015;
    for (let i = 0; i < 62; i += 1) {
      const ly = y0 + rng() * plankH;
      const dark = rng() > 0.35;
      const alpha = 0.06 + rng() * 0.14;
      aCtx.strokeStyle = dark
        ? `rgba(24, 14, 9, ${alpha.toFixed(3)})`
        : `rgba(116, 80, 50, ${(alpha * 0.65).toFixed(3)})`;
      aCtx.lineWidth = 0.8 + rng() * 1.9;
      aCtx.beginPath();
      for (let x = 0; x <= width; x += 16) {
        const wave = Math.sin(x * freq + phase + i * 0.23) * (2.5 + rng() * 2.0);
        const y = Math.max(y0 + 1, Math.min(y0 + plankH - 1, ly + wave));
        if (x === 0) aCtx.moveTo(x, y);
        else aCtx.lineTo(x, y);
      }
      aCtx.stroke();

      const bVal = dark ? 112 : 146;
      bCtx.strokeStyle = `rgba(${bVal},${bVal},${bVal},0.16)`;
      bCtx.lineWidth = 1;
      bCtx.stroke();
    }

    // Soft bevel seam between planks.
    aCtx.fillStyle = 'rgba(14, 9, 6, 0.72)';
    aCtx.fillRect(0, y0, width, 2);
    aCtx.fillStyle = 'rgba(120, 86, 56, 0.18)';
    aCtx.fillRect(0, y0 + 2, width, 1.5);
    bCtx.fillStyle = '#383838';
    bCtx.fillRect(0, y0, width, 3);
    rCtx.fillStyle = '#cfcfcf';
    rCtx.fillRect(0, y0, width, 3);
  }

  return bundleSet(
    finalizeTexture(albedoC, { srgb: true, repeat }),
    finalizeTexture(bumpC, { repeat }),
    finalizeTexture(roughC, { repeat }),
  );
}

/** Warm oak herringbone parquet floor. */
export function createParquetTextureSet(repeat: [number, number] = [4, 4]): PbrTextureSet {
  const size = 512;
  const rng = makeRng(2107);
  const [albedoC, aCtx] = makeCanvas(size, size);
  const [bumpC, bCtx] = makeCanvas(size, size);
  const [roughC, rCtx] = makeCanvas(size, size);

  aCtx.fillStyle = '#2d1f15';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#555555';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(0, 0, size, size);

  const cols = 4;
  const rows = 8;
  const tileW = size / cols;
  const tileH = size / rows;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = c * tileW;
      const y = r * tileH;
      const isAlt = (r + c) % 2 === 0;
      const tone = (rng() - 0.5) * 20 + (isAlt ? 6 : -6);
      const red = Math.round(76 + tone);
      const green = Math.round(52 + tone * 0.7);
      const blue = Math.round(33 + tone * 0.45);

      aCtx.fillStyle = `rgb(${red},${green},${blue})`;
      aCtx.fillRect(x + 1.5, y + 1.5, tileW - 3, tileH - 3);

      const roughV = Math.round(122 + (rng() - 0.5) * 32 + (isAlt ? -8 : 10));
      rCtx.fillStyle = `rgb(${roughV},${roughV},${roughV})`;
      rCtx.fillRect(x + 1.5, y + 1.5, tileW - 3, tileH - 3);

      bCtx.fillStyle = isAlt ? '#929292' : '#858585';
      bCtx.fillRect(x + 2, y + 2, tileW - 4, tileH - 4);

      // Subtle directional oak grain strokes.
      aCtx.strokeStyle = 'rgba(26, 17, 10, 0.22)';
      aCtx.lineWidth = 1;
      for (let g = 0; g < 9; g += 1) {
        const gy = y + 4 + (g / 9) * (tileH - 8) + (rng() - 0.5) * 2;
        aCtx.beginPath();
        aCtx.moveTo(x + 2, gy);
        aCtx.lineTo(x + tileW - 2, gy + (rng() - 0.5) * 2.5);
        aCtx.stroke();
      }
    }
  }

  return bundleSet(
    finalizeTexture(albedoC, { srgb: true, repeat }),
    finalizeTexture(bumpC, { repeat }),
    finalizeTexture(roughC, { repeat }),
  );
}

/** Aged Vienna plaster wall with subtle trowel texture and warm vertical vignette. */
export function createPlasterWallTextureSet(
  baseHex = '#4a4136',
  repeat: [number, number] = [2, 1],
): PbrTextureSet {
  const size = 512;
  const rng = makeRng(1887);
  const [albedoC, aCtx] = makeCanvas(size, size);
  const [bumpC, bCtx] = makeCanvas(size, size);
  const [roughC, rCtx] = makeCanvas(size, size);

  const grad = aCtx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#3a3229');
  grad.addColorStop(0.28, baseHex);
  grad.addColorStop(0.84, '#463d32');
  grad.addColorStop(1, '#312a22');
  aCtx.fillStyle = grad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dedede';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i += 1) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 10 + rng() * 34;
    const light = rng() > 0.5;
    aCtx.fillStyle = light ? 'rgba(218, 198, 168, 0.024)' : 'rgba(20, 16, 12, 0.03)';
    aCtx.beginPath();
    aCtx.arc(x, y, rad, 0, Math.PI * 2);
    aCtx.fill();

    const bv = light ? 138 : 118;
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.06)`;
    bCtx.beginPath();
    bCtx.arc(x, y, rad * 0.7, 0, Math.PI * 2);
    bCtx.fill();
  }

  return bundleSet(
    finalizeTexture(albedoC, { srgb: true, repeat }),
    finalizeTexture(bumpC, { repeat }),
    finalizeTexture(roughC, { repeat }),
  );
}

/** Slate-green chalkboard with chalk smudges and authentic quantum mechanics equations. */
export function createChalkboardTexture(variant: 'intro' | 'ch1' | 'ch3' = 'intro'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 512);
  const rng = makeRng(variant === 'ch1' ? 1936 : variant === 'ch3' ? 1927 : 1935);

  const bg = ctx.createLinearGradient(0, 0, 1024, 512);
  bg.addColorStop(0, '#1f2f27');
  bg.addColorStop(0.5, '#24362d');
  bg.addColorStop(1, '#1a2821');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft chalk dust haze from erased derivations.
  for (let i = 0; i < 42; i += 1) {
    const x = rng() * 1024;
    const y = rng() * 512;
    const rx = 50 + rng() * 130;
    const ry = 20 + rng() * 60;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rng() - 0.5) * 0.25);
    ctx.fillStyle = `rgba(224, 232, 226, ${(0.012 + rng() * 0.025).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Slight wooden dust rail vignette along bottom edge.
  const botGrad = ctx.createLinearGradient(0, 440, 0, 512);
  botGrad.addColorStop(0, 'rgba(0,0,0,0)');
  botGrad.addColorStop(1, 'rgba(235, 235, 224, 0.1)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, 440, 1024, 72);

  ctx.textBaseline = 'top';
  const chalk = (alpha = 0.84) => `rgba(236, 234, 222, ${alpha})`;
  const chalkWarm = (alpha = 0.72) => `rgba(244, 214, 158, ${alpha})`;

  // Title margin.
  ctx.font = 'italic 26px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillStyle = chalkWarm(0.76);
  ctx.fillText(
    variant === 'ch3'
      ? 'Bohr · Heisenberg — Complementarity & Born Rule'
      : variant === 'ch1'
        ? 'Die Naturwissenschaften, 1935 — Thought Experiment'
        : 'Wien, 1935 — Wave Mechanics & Observation',
    44,
    30,
  );
  ctx.strokeStyle = chalk(0.32);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(44, 68);
  ctx.lineTo(580, 66);
  ctx.stroke();

  // Main equations.
  ctx.font = '32px "Liberation Serif", Georgia, serif';
  ctx.fillStyle = chalk(0.86);
  ctx.fillText('iℏ ∂/∂t |Ψ(t)⟩  =  Ĥ |Ψ(t)⟩', 52, 98);

  ctx.font = '24px "Liberation Serif", Georgia, serif';
  ctx.fillStyle = chalk(0.78);
  ctx.fillText(
    variant === 'ch1'
      ? '|ψ(t)⟩  =  α|undecayed, intact⟩  +  β|decayed, triggered⟩'
      : '|Ψ⟩  =  α |undecayed, alive⟩  +  β |decayed, dead⟩',
    52,
    168,
  );

  ctx.font = '23px "Liberation Mono", "DejaVu Sans Mono", monospace';
  ctx.fillStyle = chalkWarm(0.8);
  ctx.fillText('P(t) = 1 − 2^(−t/T½)        λ = ln 2 / T½', 52, 238);

  ctx.fillStyle = chalk(0.74);
  ctx.fillText(
    variant === 'ch1'
      ? 'ρ_cat = Tr_E(|Ψ⟩⟨Ψ|)   (paper analysis only)'
      : '|α|² + |β|² = 1       P(m) = |⟨m|ψ⟩|²',
    52,
    302,
  );
  ctx.fillText(variant === 'ch1' ? 'No real cat used · 1935 reductio' : 'V² + D² ≤ 1', 52, 366);

  // Chalk sketch: gentle wave packet + double-slit arcs on right side.
  ctx.strokeStyle = chalk(0.68);
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= 290; x += 3) {
    const u = (x - 145) / 56;
    const env = Math.exp(-u * u);
    const y = 175 - Math.sin(x * 0.16) * env * 58;
    if (x === 0) ctx.moveTo(676 + x, y);
    else ctx.lineTo(676 + x, y);
  }
  ctx.stroke();

  // Baseline axis under wave packet.
  ctx.strokeStyle = chalk(0.38);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(664, 175);
  ctx.lineTo(976, 175);
  ctx.stroke();

  // Marginal decay curve sketch bottom right.
  ctx.strokeStyle = chalk(0.42);
  ctx.beginPath();
  ctx.moveTo(690, 290);
  ctx.lineTo(690, 425);
  ctx.lineTo(958, 425);
  ctx.stroke();

  ctx.strokeStyle = chalkWarm(0.76);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let i = 0; i <= 80; i += 1) {
    const frac = i / 80;
    const px = 690 + frac * 255;
    const py = 425 - Math.pow(0.5, frac * 3.0) * 120;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  ctx.font = 'italic 19px "Liberation Serif", Georgia, serif';
  ctx.fillStyle = chalk(0.62);
  ctx.fillText('N(t)/N₀ = 2^(−t/T½)', 790, 296);
  ctx.fillText('T½', 772, 434);

  // Subtle question written lower left.
  ctx.font = 'italic 24px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillStyle = chalk(0.58);
  ctx.fillText('“Where does the quantum world end?”', 52, 434);

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Brushed antique brass PBR set. */
export function createBrushedBrassTextureSet(): PbrTextureSet {
  const size = 256;
  const rng = makeRng(3141);
  const [albedoC, aCtx] = makeCanvas(size, size);
  const [bumpC, bCtx] = makeCanvas(size, size);
  const [roughC, rCtx] = makeCanvas(size, size);

  aCtx.fillStyle = '#b48d48';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#585858';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 1) {
    const v = (rng() - 0.5) * 16;
    aCtx.fillStyle = `rgba(${Math.round(186 + v)}, ${Math.round(145 + v * 0.8)}, ${Math.round(74 + v * 0.5)}, 0.4)`;
    aCtx.fillRect(0, y, size, 1);

    const b = Math.round(128 + (rng() - 0.5) * 28);
    bCtx.fillStyle = `rgb(${b},${b},${b})`;
    bCtx.fillRect(0, y, size, 1);

    const r = Math.round(86 + (rng() - 0.5) * 32);
    rCtx.fillStyle = `rgb(${r},${r},${r})`;
    rCtx.fillRect(0, y, size, 1);
  }

  // Subtle patina smudges.
  for (let i = 0; i < 24; i += 1) {
    aCtx.fillStyle = 'rgba(72, 52, 24, 0.08)';
    aCtx.beginPath();
    aCtx.arc(rng() * size, rng() * size, 10 + rng() * 24, 0, Math.PI * 2);
    aCtx.fill();
  }

  return bundleSet(
    finalizeTexture(albedoC, { srgb: true }),
    finalizeTexture(bumpC),
    finalizeTexture(roughC),
  );
}

/** Tapped stainless optical breadboard texture (reusable by Ch 04). */
export function createOpticalBreadboardTextureSet(repeat: [number, number] = [3, 2]): PbrTextureSet {
  const size = 256;
  const [albedoC, aCtx] = makeCanvas(size, size);
  const [bumpC, bCtx] = makeCanvas(size, size);
  const [roughC, rCtx] = makeCanvas(size, size);

  aCtx.fillStyle = '#adb6be';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#626262';
  rCtx.fillRect(0, 0, size, size);

  // Subtle brushed metal lines.
  const rng = makeRng(404);
  for (let y = 0; y < size; y += 2) {
    const shade = (rng() - 0.5) * 14;
    aCtx.fillStyle = `rgba(${Math.round(176 + shade)}, ${Math.round(184 + shade)}, ${Math.round(192 + shade)}, 0.4)`;
    aCtx.fillRect(0, y, size, 1);
  }

  // M6 tapped hole grid.
  const step = 32;
  for (let y = step / 2; y < size; y += step) {
    for (let x = step / 2; x < size; x += step) {
      aCtx.fillStyle = '#2f3740';
      aCtx.beginPath();
      aCtx.arc(x, y, 3.2, 0, Math.PI * 2);
      aCtx.fill();

      aCtx.strokeStyle = 'rgba(232, 238, 242, 0.55)';
      aCtx.lineWidth = 0.8;
      aCtx.beginPath();
      aCtx.arc(x, y, 4.1, 0, Math.PI * 2);
      aCtx.stroke();

      bCtx.fillStyle = '#181818';
      bCtx.beginPath();
      bCtx.arc(x, y, 3.6, 0, Math.PI * 2);
      bCtx.fill();

      rCtx.fillStyle = '#cfcfcf';
      rCtx.beginPath();
      rCtx.arc(x, y, 3.6, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  return bundleSet(
    finalizeTexture(albedoC, { srgb: true, repeat }),
    finalizeTexture(bumpC, { repeat }),
    finalizeTexture(roughC, { repeat }),
  );
}

/** Rain-streaked twilight window backdrop showing distant Vienna roofline & warm lamp bokeh. */
export function createRainGlassTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 768);
  const rng = makeRng(1939);

  // Overcast evening slate-indigo sky gradient (cool blue-slate, NOT purple!).
  const sky = ctx.createLinearGradient(0, 0, 0, 768);
  sky.addColorStop(0, '#131d27');
  sky.addColorStop(0.52, '#20303e');
  sky.addColorStop(0.82, '#2b3e4c');
  sky.addColorStop(1, '#18222a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 768);

  // Soft cloudy moonlight glow.
  const moonGlow = ctx.createRadialGradient(340, 170, 18, 340, 170, 210);
  moonGlow.addColorStop(0, 'rgba(186, 206, 224, 0.24)');
  moonGlow.addColorStop(1, 'rgba(186, 206, 224, 0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(0, 0, 512, 768);

  // Distant silhouette roofs / chimneys.
  ctx.fillStyle = '#0e151c';
  ctx.beginPath();
  ctx.moveTo(0, 768);
  ctx.lineTo(0, 540);
  ctx.lineTo(75, 510);
  ctx.lineTo(130, 548);
  ctx.lineTo(185, 502);
  ctx.lineTo(205, 442);
  ctx.lineTo(228, 442);
  ctx.lineTo(240, 496);
  ctx.lineTo(318, 520);
  ctx.lineTo(385, 488);
  ctx.lineTo(445, 535);
  ctx.lineTo(512, 510);
  ctx.lineTo(512, 768);
  ctx.closePath();
  ctx.fill();

  // Subtle warm distant streetlamp / apartment window bokeh.
  for (const [bx, by, br, alpha] of [
    [92, 622, 26, 0.28],
    [154, 650, 18, 0.22],
    [352, 608, 32, 0.26],
    [420, 646, 22, 0.18],
  ] as const) {
    const bokeh = ctx.createRadialGradient(bx, by, 2, bx, by, br);
    bokeh.addColorStop(0, `rgba(255, 208, 134, ${alpha})`);
    bokeh.addColorStop(1, 'rgba(255, 208, 134, 0)');
    ctx.fillStyle = bokeh;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // Diagonal rain streaks and glass droplets.
  for (let i = 0; i < 160; i += 1) {
    const x = rng() * 512;
    const y = rng() * 768;
    const len = 18 + rng() * 68;
    ctx.strokeStyle = `rgba(198, 214, 226, ${(0.08 + rng() * 0.16).toFixed(3)})`;
    ctx.lineWidth = 0.7 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - len * 0.08, y + len);
    ctx.stroke();
  }

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Fine cotton/linen rag archival paper texture. */
export function createParchmentTexture(size = 256): THREE.CanvasTexture {
  const rng = makeRng(1957);
  const [canvas, ctx] = makeCanvas(size, size);

  ctx.fillStyle = '#f0e6d5';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 500; i += 1) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(92, 74, 52, 0.032)' : 'rgba(255, 250, 240, 0.08)';
    ctx.fillRect(x, y, 2 + rng() * 14, 1);
  }

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.RepeatWrapping });
}

/**
 * High-resolution 2048×1024 open two-page archival notebook texture for the Intro Hub.
 * Right page displays the four crisp inked entries 01–04 with subtle saved completion badges.
 */
export function createIntroNotebookSpreadTexture(
  completed: ReadonlyArray<ChapterId> = [],
  ch1Outcome: CatOutcome | null = null,
): THREE.CanvasTexture {
  const W = 2048;
  const H = 1024;
  const rng = makeRng(909);
  const [canvas, ctx] = makeCanvas(W, H);

  // Warm parchment base.
  const base = ctx.createLinearGradient(0, 0, W, 0);
  base.addColorStop(0, '#e3d7c2');
  base.addColorStop(0.06, '#f1e8d8');
  base.addColorStop(0.46, '#ede2cf');
  base.addColorStop(0.5, '#b8a58a');
  base.addColorStop(0.54, '#ece1ce');
  base.addColorStop(0.94, '#f2eadc');
  base.addColorStop(1, '#dfd2bc');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // Delicate cotton paper speckles & age vignette.
  for (let i = 0; i < 1600; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(84, 65, 42, 0.03)' : 'rgba(255, 250, 242, 0.06)';
    ctx.fillRect(rng() * W, rng() * H, 2 + rng() * 5, 1.5);
  }

  // Faint ruled lines on right page.
  ctx.strokeStyle = 'rgba(116, 94, 62, 0.14)';
  ctx.lineWidth = 1.5;
  for (let y = 140; y < H - 80; y += 52) {
    ctx.beginPath();
    ctx.moveTo(1100, y);
    ctx.lineTo(1948, y);
    ctx.stroke();
  }

  // Stitched spine crease shadow down center.
  const gutter = ctx.createLinearGradient(W * 0.44, 0, W * 0.56, 0);
  gutter.addColorStop(0, 'rgba(38, 26, 16, 0)');
  gutter.addColorStop(0.5, 'rgba(38, 26, 16, 0.42)');
  gutter.addColorStop(1, 'rgba(38, 26, 16, 0)');
  ctx.fillStyle = gutter;
  ctx.fillRect(W * 0.44, 0, W * 0.12, H);

  // Binding stitch ticks.
  ctx.strokeStyle = 'rgba(66, 48, 32, 0.48)';
  ctx.lineWidth = 3;
  for (const sy of [190, 380, 620, 810]) {
    ctx.beginPath();
    ctx.moveTo(W / 2 - 4, sy);
    ctx.lineTo(W / 2 + 4, sy + 24);
    ctx.stroke();
  }

  // ── Left Page: Title Plate & Delicate Woodcut Double-Slit Sketch ──
  ctx.strokeStyle = 'rgba(122, 92, 40, 0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(110, 90, 820, 844);
  ctx.lineWidth = 1;
  ctx.strokeRect(122, 102, 796, 820);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7a5c28';
  ctx.font = '600 26px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('ARCHIVAL FIELD NOTES · 1935 — PRESENT', 520, 210);

  ctx.fillStyle = '#1d1b18';
  ctx.font = '600 72px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('THE OTHER', 520, 325);
  ctx.fillText('OUTCOME', 520, 405);

  ctx.fillStyle = '#4e463b';
  ctx.font = 'italic 36px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('“What is reality when nobody is watching?”', 520, 495);

  // Fine ink wavefront illustration (double-slit emblem).
  ctx.strokeStyle = '#3b2a1e';
  ctx.lineWidth = 3;
  for (const [x1, x2] of [
    [330, 410],
    [475, 565],
    [630, 710],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x1, 635);
    ctx.lineTo(x2, 635);
    ctx.stroke();
  }
  for (let r = 24; r <= 120; r += 24) {
    ctx.strokeStyle = `rgba(34, 51, 42, ${(0.55 - r / 260).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(442, 635, r, -Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(598, 635, r, -Math.PI, 0);
    ctx.stroke();
  }

  ctx.fillStyle = '#5c5346';
  ctx.font = 'italic 26px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('Four experiments where classical intuition breaks down.', 520, 815);

  // ── Right Page: Four Interactive Ink Entries ──
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7a5c28';
  ctx.font = '600 24px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('INDEX OF EXPERIENCES', 1120, 128);

  const entries: ReadonlyArray<{ id: ChapterId; num: string; title: string; meta: string }> = [
    { id: 'ch1', num: '01', title: 'The Unopened Box', meta: "Schrödinger's Cat · Vienna, 1935" },
    { id: 'ch2', num: '02', title: 'The Other Outcome', meta: 'Many-Worlds · Everett (1957)' },
    { id: 'ch3', num: '03', title: 'The Moment of Measurement', meta: 'Copenhagen · Bohr & Heisenberg' },
    { id: 'ch4', num: '04', title: 'The Disappearing Pattern', meta: 'Single-Electron Double-Slit Lab' },
  ];

  entries.forEach((entry, idx) => {
    const cy = 246 + idx * 172;
    const isDone = completed.includes(entry.id);

    ctx.strokeStyle = 'rgba(122, 92, 40, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(1120, cy + 72);
    ctx.lineTo(1920, cy + 72);
    ctx.stroke();

    ctx.fillStyle = '#7a5c28';
    ctx.font = '600 38px "JetBrains Mono", "Liberation Mono", monospace';
    ctx.fillText(`${entry.num} —`, 1126, cy - 16);

    ctx.fillStyle = '#1d1b18';
    ctx.font = '600 50px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
    ctx.fillText(entry.title, 1255, cy - 18);

    ctx.fillStyle = '#4e463b';
    ctx.font = 'italic 28px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
    ctx.fillText(entry.meta, 1255, cy + 32);

    if (entry.id === 'ch1' && ch1Outcome) {
      ctx.fillStyle = ch1Outcome === 'alive' ? '#265c3a' : '#8a3228';
      ctx.font = '600 21px "JetBrains Mono", "Liberation Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(ch1Outcome === 'alive' ? '[ALIVE]' : '[DEAD]', 1914, cy - 14);
      ctx.textAlign = 'left';
    } else if (isDone) {
      ctx.fillStyle = '#265c3a';
      ctx.font = '600 21px "JetBrains Mono", "Liberation Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText('[LOGGED]', 1914, cy - 14);
      ctx.textAlign = 'left';
    }
  });

  ctx.fillStyle = '#5c5346';
  ctx.font = 'italic 24px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('Select an entry to step inside its laboratory.', 1120, 916);

  return finalizeTexture(canvas, {
    srgb: true,
    wrap: THREE.ClampToEdgeWrapping,
    anisotropy: 8,
  });
}

/** Antique enamel Vienna regulator clock dial with Roman numerals. */
export function createClockDialTexture(): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const [canvas, ctx] = makeCanvas(size, size);

  const enamel = ctx.createRadialGradient(cx, cy, 20, cx, cy, 240);
  enamel.addColorStop(0, '#f5eee0');
  enamel.addColorStop(0.84, '#eadec8');
  enamel.addColorStop(1, '#cfc0a5');
  ctx.fillStyle = enamel;
  ctx.beginPath();
  ctx.arc(cx, cy, 250, 0, Math.PI * 2);
  ctx.fill();

  // Railway minute track.
  ctx.strokeStyle = '#231f1b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 210, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 60; i += 1) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 5 === 0;
    const r0 = isHour ? 204 : 211;
    const r1 = 224;
    ctx.lineWidth = isHour ? 3.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.fillStyle = '#1d1b18';
  ctx.font = '600 42px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  numerals.forEach((n, idx) => {
    const a = (idx / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.fillText(n, cx + Math.cos(a) * 165, cy + Math.sin(a) * 165 + 2);
  });

  ctx.fillStyle = '#5c5346';
  ctx.font = 'italic 20px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('WIEN · 1935', cx, cy + 74);

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Vintage brass-bezel galvanometer scale plate. */
export function createGalvanometerDialTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 320);
  ctx.fillStyle = '#efe6d4';
  ctx.fillRect(0, 0, 512, 320);

  const cx = 256;
  const cy = 278;
  const rad = 200;

  ctx.strokeStyle = '#1d1b18';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, -Math.PI * 0.82, -Math.PI * 0.18);
  ctx.stroke();

  ctx.strokeStyle = '#7a5c28';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, rad - 18, -Math.PI * 0.82, -Math.PI * 0.18);
  ctx.stroke();

  ctx.font = '500 20px "JetBrains Mono", "Liberation Mono", monospace';
  ctx.fillStyle = '#1d1b18';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = -30; i <= 30; i += 2) {
    const t = (i + 30) / 60;
    const angle = -Math.PI * 0.82 + t * (Math.PI * 0.64);
    const major = i % 10 === 0;
    const r0 = major ? rad - 22 : rad - 11;
    ctx.strokeStyle = i > 18 ? '#8a3228' : '#1d1b18';
    ctx.lineWidth = major ? 2.6 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
    ctx.lineTo(cx + Math.cos(angle) * rad, cy + Math.sin(angle) * rad);
    ctx.stroke();
    if (major) {
      ctx.fillText(String(i), cx + Math.cos(angle) * (rad - 42), cy + Math.sin(angle) * (rad - 42));
    }
  }

  ctx.fillStyle = '#4e463b';
  ctx.font = '600 22px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('μA · DETECTOR COUPLING', cx, 185);

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/**
 * Dignified, non-graphic 1930s woodcut botanical-plate style symbolic cat emblems.
 * Strictly symbolic thought-experiment iconography — zero violence or graphic imagery.
 */
export function createWoodcutCatPlateTexture(state: 'alive' | 'dead' | 'sealed'): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const [canvas, ctx] = makeCanvas(size, size);

  ctx.fillStyle = '#f0e7d6';
  ctx.fillRect(0, 0, size, size);

  const ink = state === 'alive' ? '#265c3a' : state === 'dead' ? '#6c2e26' : '#3b2a1e';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, size - 48, size - 48);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(34, 34, size - 68, size - 68);

  // Ornamental circular medallion.
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, 232, 132, 0, Math.PI * 2);
  ctx.stroke();

  if (state === 'alive') {
    // Symbolic seated cat silhouette + upright ears + quiet leaf sprig.
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(cx, 274, 48, 56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, 198, 30, 0, Math.PI * 2);
    ctx.fill();
    // Ears
    ctx.beginPath();
    ctx.moveTo(cx - 26, 184);
    ctx.lineTo(cx - 32, 146);
    ctx.lineTo(cx - 8, 172);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 26, 184);
    ctx.lineTo(cx + 32, 146);
    ctx.lineTo(cx + 8, 172);
    ctx.closePath();
    ctx.fill();
    // Curled tail
    ctx.strokeStyle = ink;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx + 50, 292, 26, Math.PI * 0.6, Math.PI * 1.9);
    ctx.stroke();
    // Subtle pulse wave beneath
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(130, 392);
    ctx.lineTo(220, 392);
    ctx.lineTo(240, 366);
    ctx.lineTo(256, 412);
    ctx.lineTo(274, 392);
    ctx.lineTo(382, 392);
    ctx.stroke();
  } else if (state === 'dead') {
    // Non-graphic sleeping/resting symbolic hourglass & flatline plate.
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx - 56, 152);
    ctx.lineTo(cx + 56, 152);
    ctx.lineTo(cx - 56, 312);
    ctx.lineTo(cx + 56, 312);
    ctx.closePath();
    ctx.stroke();
    // Settled sand bottom
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(cx - 42, 304);
    ctx.lineTo(cx + 42, 304);
    ctx.lineTo(cx, 256);
    ctx.closePath();
    ctx.fill();
    // Quiet horizontal line
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(130, 392);
    ctx.lineTo(382, 392);
    ctx.stroke();
  } else {
    // Superposition double-ring question mark plate.
    ctx.strokeStyle = '#7a5c28';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx - 24, 232, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 24, 232, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.font = '600 120px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', cx, 238);
  }

  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 32px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText(
    state === 'alive'
      ? 'SYMBOLIC PLATE · ALIVE'
      : state === 'dead'
        ? 'SYMBOLIC PLATE · DECAYED'
        : 'SUPERPOSITION · UNOBSERVED',
    cx,
    444,
  );

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Soft radial ambient occlusion contact-shadow decal texture. */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(10, 7, 5, 0.52)');
  grad.addColorStop(0.55, 'rgba(10, 7, 5, 0.22)');
  grad.addColorStop(1, 'rgba(10, 7, 5, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Soft circular warm bokeh dust mote sprite. */
export function createDustMoteTexture(): THREE.CanvasTexture {
  const size = 64;
  const [canvas, ctx] = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 224, 174, 0.95)');
  grad.addColorStop(0.45, 'rgba(255, 212, 152, 0.42)');
  grad.addColorStop(1, 'rgba(255, 210, 148, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** 1935 Die Naturwissenschaften thought-experiment draft paper placed on the Ch 01 desk. */
export function createCh1DraftPaperTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 640;
  const [canvas, ctx] = makeCanvas(W, H);
  const rng = makeRng(19350);

  ctx.fillStyle = '#efe5d2';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 420; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(90, 68, 42, 0.032)' : 'rgba(255, 250, 240, 0.06)';
    ctx.fillRect(rng() * W, rng() * H, 2 + rng() * 12, 1.5);
  }

  ctx.strokeStyle = 'rgba(122, 92, 40, 0.48)';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, W - 44, H - 44);

  ctx.fillStyle = '#7a5c28';
  ctx.font = '600 16px "Inter", "Liberation Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DIE NATURWISSENSCHAFTEN · WIEN, 1935', W / 2, 62);

  ctx.fillStyle = '#1d1b18';
  ctx.font = '600 32px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('A Thought Experiment', W / 2, 108);
  ctx.font = 'italic 22px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillStyle = '#4e463b';
  ctx.fillText('Paper analysis only — never performed', W / 2, 140);
  ctx.fillText('on a real cat.', W / 2, 166);

  // Subtle horizontal ink rule.
  ctx.strokeStyle = 'rgba(59, 42, 30, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(64, 188);
  ctx.lineTo(W - 64, 188);
  ctx.stroke();

  // Hand-drawn schematic diagram: Atom -> Detector -> Sealed Box.
  ctx.strokeStyle = '#26231f';
  ctx.lineWidth = 2;
  // Atom circle
  ctx.beginPath();
  ctx.arc(110, 286, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#7a5c28';
  ctx.beginPath();
  ctx.arc(110, 286, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d1b18';
  ctx.font = '15px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('Atom', 110, 342);

  // Arrow -> Detector
  ctx.beginPath();
  ctx.moveTo(152, 286);
  ctx.lineTo(206, 286);
  ctx.stroke();
  ctx.strokeRect(212, 256, 86, 60);
  ctx.fillText('Detector', 255, 290);

  // Arrow -> Box
  ctx.beginPath();
  ctx.moveTo(304, 286);
  ctx.lineTo(356, 286);
  ctx.stroke();
  ctx.strokeRect(362, 246, 94, 80);
  ctx.font = 'italic 34px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('?', 409, 296);
  ctx.font = '15px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('Sealed Box', 409, 346);

  // Equations & question.
  ctx.fillStyle = '#22332a';
  ctx.font = '21px "Liberation Mono", "DejaVu Sans Mono", monospace';
  ctx.fillText('P(decay) = 1 − 2^(−t / T½)', W / 2, 418);

  ctx.fillStyle = '#1d1b18';
  ctx.font = 'italic 22px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('|ψ⟩ = α|undecayed⟩ + β|decayed⟩', W / 2, 466);

  ctx.fillStyle = '#5c5346';
  ctx.font = 'italic 21px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('“Where does the quantum world end', W / 2, 536);
  ctx.fillText('and our everyday world begin?”', W / 2, 564);

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping, anisotropy: 4 });
}

/** Vintage Geiger-Müller decay detector scale face plate. */
export function createGeigerScaleTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 300);
  ctx.fillStyle = '#efe7d6';
  ctx.fillRect(0, 0, 512, 300);
  ctx.strokeStyle = '#3b2a1e';
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, 492, 280);

  const cx = 256;
  const cy = 262;
  const rad = 186;

  // Color bands (intact green-slate vs decay rust).
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(38, 92, 58, 0.45)';
  ctx.beginPath();
  ctx.arc(cx, cy, rad - 12, -Math.PI * 0.82, -Math.PI * 0.5);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(138, 50, 40, 0.52)';
  ctx.beginPath();
  ctx.arc(cx, cy, rad - 12, -Math.PI * 0.5, -Math.PI * 0.18);
  ctx.stroke();

  ctx.strokeStyle = '#1d1b18';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, -Math.PI * 0.82, -Math.PI * 0.18);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 18px "JetBrains Mono", "Liberation Mono", monospace';
  for (let i = 0; i <= 10; i += 1) {
    const t = i / 10;
    const a = -Math.PI * 0.82 + t * Math.PI * 0.64;
    const major = i % 2 === 0;
    ctx.strokeStyle = i >= 6 ? '#8a3228' : '#1d1b18';
    ctx.lineWidth = major ? 2.8 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (rad - (major ? 22 : 12)), cy + Math.sin(a) * (rad - (major ? 22 : 12)));
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = '#1d1b18';
      ctx.fillText(String(i), cx + Math.cos(a) * (rad - 40), cy + Math.sin(a) * (rad - 40));
    }
  }

  ctx.fillStyle = '#4e463b';
  ctx.font = '600 20px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('GEIGER-MÜLLER · SIMULATED COUNT', cx, 174);
  ctx.font = '600 14px "Inter", "Liberation Sans", sans-serif';
  ctx.fillStyle = '#265c3a';
  ctx.fillText('INTACT', 132, 232);
  ctx.fillStyle = '#8a3228';
  ctx.fillText('DECAY', 380, 232);

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Mechanical brass laboratory stopwatch dial (0..180 s). */
export function createStopwatchDialTexture(): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const [canvas, ctx] = makeCanvas(size, size);

  const grad = ctx.createRadialGradient(cx, cy, 16, cx, cy, 248);
  grad.addColorStop(0, '#f4ecdd');
  grad.addColorStop(0.84, '#e6dac3');
  grad.addColorStop(1, '#c8b698');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 250, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#26231f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 222, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 28px "JetBrains Mono", "Liberation Mono", monospace';
  for (let s = 0; s < 180; s += 5) {
    const a = (s / 180) * Math.PI * 2 - Math.PI / 2;
    const major = s % 30 === 0;
    ctx.strokeStyle = s === 60 ? '#7a5c28' : '#1d1b18';
    ctx.lineWidth = major ? 3.8 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (major ? 190 : 206), cy + Math.sin(a) * (major ? 190 : 206));
    ctx.lineTo(cx + Math.cos(a) * 222, cy + Math.sin(a) * 222);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = s === 60 ? '#7a5c28' : '#1d1b18';
      ctx.fillText(String(s), cx + Math.cos(a) * 158, cy + Math.sin(a) * 158);
    }
  }

  ctx.fillStyle = '#4e463b';
  ctx.font = '600 24px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('SECONDS · t', cx, cy + 72);
  ctx.fillStyle = '#7a5c28';
  ctx.font = '600 18px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('T½ = 60s NOMINAL', cx, cy - 58);

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Engraved brass face plate for the Ch 01 experiment duration control dial. */
export function createCh1DurationDialTexture(): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const [canvas, ctx] = makeCanvas(size, size);

  ctx.fillStyle = '#2d231a';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#c8a35a';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, size - 36, size - 36);

  ctx.strokeStyle = '#d0aa63';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy + 10, 166, Math.PI * 0.78, Math.PI * 2.22);
  ctx.stroke();

  const marks = [
    { label: '15s', t: 0.08 },
    { label: '30s', t: 0.25 },
    { label: '60s', t: 0.5 },
    { label: '120s', t: 0.75 },
    { label: '180s', t: 0.94 },
  ];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 24px "JetBrains Mono", "Liberation Mono", monospace';
  for (const m of marks) {
    const a = Math.PI * 0.78 + m.t * (Math.PI * 1.44);
    ctx.strokeStyle = '#ffd29a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 144, cy + 10 + Math.sin(a) * 144);
    ctx.lineTo(cx + Math.cos(a) * 168, cy + 10 + Math.sin(a) * 168);
    ctx.stroke();
    ctx.fillStyle = '#f2eadc';
    ctx.fillText(m.label, cx + Math.cos(a) * 114, cy + 10 + Math.sin(a) * 114);
  }

  ctx.fillStyle = '#d0aa63';
  ctx.font = '600 24px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('DURATION · t', cx, 66);
  ctx.font = '500 18px "Inter", "Liberation Sans", sans-serif';
  ctx.fillStyle = '#d9c8a9';
  ctx.fillText('P(t) = 1 − 2^(−t/T½)', cx, 452);

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Small engraved brass nameplate texture (e.g., "SIMULATED ATOM · 1935"). */
export function createBrassPlaqueTexture(line1: string, line2?: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#33261a';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#c9a359';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f2e3c0';
  ctx.font = '600 32px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText(line1, 256, line2 ? 62 : 82);
  if (line2) {
    ctx.fillStyle = '#d0aa63';
    ctx.font = 'italic 26px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
    ctx.fillText(line2, 256, 108);
  }
  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

// ── Chapter 02: Many-Worlds Interpretation Procedural Textures ─────────────

/** Warm morning amber window view for Branch A (ALIVE). */
export function createCh2MorningGlassTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 768);

  const sky = ctx.createLinearGradient(0, 0, 0, 768);
  sky.addColorStop(0, '#5a6e7c');
  sky.addColorStop(0.32, '#9fa8a3');
  sky.addColorStop(0.62, '#dfbe88');
  sky.addColorStop(0.84, '#eed39f');
  sky.addColorStop(1, '#c29963');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 768);

  // Soft overcast morning sun glow.
  const sunGlow = ctx.createRadialGradient(180, 390, 20, 180, 390, 260);
  sunGlow.addColorStop(0, 'rgba(255, 240, 202, 0.72)');
  sunGlow.addColorStop(0.55, 'rgba(244, 206, 142, 0.28)');
  sunGlow.addColorStop(1, 'rgba(244, 206, 142, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, 512, 768);

  // Soft horizontal morning cloud bands.
  for (const [cy, ch, alpha] of [
    [140, 52, 0.14],
    [250, 44, 0.18],
    [340, 38, 0.16],
  ] as const) {
    ctx.fillStyle = `rgba(255, 236, 204, ${alpha})`;
    ctx.fillRect(0, cy, 512, ch);
  }

  // Distant Vienna rooftops silhouetted in warm morning haze.
  ctx.fillStyle = '#3d332a';
  ctx.beginPath();
  ctx.moveTo(0, 768);
  ctx.lineTo(0, 558);
  ctx.lineTo(80, 526);
  ctx.lineTo(148, 562);
  ctx.lineTo(205, 508);
  ctx.lineTo(240, 462);
  ctx.lineTo(265, 462);
  ctx.lineTo(286, 518);
  ctx.lineTo(345, 535);
  ctx.lineTo(410, 496);
  ctx.lineTo(465, 540);
  ctx.lineTo(512, 518);
  ctx.lineTo(512, 768);
  ctx.closePath();
  ctx.fill();

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Cool overcast slate dusk rain window for Branch B (DECAYED). */
export function createCh2SlateDuskGlassTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 768);
  const rng = makeRng(19572);

  const sky = ctx.createLinearGradient(0, 0, 0, 768);
  sky.addColorStop(0, '#14202b');
  sky.addColorStop(0.45, '#263848');
  sky.addColorStop(0.80, '#3a4f61');
  sky.addColorStop(1, '#1d2934');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 768);

  const cloudGlow = ctx.createRadialGradient(340, 220, 24, 340, 220, 240);
  cloudGlow.addColorStop(0, 'rgba(170, 194, 214, 0.28)');
  cloudGlow.addColorStop(1, 'rgba(170, 194, 214, 0)');
  ctx.fillStyle = cloudGlow;
  ctx.fillRect(0, 0, 512, 768);

  // Matching Vienna silhouette mirrored for architectural harmony.
  ctx.fillStyle = '#0e161d';
  ctx.beginPath();
  ctx.moveTo(0, 768);
  ctx.lineTo(0, 518);
  ctx.lineTo(47, 540);
  ctx.lineTo(102, 496);
  ctx.lineTo(167, 535);
  ctx.lineTo(226, 518);
  ctx.lineTo(247, 462);
  ctx.lineTo(272, 462);
  ctx.lineTo(307, 508);
  ctx.lineTo(364, 562);
  ctx.lineTo(432, 526);
  ctx.lineTo(512, 558);
  ctx.lineTo(512, 768);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 150; i += 1) {
    const x = rng() * 512;
    const y = rng() * 768;
    const len = 18 + rng() * 64;
    ctx.strokeStyle = `rgba(196, 214, 228, ${(0.08 + rng() * 0.16).toFixed(3)})`;
    ctx.lineWidth = 0.8 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - len * 0.08, y + len);
    ctx.stroke();
  }

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Slate-green chalkboard showing Everett (1957) relative-state formulation. */
export function createCh2ChalkboardTexture(variant: 'hub' | 'A' | 'B' = 'hub'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 512);
  const rng = makeRng(variant === 'A' ? 19571 : variant === 'B' ? 19572 : 19570);

  const bg = ctx.createLinearGradient(0, 0, 1024, 512);
  if (variant === 'A') {
    bg.addColorStop(0, '#223126');
    bg.addColorStop(1, '#1a271f');
  } else if (variant === 'B') {
    bg.addColorStop(0, '#1c2a33');
    bg.addColorStop(1, '#152028');
  } else {
    bg.addColorStop(0, '#1f2e28');
    bg.addColorStop(1, '#192522');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  for (let i = 0; i < 36; i += 1) {
    const x = rng() * 1024;
    const y = rng() * 512;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rng() - 0.5) * 0.2);
    ctx.fillStyle = `rgba(224, 232, 228, ${(0.012 + rng() * 0.02).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 60 + rng() * 120, 22 + rng() * 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.textBaseline = 'top';
  const chalk = (a = 0.86) => `rgba(238, 236, 226, ${a})`;
  const accent = variant === 'B' ? 'rgba(176, 210, 232, 0.85)' : 'rgba(244, 212, 152, 0.86)';

  ctx.font = 'italic 26px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillStyle = accent;
  ctx.fillText(
    variant === 'A'
      ? 'Branch A Record — Observed Outcome: ALIVE'
      : variant === 'B'
        ? 'Branch B Record — Observed Outcome: DECAYED'
        : 'Everett (1957) — Relative-State Formulation',
    44,
    28,
  );

  ctx.strokeStyle = chalk(0.32);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(44, 66);
  ctx.lineTo(740, 64);
  ctx.stroke();

  ctx.font = '30px "Liberation Serif", Georgia, serif';
  ctx.fillStyle = chalk(0.9);
  ctx.fillText('iℏ ∂/∂t |Ψ⟩ = Ĥ |Ψ⟩   (no collapse)', 48, 96);

  ctx.font = '22px "Liberation Serif", Georgia, serif';
  if (variant === 'A') {
    ctx.fillStyle = chalk(0.84);
    ctx.fillText('Local record in this study:', 48, 168);
    ctx.fillStyle = accent;
    ctx.fillText('|undecayed⟩ |quiet⟩ |cat_alive⟩ |obs_alive⟩ |E_alive⟩', 48, 212);
    ctx.fillStyle = chalk(0.76);
    ctx.fillText('Every note, gauge, and memory here reads: ALIVE.', 48, 276);
    ctx.fillText('No signal enters from outside this branch.', 48, 326);
  } else if (variant === 'B') {
    ctx.fillStyle = chalk(0.84);
    ctx.fillText('Local record in this study:', 48, 168);
    ctx.fillStyle = accent;
    ctx.fillText('|decayed⟩ |triggered⟩ |cat_dead⟩ |obs_dead⟩ |E_dead⟩', 48, 212);
    ctx.fillStyle = chalk(0.76);
    ctx.fillText('Every note, gauge, and memory here reads: DECAYED.', 48, 276);
    ctx.fillText('No signal enters from outside this branch.', 48, 326);
  } else {
    ctx.fillStyle = chalk(0.84);
    ctx.fillText('|Ψ⟩ = α |undecayed, quiet, alive, obs_A, E_A⟩', 48, 166);
    ctx.fillText('    + β |decayed, triggered, dead, obs_B, E_B⟩', 48, 208);
    ctx.font = '21px "Liberation Mono", "DejaVu Sans Mono", monospace';
    ctx.fillStyle = accent;
    ctx.fillText('⟨E_A | E_B⟩ ≈ 0   (decoherence)', 48, 278);
    ctx.fillStyle = chalk(0.78);
    ctx.fillText('|α|² = 2^(−t/T½)   |β|² = 1 − 2^(−t/T½)', 48, 328);
  }

  ctx.font = 'italic 22px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillStyle = chalk(0.66);
  ctx.fillText('Interpretation — parallel branches are not experimentally confirmed.', 48, 434);

  // Delicate chalk branching arc on right edge for hub & subtle state glyph for A/B.
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.4;
  if (variant === 'hub') {
    ctx.beginPath();
    ctx.moveTo(740, 256);
    ctx.lineTo(808, 256);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(244, 212, 152, 0.85)';
    ctx.beginPath();
    ctx.moveTo(808, 256);
    ctx.bezierCurveTo(855, 256, 868, 176, 954, 176);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(176, 210, 232, 0.85)';
    ctx.beginPath();
    ctx.moveTo(808, 256);
    ctx.bezierCurveTo(855, 256, 868, 336, 954, 336);
    ctx.stroke();
    ctx.font = '18px "Liberation Mono", monospace';
    ctx.fillStyle = 'rgba(244, 212, 152, 0.86)';
    ctx.fillText('A: |α|²', 884, 146);
    ctx.fillStyle = 'rgba(176, 210, 232, 0.86)';
    ctx.fillText('B: |β|²', 884, 350);
  } else {
    ctx.strokeStyle = accent;
    ctx.beginPath();
    ctx.moveTo(770, 256);
    ctx.lineTo(950, 256);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(860, 256, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = 'italic 20px "Cormorant Garamond", serif';
    ctx.fillText(variant === 'A' ? 'single thread · alive' : 'single thread · decayed', 770, 282);
  }

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Isolated archival desk ledger page for Branch A (ALIVE) or Branch B (DECAYED). */
export function createCh2BranchLedgerTexture(
  outcome: 'alive' | 'dead',
  boxId: string,
  durationSec: number,
  halfLifeSec: number,
  weightPct: string,
): THREE.CanvasTexture {
  const W = 512;
  const H = 640;
  const [canvas, ctx] = makeCanvas(W, H);
  const rng = makeRng(outcome === 'alive' ? 201 : 202);

  ctx.fillStyle = outcome === 'alive' ? '#e3d5bc' : '#d2dce4';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 360; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(48, 38, 28, 0.045)' : 'rgba(255, 255, 255, 0.035)';
    ctx.fillRect(rng() * W, rng() * H, 2 + rng() * 10, 1.5);
  }

  const ink = outcome === 'alive' ? '#1c4d2f' : '#73231b';
  const branchInk = outcome === 'alive' ? '#6e4210' : '#1b3a50';

  ctx.strokeStyle = branchInk;
  ctx.lineWidth = 5;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  ctx.textAlign = 'center';
  ctx.fillStyle = branchInk;
  ctx.font = '700 20px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText(outcome === 'alive' ? 'BRANCH A · STUDY LEDGER' : 'BRANCH B · STUDY LEDGER', W / 2, 66);

  ctx.fillStyle = '#14120f';
  ctx.font = '700 30px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('Observation Record', W / 2, 114);

  ctx.strokeStyle = 'rgba(40, 30, 20, 0.36)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 146);
  ctx.lineTo(W - 64, 146);
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.font = '700 62px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText(outcome === 'alive' ? 'ALIVE' : 'DECAYED', W / 2, 232);

  ctx.fillStyle = '#2d2721';
  ctx.font = 'italic 24px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText(
    outcome === 'alive' ? 'Atom remained undecayed.' : 'Geiger detector registered decay.',
    W / 2,
    284,
  );

  ctx.textAlign = 'left';
  ctx.fillStyle = '#14120f';
  ctx.font = '600 20px "JetBrains Mono", "Liberation Mono", monospace';
  ctx.fillText(`BOX:  ${boxId}`, 54, 356);
  ctx.fillText(`t:    ${Math.round(durationSec)} s`, 54, 392);
  ctx.fillText(`T½:   ${Math.round(halfLifeSec)} s`, 54, 428);
  ctx.fillText(`WT:   ${weightPct}`, 54, 464);

  ctx.textAlign = 'center';
  ctx.fillStyle = branchInk;
  ctx.font = 'italic 23px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('“Every memory in this room', W / 2, 538);
  ctx.fillText(
    outcome === 'alive' ? 'records only: ALIVE.”' : 'records only: DECAYED.”',
    W / 2,
    568,
  );

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Desk folio prompting the player to inspect the quantum state / reveal dual branches. */
export function createCh2FolioTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 640;
  const [canvas, ctx] = makeCanvas(W, H);

  ctx.fillStyle = '#efe5d2';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#7a5c28';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 22, W - 44, H - 44);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(32, 32, W - 64, H - 64);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#7a5c28';
  ctx.font = '600 16px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('EVERETT · 1957 · INTERPRETATION', W / 2, 74);

  ctx.fillStyle = '#1d1b18';
  ctx.font = '600 34px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('Inspect', W / 2, 134);
  ctx.fillText('Quantum State', W / 2, 174);

  // Miniature branch illustration.
  ctx.strokeStyle = '#3b2a1e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(100, 320);
  ctx.lineTo(206, 320);
  ctx.stroke();

  ctx.strokeStyle = '#8c5618';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(206, 320);
  ctx.bezierCurveTo(286, 320, 290, 252, 396, 252);
  ctx.stroke();

  ctx.strokeStyle = '#284a63';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(206, 320);
  ctx.bezierCurveTo(286, 320, 290, 388, 396, 388);
  ctx.stroke();

  ctx.fillStyle = '#8c5618';
  ctx.beginPath();
  ctx.arc(396, 252, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#284a63';
  ctx.beginPath();
  ctx.arc(396, 388, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#8c5618';
  ctx.font = '600 20px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('ALIVE |α|²', 350, 224);
  ctx.fillStyle = '#284a63';
  ctx.fillText('DECAYED |β|²', 350, 424);

  ctx.fillStyle = '#4e463b';
  ctx.font = 'italic 22px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('Click to reveal the', W / 2, 502);
  ctx.fillText('dual-branch visualization', W / 2, 530);

  ctx.fillStyle = '#5c5346';
  ctx.font = '600 13px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('EDUCATIONAL VISUALIZATION ONLY', W / 2, 584);

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Etched architectural plaque for the Ch 02 central threshold & branch portals. */
export function createCh2ThresholdSignTexture(
  line1: string,
  line2?: string,
  tone: 'neutral' | 'a' | 'b' = 'neutral',
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(768, 160);
  const bg = tone === 'a' ? '#3a2a19' : tone === 'b' ? '#1e2d39' : '#26211c';
  const border = tone === 'a' ? '#d4a35d' : tone === 'b' ? '#7fa5c4' : '#b89658';
  const subColor = tone === 'a' ? '#f0cf95' : tone === 'b' ? '#b8d4ea' : '#d7be8f';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 768, 160);
  ctx.strokeStyle = border;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 748, 140);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f5ede0';
  ctx.font = '600 31px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText(line1, 384, line2 ? 58 : 82);
  if (line2) {
    ctx.fillStyle = subColor;
    ctx.font = 'italic 27px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
    ctx.fillText(line2, 384, 108);
  }
  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

// ── Chapter 03: Copenhagen Interpretation Procedural Textures ─────────────

/** Soft overcast Nordic morning window looking onto a muted warm brick institute courtyard. */
export function createCopenhagenWindowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 768);

  const sky = ctx.createLinearGradient(0, 0, 0, 768);
  sky.addColorStop(0, '#6a7f8e');
  sky.addColorStop(0.38, '#a4b2ba');
  sky.addColorStop(0.72, '#d5d2c5');
  sky.addColorStop(1, '#c8bfa9');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 768);

  // Subtle diffused northern sun disc behind thin cloud layer.
  const sun = ctx.createRadialGradient(210, 220, 14, 210, 220, 220);
  sun.addColorStop(0, 'rgba(255, 248, 228, 0.52)');
  sun.addColorStop(0.5, 'rgba(235, 228, 206, 0.20)');
  sun.addColorStop(1, 'rgba(235, 228, 206, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 512, 768);

  // Opposite Copenhagen courtyard wing: warm muted ochre-brick wall & steep copper-slate roof.
  ctx.fillStyle = '#4c463e';
  ctx.beginPath();
  ctx.moveTo(0, 488);
  ctx.lineTo(190, 430);
  ctx.lineTo(390, 438);
  ctx.lineTo(512, 474);
  ctx.lineTo(512, 540);
  ctx.lineTo(0, 540);
  ctx.closePath();
  ctx.fill();

  // Muted patina-sage copper spire silhouette.
  ctx.fillStyle = '#4b635a';
  ctx.beginPath();
  ctx.moveTo(356, 438);
  ctx.lineTo(370, 310);
  ctx.lineTo(384, 438);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#8b6a52';
  ctx.fillRect(0, 536, 512, 232);

  // Subtle distant masonry lines.
  ctx.fillStyle = 'rgba(62, 46, 36, 0.16)';
  for (let y = 552; y < 768; y += 16) {
    ctx.fillRect(0, y, 512, 1.5);
  }

  // Tall institute courtyard windows on opposite facade.
  for (const wx of [44, 146, 250, 354, 436]) {
    ctx.fillStyle = '#333b42';
    ctx.fillRect(wx, 578, 46, 84);
    ctx.fillStyle = 'rgba(218, 226, 230, 0.25)';
    ctx.fillRect(wx + 4, 582, 18, 36);
    ctx.fillRect(wx + 24, 582, 18, 36);
    ctx.fillStyle = '#bfb4a0';
    ctx.fillRect(wx - 4, 662, 54, 6);
  }

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Slate chalkboard dedicated to Copenhagen tradition: Born rule, basis, complementarity, variants. */
export function createCh3InstituteChalkboardTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 512);
  const rng = makeRng(19273);

  const bg = ctx.createLinearGradient(0, 0, 1024, 512);
  bg.addColorStop(0, '#1e3028');
  bg.addColorStop(0.5, '#253930');
  bg.addColorStop(1, '#1b2b24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft erased chalk dust.
  for (let i = 0; i < 40; i += 1) {
    const x = rng() * 1024;
    const y = rng() * 512;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rng() - 0.5) * 0.22);
    ctx.fillStyle = `rgba(226, 234, 228, ${(0.014 + rng() * 0.022).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 56 + rng() * 120, 18 + rng() * 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const chalk = (a = 0.88) => `rgba(238, 235, 224, ${a})`;
  const warm = (a = 0.86) => `rgba(246, 214, 154, ${a})`;
  const slateBlue = (a = 0.84) => `rgba(176, 208, 226, ${a})`;

  ctx.textBaseline = 'top';
  ctx.font = 'italic 26px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillStyle = warm(0.88);
  ctx.fillText('Copenhagen Tradition · Born Rule, Basis & Complementarity', 40, 26);

  ctx.strokeStyle = chalk(0.32);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(40, 62);
  ctx.lineTo(984, 62);
  ctx.stroke();

  // Left column: Core formalism.
  ctx.font = '24px "Liberation Serif", Georgia, serif';
  ctx.fillStyle = chalk(0.92);
  ctx.fillText('|ψ(θ,φ)⟩ = cos(θ/2)|0⟩ + e^(iφ) sin(θ/2)|1⟩', 44, 84);

  ctx.font = '22px "Liberation Mono", "DejaVu Sans Mono", monospace';
  ctx.fillStyle = warm(0.9);
  ctx.fillText('Born Rule:  P(mₖ) = |⟨mₖ|ψ⟩|²', 44, 134);
  ctx.fillStyle = chalk(0.82);
  ctx.fillText('Projection: |ψ⟩ → |mₖ⟩  (textbook model)', 44, 174);
  ctx.fillText('[σ̂ₓ, σ̂_z] ≠ 0   (incompatible bases)', 44, 214);
  ctx.fillText('P(γ±) = (1 ± (x sin γ + z cos γ)) / 2', 44, 254);

  // Subtle vertical divider.
  ctx.strokeStyle = chalk(0.24);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(646, 80);
  ctx.lineTo(646, 354);
  ctx.stroke();

  // Right column: Historical viewpoints (not a single creed).
  ctx.font = '600 17px "Inter", "Liberation Sans", sans-serif';
  ctx.fillStyle = slateBlue(0.88);
  ctx.fillText('NOT A SINGLE MONOLITHIC CREED', 672, 84);

  ctx.font = '19px "Liberation Serif", Georgia, serif';
  ctx.fillStyle = chalk(0.86);
  ctx.fillText('• Bohr (1928/35):', 672, 122);
  ctx.fillStyle = chalk(0.72);
  ctx.fillText('  Complementarity & classical apparatus.', 672, 148);

  ctx.fillStyle = chalk(0.86);
  ctx.fillText('• Heisenberg (1927/58):', 672, 188);
  ctx.fillStyle = chalk(0.72);
  ctx.fillText('  Potentia → actualized record.', 672, 214);

  ctx.fillStyle = chalk(0.86);
  ctx.fillText('• von Neumann / Textbook:', 672, 254);
  ctx.fillStyle = chalk(0.72);
  ctx.fillText('  Process 1 collapse postulate & cut.', 672, 280);

  // Mini Bloch circle chalk sketch lower center-left.
  ctx.strokeStyle = chalk(0.55);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(146, 366, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = slateBlue(0.65);
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(146, 304);
  ctx.lineTo(146, 428);
  ctx.moveTo(84, 366);
  ctx.lineTo(208, 366);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = warm(0.9);
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(146, 366);
  ctx.lineTo(186, 336);
  ctx.stroke();
  ctx.font = '16px "Liberation Mono", monospace';
  ctx.fillStyle = chalk(0.76);
  ctx.fillText('|0⟩', 132, 286);
  ctx.fillText('|1⟩', 132, 434);
  ctx.fillText('|+⟩', 214, 358);

  // Same-basis vs new-basis summary next to Bloch sketch.
  ctx.font = '20px "Liberation Serif", Georgia, serif';
  ctx.fillStyle = chalk(0.82);
  ctx.fillText('Same basis again  →  100% repeatable', 268, 326);
  ctx.fillText('Switch Z → X basis →  probabilities return', 268, 362);
  ctx.fillStyle = slateBlue(0.86);
  ctx.font = 'italic 20px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('Click board to compare Copenhagen vs. Many-Worlds', 268, 404);

  // Bottom anti-myth guardrail line (centered cleanly inside 1024px frame).
  ctx.textAlign = 'center';
  ctx.fillStyle = warm(0.94);
  ctx.font = '600 15px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('MEASUREMENT = PHYSICAL APPARATUS INTERACTION · NO HUMAN CONSCIOUSNESS OR EYESIGHT REQUIRED', 512, 468);
  ctx.textAlign = 'left';

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping, anisotropy: 4 });
}

/** Engraved circular brass protractor scale for the Stern-Gerlach / polarizer analyzer ring. */
export function createCh3AnalyzerScaleTexture(): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const [canvas, ctx] = makeCanvas(size, size);

  ctx.fillStyle = '#2d2318';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#d4ad64';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#9c7d44';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 198, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let deg = 0; deg < 360; deg += 15) {
    const a = (deg * Math.PI) / 180 - Math.PI / 2;
    const major = deg % 45 === 0;
    const r0 = major ? 196 : 210;
    const r1 = 230;
    ctx.strokeStyle = major ? '#f6d69a' : '#c49d56';
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();

    if (deg % 90 === 0) {
      const lbl = deg === 0 ? '0° (Z+)' : deg === 90 ? '90° (X+)' : deg === 180 ? '180° (Z−)' : '270° (X−)';
      ctx.fillStyle = '#f5e8ce';
      ctx.font = '600 18px "JetBrains Mono", "Liberation Mono", monospace';
      ctx.fillText(lbl, cx + Math.cos(a) * 142, cy + Math.sin(a) * 142);
    } else if (deg === 60 || deg === 120 || deg === 30) {
      ctx.fillStyle = '#d4ad64';
      ctx.font = '500 15px "JetBrains Mono", monospace';
      ctx.fillText(`${deg}°`, cx + Math.cos(a) * 168, cy + Math.sin(a) * 168);
    }
  }

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Antique enamel galvanometer dial calibrated 0% to 100% for Born-rule probability meters. */
export function createCh3ProbMeterDialTexture(label: string, accentHex: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 320);
  ctx.fillStyle = '#f0e7d6';
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = '#3b2a1e';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 300);

  const cx = 256;
  const cy = 278;
  const rad = 192;

  ctx.lineWidth = 10;
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  ctx.arc(cx, cy, rad - 12, -Math.PI * 0.82, -Math.PI * 0.18);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = '#1d1b18';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, -Math.PI * 0.82, -Math.PI * 0.18);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 19px "JetBrains Mono", "Liberation Mono", monospace';
  for (let i = 0; i <= 10; i += 1) {
    const t = i / 10;
    const a = -Math.PI * 0.82 + t * Math.PI * 0.64;
    const major = i % 2 === 0;
    ctx.strokeStyle = '#1d1b18';
    ctx.lineWidth = major ? 3 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (rad - (major ? 24 : 12)), cy + Math.sin(a) * (rad - (major ? 24 : 12)));
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = '#1d1b18';
      ctx.fillText(`${i * 10}`, cx + Math.cos(a) * (rad - 44), cy + Math.sin(a) * (rad - 44));
    }
  }

  ctx.fillStyle = accentHex;
  ctx.font = '700 28px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText(label, cx, 168);
  ctx.fillStyle = '#4e463b';
  ctx.font = '600 15px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('BORN PROBABILITY (%)', cx, 204);

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Framed museum/institute wall placard detailing historical Copenhagen viewpoints. */
export function createCh3PlacardTexture(): THREE.CanvasTexture {
  const W = 768;
  const H = 960;
  const [canvas, ctx] = makeCanvas(W, H);
  const rng = makeRng(1928);

  ctx.fillStyle = '#eee4d2';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 480; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(64, 48, 30, 0.032)' : 'rgba(255, 252, 244, 0.06)';
    ctx.fillRect(rng() * W, rng() * H, 3 + rng() * 14, 1.5);
  }

  ctx.strokeStyle = '#7a5c28';
  ctx.lineWidth = 5;
  ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#7a5c28';
  ctx.font = '600 18px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('INSTITUTE FOR THEORETICAL PHYSICS · COPENHAGEN TRADITION', W / 2, 82);

  ctx.fillStyle = '#1d1b18';
  ctx.font = '600 44px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('The Moment of Measurement', W / 2, 138);

  ctx.strokeStyle = 'rgba(59, 42, 30, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(86, 174);
  ctx.lineTo(W - 86, 174);
  ctx.stroke();

  ctx.textAlign = 'left';
  const sections: ReadonlyArray<{ head: string; lines: string[] }> = [
    {
      head: 'NIELS BOHR (1927–1935) · COMPLEMENTARITY',
      lines: [
        'Experimental setups must be stated in classical',
        'language to yield unambiguous records. Incompatible',
        'arrangements (e.g., Z vs X) reveal complementary',
        'aspects of the quantum description.',
      ],
    },
    {
      head: 'WERNER HEISENBERG (1927 / 1958) · POTENTIA',
      lines: [
        'Probability waves encode objective tendencies',
        '("potentia"). Interaction with a detector registers',
        'an actualized outcome and updates our prediction.',
      ],
    },
    {
      head: 'JOHN VON NEUMANN (1932) & TEXTBOOK ACCOUNT',
      lines: [
        'Distinguished continuous unitary evolution from',
        'discontinuous state projection ("collapse").',
        'The Heisenberg cut can be shifted mathematically;',
        'modern historians refute the consciousness myth.',
      ],
    },
  ];

  let y = 226;
  for (const s of sections) {
    ctx.fillStyle = '#7a5c28';
    ctx.font = '700 18px "Inter", "Liberation Sans", sans-serif';
    ctx.fillText(s.head, 68, y);
    y += 34;
    ctx.fillStyle = '#26231f';
    ctx.font = '25px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
    for (const ln of s.lines) {
      ctx.fillText(ln, 68, y);
      y += 32;
    }
    y += 34;
  }

  // Bottom framed callout refuting consciousness myth.
  ctx.fillStyle = 'rgba(40, 74, 99, 0.12)';
  ctx.fillRect(62, 740, W - 124, 146);
  ctx.strokeStyle = '#284a63';
  ctx.lineWidth = 3;
  ctx.strokeRect(62, 740, W - 124, 146);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#284a63';
  ctx.font = '700 18px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('SCIENTIFIC CLARIFICATION', W / 2, 774);
  ctx.fillStyle = '#1d1b18';
  ctx.font = 'italic 26px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('Physical apparatus interaction registers outcomes.', W / 2, 814);
  ctx.fillText('Human consciousness or eyesight is NOT required.', W / 2, 848);

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Dynamic canvas painter for the vintage mechanical counter console readout. */
export function drawCh3CounterConsoleCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: {
    basisLabel: string;
    labelPlus: string;
    labelMinus: string;
    empPlus: number;
    empMinus: number;
    theoPlus: number;
    theoMinus: number;
    repeatStreak: number;
    lastOutcome: string;
    collapsed: boolean;
  },
): void {
  ctx.fillStyle = '#1c1814';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#b08a47';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#d0aa63';
  ctx.font = '600 19px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText(`BASIS: ${state.basisLabel}`, 26, 36);

  ctx.textAlign = 'right';
  ctx.fillStyle = state.collapsed ? '#e6a94c' : '#9ba8b4';
  ctx.font = '600 18px "JetBrains Mono", "Liberation Mono", monospace';
  ctx.fillText(state.collapsed ? `LAST: |${state.lastOutcome}⟩` : 'READY', w - 26, 36);

  const total = state.empPlus + state.empMinus;
  const ePctPlus = total > 0 ? (state.empPlus / total) * 100 : 0;
  const ePctMinus = total > 0 ? (state.empMinus / total) * 100 : 0;

  // Drum boxes.
  ctx.fillStyle = '#2a241d';
  ctx.fillRect(24, 62, w - 48, 92);
  ctx.strokeStyle = 'rgba(208, 170, 99, 0.36)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 62, w - 48, 92);

  // Subtle vertical divider between + and - counters.
  ctx.strokeStyle = 'rgba(208, 170, 99, 0.24)';
  ctx.beginPath();
  ctx.moveTo(w / 2, 72);
  ctx.lineTo(w / 2, 144);
  ctx.stroke();

  const leftCx = w * 0.27;
  const rightCx = w * 0.73;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#87c499';
  ctx.font = '700 38px "JetBrains Mono", "Liberation Mono", monospace';
  ctx.fillText(`${state.empPlus}`, leftCx, 96);
  ctx.font = '600 14px "Inter", sans-serif';
  ctx.fillStyle = '#dfd5c0';
  ctx.fillText(`|${state.labelPlus}⟩  Emp ${ePctPlus.toFixed(0)}% · Born ${(state.theoPlus * 100).toFixed(0)}%`, leftCx, 134);

  ctx.fillStyle = '#e08578';
  ctx.font = '700 38px "JetBrains Mono", "Liberation Mono", monospace';
  ctx.fillText(`${state.empMinus}`, rightCx, 96);
  ctx.font = '600 14px "Inter", sans-serif';
  ctx.fillStyle = '#dfd5c0';
  ctx.fillText(`|${state.labelMinus}⟩  Emp ${ePctMinus.toFixed(0)}% · Born ${(state.theoMinus * 100).toFixed(0)}%`, rightCx, 134);

  // Total & Repeat streak footer.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2eadc';
  ctx.font = '600 19px "JetBrains Mono", monospace';
  ctx.fillText(`N = ${total}`, 26, 188);

  ctx.textAlign = 'right';
  ctx.fillStyle = state.repeatStreak >= 2 ? '#87c499' : '#d0aa63';
  ctx.fillText(`SAME-BASIS STREAK: ${state.repeatStreak}`, w - 26, 188);

  // Dual empirical vs Born bar pair.
  const barX = 26;
  const barW = w - 52;
  ctx.fillStyle = '#332b24';
  ctx.fillRect(barX, 214, barW, 20);
  ctx.fillStyle = '#2e6f46';
  ctx.fillRect(barX, 214, barW * (total > 0 ? state.empPlus / total : state.theoPlus), 20);
  // Born rule marker tick.
  const tickX = barX + barW * state.theoPlus;
  ctx.fillStyle = '#ffd29a';
  ctx.fillRect(tickX - 2, 208, 4, 32);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#b4a58d';
  ctx.font = '500 13px "Inter", sans-serif';
  ctx.fillText('Gold Tick = Born Rule Theory · Bar = Empirical Fresh Shots', w / 2, 258);
}

/** Dynamic canvas painter for the Ch 03 miniature Schrödinger's Cat Revisit plaque. */
export function drawCh3CatRevisitCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  box: {
    boxId: string;
    halfLifeSec: number;
    durationSec: number;
    decayProbability: number;
    outcome: CatOutcome;
    isFallback?: boolean;
  } | null,
): void {
  ctx.fillStyle = '#dfd1b8';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#5e431c';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5e431c';
  ctx.font = '700 18px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('REVISIT · CH 01 SEALED BOX', w / 2, 48);

  if (!box) {
    ctx.fillStyle = '#181512';
    ctx.font = '700 34px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
    ctx.fillText('No Ch 01 Box Yet', w / 2, 126);
    ctx.fillStyle = '#332b23';
    ctx.font = 'italic 23px "Cormorant Garamond", serif';
    ctx.fillText('Click to initialize deterministic', w / 2, 178);
    ctx.fillText('record (seed 1935) and revisit', w / 2, 210);
    ctx.fillText('under the Copenhagen lens.', w / 2, 242);
    return;
  }

  const color = box.outcome === 'alive' ? '#1e4f30' : '#78261e';
  ctx.fillStyle = color;
  ctx.font = '700 54px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText(box.outcome.toUpperCase(), w / 2, 114);

  ctx.fillStyle = '#14120f';
  ctx.font = '600 19px "JetBrains Mono", monospace';
  ctx.fillText(box.boxId, w / 2, 168);
  ctx.fillStyle = '#332b23';
  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.fillText(`T½=${box.halfLifeSec}s · t=${box.durationSec}s · P(d)=${(box.decayProbability * 100).toFixed(1)}%`, w / 2, 204);

  ctx.fillStyle = '#1f3f54';
  ctx.font = 'italic 21px "Cormorant Garamond", serif';
  ctx.fillText(
    box.isFallback
      ? 'Fallback record initialized · Copenhagen view'
      : 'Same locked outcome · Thought experiment only',
    w / 2,
    246,
  );
  ctx.fillStyle = '#3f382e';
  ctx.font = '600 14px "Inter", sans-serif';
  ctx.fillText('NO REAL CAT · PHYSICAL DETECTOR RECORD', w / 2, 282);
}

// ── Chapter 04 — Modern Double-Slit Electron Optics Lab Textures ──────────

/** Pale matte epoxy cleanroom laboratory floor with subtle expansion seams. */
export function createCleanroomFloorTextureSet(repeat: [number, number] = [4, 3]): PbrTextureSet {
  const size = 256;
  const [albedoC, aCtx] = makeCanvas(size, size);
  const [bumpC, bCtx] = makeCanvas(size, size);
  const [roughC, rCtx] = makeCanvas(size, size);

  aCtx.fillStyle = '#2d343b';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#a4a4a4';
  rCtx.fillRect(0, 0, size, size);

  const rng = makeRng(4041);
  for (let i = 0; i < 650; i += 1) {
    const x = rng() * size;
    const y = rng() * size;
    const v = 42 + Math.round((rng() - 0.5) * 18);
    aCtx.fillStyle = `rgba(${v}, ${v + 5}, ${v + 10}, 0.28)`;
    aCtx.fillRect(x, y, 2, 2);
  }
  // Subtle concrete/epoxy tile joints.
  aCtx.strokeStyle = 'rgba(20, 24, 28, 0.55)';
  aCtx.lineWidth = 2;
  aCtx.strokeRect(1, 1, size - 2, size - 2);
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 2;
  bCtx.strokeRect(1, 1, size - 2, size - 2);
  rCtx.strokeStyle = '#d8d8d8';
  rCtx.lineWidth = 2;
  rCtx.strokeRect(1, 1, size - 2, size - 2);

  return bundleSet(
    finalizeTexture(albedoC, { srgb: true, repeat }),
    finalizeTexture(bumpC, { repeat }),
    finalizeTexture(roughC, { repeat }),
  );
}

/** Modern architectural wall reference board for the Double-Slit beamline. */
export function createCh4WallBoardTexture(energyEv: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const [canvas, ctx] = makeCanvas(w, h);

  // Matte graphite-slate technical board (clean modern lab, no neon clichés).
  ctx.fillStyle = '#1f252c';
  ctx.fillRect(0, 0, w, h);

  // Subtle brushed aluminum inner border.
  ctx.strokeStyle = '#6c7782';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  // Header strip
  ctx.fillStyle = '#273038';
  ctx.fillRect(20, 20, w - 40, 62);
  ctx.fillStyle = '#e6ecef';
  ctx.font = '600 28px "Cormorant Garamond", "Liberation Serif", Georgia, serif';
  ctx.fillText('Single-Electron Double-Slit Interferometry', 42, 60);
  ctx.fillStyle = '#c89e5a';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`λe = 50.0 pm  ·  K ≈ ${energyEv.toFixed(1)} eV`, w - 42, 58);
  ctx.textAlign = 'left';

  // Left column: Exact wavefront formula + scenario summary
  ctx.fillStyle = '#c6d1da';
  ctx.font = '600 15px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('WAVE AMPLITUDE & INTERFERENCE', 44, 122);

  ctx.fillStyle = '#f2ede4';
  ctx.font = '500 21px "JetBrains Mono", monospace';
  ctx.fillText('I(x) = |ψ₁|² + |ψ₂|² + 2V Re(ψ₁*ψ₂)', 44, 162);

  ctx.fillStyle = '#a9b6c1';
  ctx.font = '400 17px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('a = 50 nm slit width   ·   d = 250 nm separation   ·   L = 0.50 m', 44, 200);

  // Compact scenario matrix
  const rows: Array<[string, string]> = [
    ['A  Single slit', 'sinc² diffraction mound (no second path)'],
    ['B  Both open (D = 0)', 'Full interference fringes emerge dot by dot'],
    ['C  Detector ON (D = 1)', 'Path encoded → V = 0, fringes vanish'],
    ['D  Monitor OFF (D = 1)', 'Recording persists → fringes STILL absent'],
    ['E  Detector removed', 'Watching screen alone → fringes return'],
    ['F  Partial D ∈ [0, 1]', 'Smooth trade-off along V² + D² = 1'],
  ];
  let ry = 248;
  for (const [k, v] of rows) {
    ctx.fillStyle = '#d4ad6b';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText(k, 44, ry);
    ctx.fillStyle = '#dce3e8';
    ctx.font = '400 16px "Inter", "Liberation Sans", sans-serif';
    ctx.fillText(v, 266, ry);
    ry += 32;
  }

  // Right column: Englert-Greenberger-Yasin duality semicircle V^2 + D^2 = 1
  const cx = 815;
  const cy = 315;
  const r = 140;

  ctx.fillStyle = '#c6d1da';
  ctx.font = '600 15px "Inter", "Liberation Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ENGLERT DUALITY CURVE', cx, 122);

  // Axes
  ctx.strokeStyle = '#6f7e8a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy - r - 12);
  ctx.lineTo(cx - r, cy);
  ctx.lineTo(cx + 16, cy);
  ctx.stroke();

  // Quarter circle V = sqrt(1 - D^2)
  ctx.strokeStyle = '#d4ad6b';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx - r, cy, r, -Math.PI / 2, 0, false);
  ctx.stroke();

  ctx.fillStyle = 'rgba(212, 173, 107, 0.14)';
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.arc(cx - r, cy, r, -Math.PI / 2, 0, false);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f2ede4';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText('V² + D² ≤ 1', cx - r * 0.48, cy - r * 0.42);
  ctx.fillStyle = '#a9b6c1';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  ctx.fillText('V = 1', cx - r - 28, cy - r + 6);
  ctx.fillText('D = 1', cx + 10, cy + 20);
  ctx.fillText('0', cx - r - 14, cy + 20);
  ctx.fillText('Distinguishability D →', cx - r * 0.45, cy + 38);

  // Footer epistemic reminder
  ctx.fillStyle = '#273038';
  ctx.fillRect(20, h - 62, w - 40, 42);
  ctx.fillStyle = '#e6ecef';
  ctx.font = '600 16px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText('NO HUMAN EYES OR CONSCIOUSNESS CAUSE INTERFERENCE LOSS — ONLY PHYSICAL WHICH-PATH CORRELATION', w / 2, h - 35);
  ctx.textAlign = 'left';

  return finalizeTexture(canvas, { srgb: true, wrap: THREE.ClampToEdgeWrapping });
}

/** Draw the physical dark-phosphor detection screen base & millimeter scale. */
export function resetCh4PhosphorCanvas(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const grad = ctx.createRadialGradient(w / 2, h * 0.48, 20, w / 2, h * 0.48, w * 0.62);
  grad.addColorStop(0, '#10201d');
  grad.addColorStop(1, '#08110f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Faint phosphor calibration graticule.
  ctx.strokeStyle = 'rgba(130, 178, 162, 0.13)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 12; i += 1) {
    const gx = (i / 12) * w;
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h - 34);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, (h - 34) / 2);
  ctx.lineTo(w, (h - 34) / 2);
  ctx.stroke();

  // Bottom millimeter scale strip (-0.75 mm .. +0.75 mm)
  ctx.fillStyle = 'rgba(12, 18, 16, 0.92)';
  ctx.fillRect(0, h - 36, w, 36);
  ctx.strokeStyle = 'rgba(160, 204, 186, 0.36)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, h - 36);
  ctx.lineTo(w, h - 36);
  ctx.stroke();

  ctx.fillStyle = '#a8c9bc';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  const ticks: Array<[number, string]> = [
    [0.05, '-0.68'],
    [0.25, '-0.38'],
    [0.5, '0.00 mm'],
    [0.75, '+0.38'],
    [0.95, '+0.68'],
  ];
  for (const [f, lbl] of ticks) {
    const tx = f * w;
    ctx.beginPath();
    ctx.moveTo(tx, h - 36);
    ctx.lineTo(tx, h - 24);
    ctx.stroke();
    ctx.fillText(lbl, tx, h - 9);
  }
  ctx.textAlign = 'left';
}

/** Paint the physical detector display monitor canvas (goes completely dark when monitorOn is false). */
export function drawCh4MonitorCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: {
    monitorOn: boolean;
    detectorConnected: boolean;
    scenarioId: string;
    leftCount: number;
    rightCount: number;
    totalHits: number;
    distinguishabilityD: number;
    visibilityV: number;
    recentEvents: string[];
  },
): void {
  if (!state.monitorOn) {
    ctx.fillStyle = '#090b0d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1b2026';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    // Tiny honest physical label so player knows power is off (NOT frozen data).
    ctx.fillStyle = 'rgba(130, 140, 150, 0.42)';
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('DISPLAY POWER OFF', w / 2, h / 2 - 8);
    ctx.font = '400 14px "Inter", "Liberation Sans", sans-serif';
    ctx.fillStyle = 'rgba(130, 140, 150, 0.30)';
    ctx.fillText(
      state.detectorConnected
        ? 'Path detector coil remains physically active'
        : 'No path detector linked',
      w / 2,
      h / 2 + 20,
    );
    ctx.textAlign = 'left';
    return;
  }

  ctx.fillStyle = '#101519';
  ctx.fillRect(0, 0, w, h);

  // Header
  ctx.fillStyle = '#1a232a';
  ctx.fillRect(0, 0, w, 46);
  ctx.fillStyle = state.detectorConnected ? '#d4ad6b' : '#94b5ab';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText(
    state.detectorConnected
      ? `PATH DETECTOR · LIVE (${state.scenarioId})`
      : `PATH DETECTOR · DISCONNECTED (${state.scenarioId})`,
    18,
    30,
  );

  if (!state.detectorConnected) {
    ctx.fillStyle = '#c9d7d3';
    ctx.font = '500 22px "Inter", "Liberation Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No Which-Path Sensor Linked', w / 2, 134);
    ctx.fillStyle = '#8fa49e';
    ctx.font = '400 16px "Inter", "Liberation Sans", sans-serif';
    ctx.fillText(
      state.scenarioId === 'A'
        ? 'Single mechanical slit open · diffraction only'
        : 'Both slits coherent · interference preserved',
      w / 2,
      172,
    );
    ctx.fillStyle = '#d4ad6b';
    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(`Screen Hits: ${state.totalHits}`, w / 2, 224);
    ctx.textAlign = 'left';
    return;
  }

  // Recorded L / R bars
  const sumLR = Math.max(1, state.leftCount + state.rightCount);
  const fL = state.leftCount / sumLR;
  const fR = state.rightCount / sumLR;

  ctx.fillStyle = '#d9e1e6';
  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.fillText(`SLIT L: ${state.leftCount}`, 22, 84);
  ctx.fillText(`SLIT R: ${state.rightCount}`, 22, 134);

  const barX = 180;
  const barW = w - barX - 24;
  ctx.fillStyle = '#1f2a32';
  ctx.fillRect(barX, 66, barW, 24);
  ctx.fillStyle = '#c89e5a';
  ctx.fillRect(barX, 66, Math.round(barW * fL), 24);

  ctx.fillStyle = '#1f2a32';
  ctx.fillRect(barX, 116, barW, 24);
  ctx.fillStyle = '#6f99b2';
  ctx.fillRect(barX, 116, Math.round(barW * fR), 24);

  // D / V / Helstrom readout strip
  ctx.fillStyle = '#242f38';
  ctx.fillRect(18, 162, w - 36, 38);
  ctx.fillStyle = '#e7edf2';
  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.fillText(
    `D=${state.distinguishabilityD.toFixed(2)}   V=${state.visibilityV.toFixed(2)}   V²+D²=${(
      state.visibilityV ** 2 +
      state.distinguishabilityD ** 2
    ).toFixed(2)}`,
    30,
    187,
  );

  // Recent event log
  ctx.fillStyle = '#8d9ba6';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText('RECENT RECORDED EVENTS:', 22, 224);
  ctx.fillStyle = '#c6d5de';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  const lines = state.recentEvents.slice(-3);
  lines.forEach((line, idx) => {
    ctx.fillText(line, 22, 250 + idx * 21);
  });
}

/** Paint the angled digital electron counter & emission console canvas. */
export function drawCh4CounterCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: {
    scenarioId: string;
    totalHits: number;
    emissionRate: number;
    visibilityV: number;
    distinguishabilityD: number;
    beamActive: boolean;
  },
): void {
  ctx.fillStyle = '#13171b';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#53606c';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.fillStyle = '#9aa7b2';
  ctx.font = '600 15px "Inter", "Liberation Sans", sans-serif';
  ctx.fillText(`SCENARIO ${state.scenarioId} · ELECTRON COUNTER`, 20, 32);

  ctx.fillStyle = state.beamActive ? '#d8ad62' : '#7b8790';
  ctx.font = '700 54px "JetBrains Mono", monospace';
  ctx.fillText(String(state.totalHits).padStart(5, '0'), 20, 98);

  ctx.fillStyle = '#cfd8de';
  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.fillText(`${state.beamActive ? 'BEAM ON' : 'PAUSED'} · ${state.emissionRate} e⁻/s`, 20, 134);

  ctx.fillStyle = '#89b8a6';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(`V = ${state.visibilityV.toFixed(2)}`, 20, 168);
  ctx.fillStyle = '#88b2cf';
  ctx.fillText(`D = ${state.distinguishabilityD.toFixed(2)}`, 160, 168);
}

