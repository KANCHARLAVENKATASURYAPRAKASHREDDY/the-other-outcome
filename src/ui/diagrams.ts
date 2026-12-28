// Pure offline SVG diagram renderers for the Educational Lab Notebook.
// Renders mathematically faithful curves synchronized to live physics state (zero Chart.js/CDN).

import { sampleDecayCurve } from '../physics/decay';
import type { NotebookDiagramData } from '../core/types';

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(n: number, digits = 2): string {
  return Number.isFinite(n) ? n.toFixed(digits) : '0.00';
}

function renderIntroMap(data: Extract<NotebookDiagramData, { kind: 'intro-map' }>): string {
  const nodes: Array<{ id: 'ch1' | 'ch2' | 'ch3' | 'ch4'; label: string; y: number }> = [
    { id: 'ch1', label: '01 · Unopened Box', y: 26 },
    { id: 'ch2', label: '02 · Other Outcome', y: 60 },
    { id: 'ch3', label: '03 · Measurement', y: 94 },
    { id: 'ch4', label: '04 · Double-Slit', y: 128 },
  ];

  const items = nodes
    .map((n) => {
      const done = data.completed.includes(n.id);
      const registered = data.registered ? data.registered.includes(n.id) : true;
      const fill = done ? '#265c3a' : registered ? '#e8dfd0' : '#ded6c8';
      const stroke = done ? '#265c3a' : registered ? '#7a5c28' : '#8d8476';
      const note =
        n.id === 'ch1' && data.ch1Outcome
          ? data.ch1Outcome.toUpperCase()
          : done
            ? 'DONE'
            : registered
              ? 'READY'
              : 'SOON';
      const noteColor =
        n.id === 'ch1' && data.ch1Outcome === 'dead'
          ? '#8a3228'
          : done
            ? '#265c3a'
            : registered
              ? '#4e463b'
              : '#6b6254';

      return `
        <circle cx="28" cy="${n.y}" r="6" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>
        <text x="46" y="${n.y + 4}" font-family="Cormorant Garamond, Georgia, serif" font-size="14.5" font-weight="600" fill="#1d1b18">${escapeAttr(n.label)}</text>
        <text x="248" y="${n.y + 3.5}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="9.5" fill="${noteColor}">${note}</text>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 260 154" role="img" aria-label="Four quantum experiences pathway map">
      <line x1="28" y1="26" x2="28" y2="128" stroke="#9e8152" stroke-width="1.5" stroke-dasharray="3 3"/>
      ${items}
    </svg>
  `;
}

function renderDecayCurve(data: Extract<NotebookDiagramData, { kind: 'decay-curve' }>): string {
  const w = 260;
  const h = 152;
  const padL = 34;
  const padR = 12;
  const padT = 16;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxT = Math.max(1, data.maxTimeSec);

  const pts = sampleDecayCurve(data.halfLifeSec, maxT, 48);
  const pathD = pts
    .map((p, i) => {
      const x = padL + (p.t / maxT) * plotW;
      const y = padT + (1 - p.pDecayed) * plotH;
      return `${i === 0 ? 'M' : 'L'}${fmt(x, 1)},${fmt(y, 1)}`;
    })
    .join(' ');

  const areaD = `${pathD} L${fmt(padL + plotW, 1)},${fmt(padT + plotH, 1)} L${padL},${fmt(padT + plotH, 1)} Z`;

  const halfX = padL + Math.min(1, data.halfLifeSec / maxT) * plotW;
  const halfY = padT + 0.5 * plotH;
  const curX = padL + Math.min(1, Math.max(0, data.currentTimeSec / maxT)) * plotW;
  const curY = padT + (1 - Math.min(1, Math.max(0, data.decayProb))) * plotH;
  const dotColor = data.outcome === 'dead' ? '#8a3228' : data.outcome === 'alive' ? '#265c3a' : '#7a5c28';

  return `
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Radioactive decay probability curve">
      <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#f2eadc" fill-opacity="0.55" stroke="#9e8152" stroke-opacity="0.45" stroke-width="0.8"/>
      <line x1="${padL}" y1="${fmt(halfY, 1)}" x2="${padL + plotW}" y2="${fmt(halfY, 1)}" stroke="#9e8152" stroke-dasharray="3 3" stroke-width="1"/>
      <line x1="${fmt(halfX, 1)}" y1="${padT}" x2="${fmt(halfX, 1)}" y2="${padT + plotH}" stroke="#9e8152" stroke-dasharray="3 3" stroke-width="1"/>
      <path d="${areaD}" fill="#7a5c28" fill-opacity="0.12"/>
      <path d="${pathD}" fill="none" stroke="#22332a" stroke-width="2.1"/>
      <line x1="${fmt(curX, 1)}" y1="${fmt(curY, 1)}" x2="${fmt(curX, 1)}" y2="${padT + plotH}" stroke="${dotColor}" stroke-width="1.2" stroke-dasharray="2 2"/>
      <circle cx="${fmt(curX, 1)}" cy="${fmt(curY, 1)}" r="4.5" fill="${dotColor}" stroke="#f2eadc" stroke-width="1.2"/>
      <text x="${padL - 4}" y="${padT + 4}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#4e463b">1.0</text>
      <text x="${padL - 4}" y="${fmt(halfY + 3, 1)}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#4e463b">0.5</text>
      <text x="${padL - 4}" y="${padT + plotH + 2}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#4e463b">0</text>
      <text x="${fmt(halfX, 1)}" y="${h - 12}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#7a5c28">T½</text>
      <text x="${padL + plotW}" y="${h - 12}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#4e463b">${Math.round(maxT)}s</text>
      <text x="${padL + 6}" y="${padT + 11}" font-family="Inter, sans-serif" font-size="9" font-weight="600" fill="#22332a">P(decay) = ${(data.decayProb * 100).toFixed(1)}%</text>
    </svg>
  `;
}

function renderBranchTree(data: Extract<NotebookDiagramData, { kind: 'branch-tree' }>): string {
  const pctA = Math.max(0, Math.min(100, data.weightAlive * 100));
  const pctB = Math.max(0, Math.min(100, data.weightDead * 100));
  const strokeA = (1.6 + Math.max(0.05, Math.min(0.95, data.weightAlive)) * 4.0).toFixed(1);
  const strokeB = (1.6 + Math.max(0.05, Math.min(0.95, data.weightDead)) * 4.0).toFixed(1);
  const opA = data.revealed ? (data.activePerspective === 'B' ? '0.32' : '1') : '0.38';
  const opB = data.revealed ? (data.activePerspective === 'A' ? '0.32' : '1') : '0.38';
  const viewedA = data.viewedBranches.includes('A');
  const viewedB = data.viewedBranches.includes('B');
  const meterW = 86;

  return `
    <svg viewBox="0 0 260 160" role="img" aria-label="Educational branching visualization showing decoherence and Born-rule relative-state weights">
      <line x1="16" y1="70" x2="62" y2="70" stroke="#3b2a1e" stroke-width="2.4"/>
      <path d="M 62 70 C 94 70, 98 34, 138 34" fill="none" stroke="#8c5618" stroke-width="${strokeA}" stroke-opacity="${opA}"/>
      <path d="M 62 70 C 94 70, 98 106, 138 106" fill="none" stroke="#284a63" stroke-width="${strokeB}" stroke-opacity="${opB}"/>
      <line x1="112" y1="54" x2="112" y2="86" stroke="#7a5c28" stroke-width="1" stroke-dasharray="2 2" stroke-opacity="${data.revealed ? '0.75' : '0.3'}"/>
      <circle cx="16" cy="70" r="4.5" fill="#3b2a1e"/>
      <circle cx="62" cy="70" r="5.5" fill="#7a5c28"/>
      <circle cx="138" cy="34" r="5.5" fill="#8c5618" fill-opacity="${opA}"/>
      <circle cx="138" cy="106" r="5.5" fill="#284a63" fill-opacity="${opB}"/>
      <text x="12" y="56" font-family="JetBrains Mono, monospace" font-size="8.2" fill="#4e463b">|Ψ₀⟩</text>
      <text x="62" y="90" text-anchor="middle" font-family="Inter, sans-serif" font-size="7.2" fill="#5c5346">entangle</text>
      <text x="112" y="73" text-anchor="middle" font-family="Inter, sans-serif" font-size="6.8" fill="#7a5c28">decohere</text>
      <text x="150" y="25" font-family="Cormorant Garamond, Georgia, serif" font-size="12" font-weight="600" fill="#8c5618" fill-opacity="${opA}">A · Alive${viewedA ? ' ✓' : ''}</text>
      <text x="150" y="38" font-family="JetBrains Mono, monospace" font-size="8.4" fill="#4e463b" fill-opacity="${opA}">|α|² = ${pctA.toFixed(1)}%</text>
      <rect x="150" y="43" width="${meterW}" height="5" rx="1" fill="#ded5c5" fill-opacity="${opA}"/>
      <rect x="150" y="43" width="${fmt((meterW * pctA) / 100, 1)}" height="5" rx="1" fill="#8c5618" fill-opacity="${opA}"/>
      <text x="150" y="97" font-family="Cormorant Garamond, Georgia, serif" font-size="12" font-weight="600" fill="#284a63" fill-opacity="${opB}">B · Dead${viewedB ? ' ✓' : ''}</text>
      <text x="150" y="110" font-family="JetBrains Mono, monospace" font-size="8.4" fill="#4e463b" fill-opacity="${opB}">|β|² = ${pctB.toFixed(1)}%</text>
      <rect x="150" y="115" width="${meterW}" height="5" rx="1" fill="#ded5c5" fill-opacity="${opB}"/>
      <rect x="150" y="115" width="${fmt((meterW * pctB) / 100, 1)}" height="5" rx="1" fill="#284a63" fill-opacity="${opB}"/>
      <text x="130" y="140" text-anchor="middle" font-family="Inter, sans-serif" font-size="7.4" fill="#5c5346">obs_A sees ALIVE only · obs_B sees DECAYED only</text>
      <text x="130" y="152" text-anchor="middle" font-family="Inter, sans-serif" font-size="7.4" font-style="italic" fill="#5c5346">Educational visualization — branches cannot communicate</text>
    </svg>
  `;
}

function renderBlochBorn(data: Extract<NotebookDiagramData, { kind: 'bloch-born' }>): string {
  const cx = 60;
  const cy = 68;
  const r = 42;
  // XZ projection of Bloch vector
  const vx = cx + data.blochX * r;
  const vy = cy - data.blochZ * r;

  let ax = 0;
  let az = 1;
  let basisTitle: string = data.basis;
  if (data.basis === 'X') {
    ax = 1;
    az = 0;
  } else if (data.basis === 'gamma') {
    ax = Math.sin(data.gammaRad);
    az = Math.cos(data.gammaRad);
    basisTitle = `γ=${Math.round((data.gammaRad * 180) / Math.PI)}°`;
  }

  let axisMarkup = '';
  if (data.basis === 'Y') {
    axisMarkup = `<circle cx="${cx}" cy="${cy}" r="9" fill="#f2eadc" fill-opacity="0.72" stroke="#284a63" stroke-width="1.5" stroke-dasharray="3 2"/><circle cx="${cx}" cy="${cy}" r="2.6" fill="#284a63"/><text x="${cx + 12}" y="${cy + 3}" font-family="JetBrains Mono, monospace" font-size="8" fill="#284a63">Y⊙</text>`;
  } else {
    axisMarkup = `<line x1="${fmt(cx - ax * (r + 5), 1)}" y1="${fmt(cy + az * (r + 5), 1)}" x2="${fmt(cx + ax * (r + 5), 1)}" y2="${fmt(cy - az * (r + 5), 1)}" stroke="#284a63" stroke-width="1.5" stroke-dasharray="4 2"/>`;
    if (data.basis === 'gamma') {
      const arcR = 16;
      const gDeg = (data.gammaRad * 180) / Math.PI;
      if (gDeg >= 5 && gDeg <= 175) {
        const endX = cx + Math.sin(data.gammaRad) * arcR;
        const endY = cy - Math.cos(data.gammaRad) * arcR;
        axisMarkup += `<path d="M${cx},${cy - arcR} A${arcR},${arcR} 0 0,1 ${fmt(endX, 1)},${fmt(endY, 1)}" fill="none" stroke="#7a5c28" stroke-width="1.1"/>`;
      }
    }
  }

  const hasEmp = data.empiricalTotal > 0;
  const empPlusFrac = hasEmp ? data.empiricalPlus / data.empiricalTotal : 0;
  const empMinusCount = hasEmp ? Math.max(0, data.empiricalTotal - data.empiricalPlus) : 0;
  const empMinusFrac = hasEmp ? empMinusCount / data.empiricalTotal : 0;
  const barW = 114;
  const collapsedTag =
    data.collapsedOutcome === 0
      ? `COLLAPSED → |${data.labelPlus}⟩ (model)`
      : data.collapsedOutcome === 1
        ? `COLLAPSED → |${data.labelMinus}⟩ (model)`
        : 'XZ projection (Bloch)';

  return `
    <svg viewBox="0 0 260 144" role="img" aria-label="Bloch circle projection and Born rule probability comparison">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="#f2eadc" stroke="#3b2a1e" stroke-width="1.4"/>
      <ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="13" fill="none" stroke="#9e8152" stroke-width="0.9" stroke-dasharray="2 2"/>
      ${axisMarkup}
      ${data.collapsedOutcome !== null ? `<circle cx="${fmt(vx, 1)}" cy="${fmt(vy, 1)}" r="7.2" fill="none" stroke="#8a3228" stroke-opacity="0.45" stroke-width="1.2"/>` : ''}
      <line x1="${cx}" y1="${cy}" x2="${fmt(vx, 1)}" y2="${fmt(vy, 1)}" stroke="#8a3228" stroke-width="2.2"/>
      <circle cx="${fmt(vx, 1)}" cy="${fmt(vy, 1)}" r="3.8" fill="#8a3228"/>
      <text x="${cx}" y="17" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.6" fill="#4e463b">|0⟩</text>
      <text x="${cx}" y="124" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.6" fill="#4e463b">|1⟩</text>
      <text x="${cx + r + 3}" y="${cy + 3}" font-family="JetBrains Mono, monospace" font-size="7.2" fill="#4e463b">|+⟩</text>
      <text x="${cx}" y="138" text-anchor="middle" font-family="Inter, sans-serif" font-size="7" font-style="italic" fill="#5c5346">${escapeAttr(collapsedTag)}</text>

      <text x="128" y="21" font-family="Inter, sans-serif" font-size="8.2" font-weight="600" fill="#4e463b">BORN (${escapeAttr(basisTitle)}) vs EMP</text>
      <text x="128" y="40" font-family="JetBrains Mono, monospace" font-size="8.4" fill="#1d1b18">P(|${escapeAttr(data.labelPlus)}⟩) ${(data.probPlus * 100).toFixed(1)}%</text>
      <rect x="128" y="44" width="${barW}" height="7" rx="1" fill="#ded5c5"/>
      <rect x="128" y="44" width="${fmt(barW * data.probPlus, 1)}" height="7" rx="1" fill="#22332a"/>
      <rect x="128" y="53" width="${barW}" height="5" rx="1" fill="#e8e0d2"/>
      ${hasEmp ? `<rect x="128" y="53" width="${fmt(barW * empPlusFrac, 1)}" height="5" rx="1" fill="#284a63"/>` : ''}

      <text x="128" y="77" font-family="JetBrains Mono, monospace" font-size="8.4" fill="#1d1b18">P(|${escapeAttr(data.labelMinus)}⟩) ${(data.probMinus * 100).toFixed(1)}%</text>
      <rect x="128" y="81" width="${barW}" height="7" rx="1" fill="#ded5c5"/>
      <rect x="128" y="81" width="${fmt(barW * data.probMinus, 1)}" height="7" rx="1" fill="#7a5c28"/>
      <rect x="128" y="90" width="${barW}" height="5" rx="1" fill="#e8e0d2"/>
      ${hasEmp ? `<rect x="128" y="90" width="${fmt(barW * empMinusFrac, 1)}" height="5" rx="1" fill="#284a63"/>` : ''}

      <text x="128" y="112" font-family="JetBrains Mono, monospace" font-size="7.6" fill="#284a63">${
        hasEmp
          ? `Emp: ${data.empiricalPlus}/${data.empiricalTotal} (${(empPlusFrac * 100).toFixed(0)}% / ${(empMinusFrac * 100).toFixed(0)}%)`
          : 'Emp: run Measure or 20 Shots'
      }</text>
      <text x="128" y="124" font-family="Inter, sans-serif" font-size="6.9" fill="#5c5346">Top bar: Born theory · Lower: empirical</text>
      <text x="128" y="138" font-family="Inter, sans-serif" font-size="6.9" fill="#5c5346">y=${fmt(data.blochY, 2)} (into page)</text>
    </svg>
  `;
}

function renderDoubleSlitPdf(data: Extract<NotebookDiagramData, { kind: 'double-slit-pdf' }>): string {
  const w = 260;
  const h = 152;
  const padL = 12;
  const padR = 12;
  const padT = 20;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const len = data.theoreticalPdf.length;
  const pdfMax = Math.max(1e-9, ...data.theoreticalPdf);

  const stepPdf = Math.max(1, Math.floor(len / 80));
  const pathParts: string[] = [];
  let lastIdx = -1;
  for (let i = 0; i < len; i += stepPdf) {
    const x = padL + (i / Math.max(1, len - 1)) * plotW;
    const y = padT + (1 - data.theoreticalPdf[i] / pdfMax) * plotH;
    pathParts.push(`${i === 0 ? 'M' : 'L'}${fmt(x, 1)},${fmt(y, 1)}`);
    lastIdx = i;
  }
  if (len > 0 && lastIdx !== len - 1) {
    const i = len - 1;
    const x = padL + plotW;
    const y = padT + (1 - data.theoreticalPdf[i] / pdfMax) * plotH;
    pathParts.push(`L${fmt(x, 1)},${fmt(y, 1)}`);
  }

  const barCount = Math.min(48, data.histogramCounts.length);
  let bars = '';
  if (data.totalHits > 0 && barCount > 0) {
    const bucketSize = data.histogramCounts.length / barCount;
    const bucketSums: number[] = [];
    for (let b = 0; b < barCount; b += 1) {
      const start = Math.floor(b * bucketSize);
      const end = Math.max(start + 1, Math.floor((b + 1) * bucketSize));
      let sum = 0;
      for (let j = start; j < end && j < data.histogramCounts.length; j += 1) {
        sum += data.histogramCounts[j];
      }
      bucketSums.push(sum);
    }
    const maxBucketSum = Math.max(1, ...bucketSums);
    const bw = plotW / barCount;
    for (let b = 0; b < barCount; b += 1) {
      const norm = Math.min(1, bucketSums[b] / maxBucketSum);
      const bh = norm * plotH;
      if (bh > 0.5) {
        bars += `<rect x="${fmt(padL + b * bw, 1)}" y="${fmt(padT + plotH - bh, 1)}" width="${fmt(Math.max(1, bw - 0.8), 1)}" height="${fmt(bh, 1)}" fill="#7a5c28" fill-opacity="0.45"/>`;
      }
    }
  }

  return `
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Double-slit probability density and empirical electron histogram">
      <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#f2eadc" fill-opacity="0.58" stroke="#9e8152" stroke-opacity="0.4"/>
      ${bars}
      <path d="${pathParts.join(' ')}" fill="none" stroke="#22332a" stroke-width="1.8"/>
      <text x="${padL}" y="13" font-family="Inter, sans-serif" font-size="8.6" font-weight="600" fill="#1d1b18">SCENARIO ${escapeAttr(data.scenario)}${data.monitorOn ? '' : ' · MONITOR OFF'}</text>
      <text x="${w - padR}" y="13" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#7a5c28">n=${data.totalHits}</text>
      <text x="${padL}" y="${h - 16}" font-family="JetBrains Mono, monospace" font-size="8.7" fill="#22332a">V=${fmt(data.visibilityV, 2)}</text>
      <text x="${padL + 64}" y="${h - 16}" font-family="JetBrains Mono, monospace" font-size="8.7" fill="#284a63">D=${fmt(data.distinguishabilityD, 2)}</text>
      <text x="${w - padR}" y="${h - 16}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#4e463b">V²+D²=${fmt(data.visibilityV ** 2 + data.distinguishabilityD ** 2, 2)}</text>
    </svg>
  `;
}

function renderCatRevisit(data: Extract<NotebookDiagramData, { kind: 'cat-revisit' }>): string {
  const outcomeColor = data.outcome === 'alive' ? '#265c3a' : '#8a3228';
  const lensLabel = data.lens === 'copenhagen' ? 'Copenhagen Account' : 'Many-Worlds Account';
  const lensNote =
    data.lens === 'copenhagen'
      ? 'One definite record registered at detector.'
      : 'Both terms persist; this branch sees one.';
  return `
    <svg viewBox="0 0 260 96" role="img" aria-label="Recorded Schrödinger's Cat outcome revisited">
      <rect x="8" y="8" width="244" height="80" rx="3" fill="#f2eadc" stroke="#9e8152" stroke-width="1"/>
      <text x="20" y="30" font-family="Inter, sans-serif" font-size="8.5" font-weight="600" fill="#5c5346">${escapeAttr(lensLabel.toUpperCase())}</text>
      <text x="20" y="54" font-family="Cormorant Garamond, Georgia, serif" font-size="18" font-weight="700" fill="${outcomeColor}">Outcome: ${data.outcome.toUpperCase()}</text>
      <text x="240" y="52" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="9.5" fill="#4e463b">P(d)=${(data.decayProb * 100).toFixed(0)}%</text>
      <text x="20" y="74" font-family="Inter, sans-serif" font-size="9" fill="#4e463b">${escapeAttr(lensNote)}</text>
    </svg>
  `;
}

export function renderNotebookDiagramSvg(data: NotebookDiagramData): string {
  switch (data.kind) {
    case 'none':
      return '';
    case 'intro-map':
      return renderIntroMap(data);
    case 'decay-curve':
      return renderDecayCurve(data);
    case 'branch-tree':
      return renderBranchTree(data);
    case 'bloch-born':
      return renderBlochBorn(data);
    case 'double-slit-pdf':
      return renderDoubleSlitPdf(data);
    case 'cat-revisit':
      return renderCatRevisit(data);
  }
}
