// Tabbed Copenhagen vs. Many-Worlds comparison modal pulling directly from src/physics/interpretations.ts
// and live saved Ch 01 sealed-box state. Accessible focus return and Escape close.

import {
  COMPARISON_ROWS,
  HISTORICAL_COPENHAGEN_VARIANTS,
  getEpistemicBadge,
} from '../physics/interpretations';
import type { ChapterId, ResultsDb } from '../physics/resultsDb';

export type ComparisonTab = 'matrix' | 'cat' | 'empirical';

export interface ComparisonOverlayOptions {
  resultsDb: ResultsDb;
  onNavigateChapter: (id: ChapterId) => void;
  onModalOpened?: () => void;
}

export interface ComparisonOverlayUI {
  open(tab?: ComparisonTab, returnFocusTo?: HTMLElement | null): void;
  close(): void;
  isOpen(): boolean;
  dispose(): void;
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing required comparison element #${id}`);
  return node as T;
}

function makeBadge(kind: Parameters<typeof getEpistemicBadge>[0]): HTMLSpanElement {
  const info = getEpistemicBadge(kind);
  const span = document.createElement('span');
  span.className = 'epistemic-badge';
  span.dataset.kind = info.kind;
  span.textContent = info.label;
  return span;
}

export function createComparisonOverlayUI(options: ComparisonOverlayOptions): ComparisonOverlayUI {
  const dialog = el<HTMLDialogElement>('comparison-modal');
  const closeBtn = el<HTMLButtonElement>('comparison-close-btn');
  const tabBtns: Record<ComparisonTab, HTMLButtonElement> = {
    matrix: el<HTMLButtonElement>('comparison-tab-matrix'),
    cat: el<HTMLButtonElement>('comparison-tab-cat'),
    empirical: el<HTMLButtonElement>('comparison-tab-empirical'),
  };
  const panels: Record<ComparisonTab, HTMLDivElement> = {
    matrix: el<HTMLDivElement>('comparison-panel-matrix'),
    cat: el<HTMLDivElement>('comparison-panel-cat'),
    empirical: el<HTMLDivElement>('comparison-panel-empirical'),
  };
  const recallCard = el<HTMLElement>('comparison-ch1-recall-card');
  const goCh2Btn = el<HTMLButtonElement>('comparison-go-ch2-btn');
  const goCh3Btn = el<HTMLButtonElement>('comparison-go-ch3-btn');

  let lastFocusTarget: HTMLElement | null = null;

  const buildMatrixContent = (): void => {
    panels.matrix.textContent = '';

    const tableWrap = document.createElement('div');
    tableWrap.className = 'comp-table-wrap';

    const table = document.createElement('table');
    table.className = 'comp-table';

    const thead = document.createElement('thead');
    const hRow = document.createElement('tr');
    for (const heading of ['Aspect', 'Copenhagen Tradition', 'Many-Worlds (Everett 1957)']) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = heading;
      hRow.appendChild(th);
    }
    thead.appendChild(hRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const row of COMPARISON_ROWS) {
      const tr = document.createElement('tr');
      tr.id = `comparison-row-${row.id}`;

      const tdAspect = document.createElement('td');
      tdAspect.dataset.label = 'Aspect';
      const aspectTitle = document.createElement('span');
      aspectTitle.className = 'comp-aspect';
      aspectTitle.textContent = row.aspect;
      tdAspect.append(aspectTitle, makeBadge(row.epistemicKind));

      const tdCop = document.createElement('td');
      tdCop.dataset.label = 'Copenhagen Tradition';
      tdCop.textContent = row.copenhagen;

      const tdMwi = document.createElement('td');
      tdMwi.dataset.label = 'Many-Worlds (Everett 1957)';
      tdMwi.textContent = row.manyWorlds;
      if (row.sharedPredictionNote) {
        const note = document.createElement('div');
        note.className = 'comp-note';
        note.textContent = row.sharedPredictionNote;
        tdMwi.appendChild(note);
      }

      tr.append(tdAspect, tdCop, tdMwi);
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    tableWrap.appendChild(table);
    panels.matrix.appendChild(tableWrap);
  };

  const buildCatRecallContent = (): void => {
    recallCard.textContent = '';
    const box = options.resultsDb.getState().ch1.activeSealedBox;

    const head = document.createElement('div');
    const badge = makeBadge(box ? 'thought-experiment' : 'open-question');
    const intro = document.createElement('p');
    intro.className = 'notebook-prose';
    if (box) {
      intro.textContent = `Your recorded box (${box.boxId}) yielded ${box.outcome.toUpperCase()} with decay probability P(decay) = ${(box.decayProbability * 100).toFixed(1)}% over ${box.durationSec}s (T½ = ${box.halfLifeSec}s). Both interpretations respect that exact physical record.`;
    } else {
      intro.textContent =
        'You have not opened a sealed box in Chapter 01 yet. Run Experience 01 — The Unopened Box to tie your own recorded outcome directly into both interpretive lenses.';
    }
    head.append(badge, intro);

    const grid = document.createElement('div');
    grid.className = 'recall-grid';

    const colCop = document.createElement('div');
    colCop.className = 'recall-col';
    const hCop = document.createElement('h3');
    hCop.textContent = 'Copenhagen Lens';
    const pCop = document.createElement('p');
    pCop.textContent = box
      ? `Upon irreversible amplification in the Geiger detector, the apparatus registered a single definite outcome: ${box.outcome.toUpperCase()}. No human gaze or consciousness was required.`
      : 'Copenhagen assigns Born-rule probabilities before measurement and treats irreversible amplification in the apparatus as yielding one definite outcome (alive or dead).';
    colCop.append(hCop, pCop);

    const colMwi = document.createElement('div');
    colMwi.className = 'recall-col';
    const hMwi = document.createElement('h3');
    hMwi.textContent = 'Many-Worlds Lens (Interpretation)';
    const pMwi = document.createElement('p');
    pMwi.textContent = box
      ? `Both decohered branches remain in the universal wavefunction (weight ${((1 - box.decayProbability) * 100).toFixed(1)}% alive, ${(box.decayProbability * 100).toFixed(1)}% dead). The observer in your branch remembers only ${box.outcome.toUpperCase()}.`
      : 'Everettian QM retains both decohered terms in the universal wavefunction; any observer inside a branch experiences only one outcome and cannot communicate with the other.';
    colMwi.append(hMwi, pMwi);

    grid.append(colCop, colMwi);
    recallCard.append(head, grid);
  };

  const buildEmpiricalContent = (): void => {
    panels.empirical.textContent = '';

    const summary = document.createElement('p');
    summary.className = 'notebook-prose';
    summary.textContent =
      'Across every currently feasible laboratory measurement — decay statistics, Stern–Gerlach basis tests, and single-electron double-slit fringes — Copenhagen and Many-Worlds predict identical experimental probabilities.';

    const variantsHeading = document.createElement('h3');
    variantsHeading.className = 'comp-subheading';
    variantsHeading.textContent = 'Historical Copenhagen Viewpoints (Not a Single Creed)';

    const list = document.createElement('div');
    list.className = 'variant-list';
    for (const v of HISTORICAL_COPENHAGEN_VARIANTS) {
      const item = document.createElement('div');
      item.className = 'variant-item';
      const h4 = document.createElement('h4');
      h4.textContent = `${v.thinker} (${v.era})`;
      const p = document.createElement('p');
      p.textContent = v.summary;
      item.append(h4, p);
      if (v.caution) {
        const caution = document.createElement('p');
        caution.className = 'comp-note';
        caution.textContent = v.caution;
        item.appendChild(caution);
      }
      list.appendChild(item);
    }

    panels.empirical.append(makeBadge('established-phenomenon'), summary, variantsHeading, list);
  };

  const setTab = (tab: ComparisonTab): void => {
    (Object.keys(tabBtns) as ComparisonTab[]).forEach((t) => {
      const selected = t === tab;
      tabBtns[t].setAttribute('aria-selected', selected ? 'true' : 'false');
      panels[t].hidden = !selected;
    });
    if (tab === 'cat') buildCatRecallContent();
  };

  const close = (): void => {
    if (dialog.open) dialog.close();
    lastFocusTarget?.focus();
    lastFocusTarget = null;
  };

  const handleBackdrop = (e: MouseEvent): void => {
    if (e.target === dialog) close();
  };

  const handleCloseEvent = (): void => {
    if (lastFocusTarget) {
      lastFocusTarget.focus();
      lastFocusTarget = null;
    }
  };

  const handleTabMatrix = (): void => setTab('matrix');
  const handleTabCat = (): void => setTab('cat');
  const handleTabEmpirical = (): void => setTab('empirical');
  const handleGoCh2 = (): void => {
    close();
    options.onNavigateChapter('ch2');
  };
  const handleGoCh3 = (): void => {
    close();
    options.onNavigateChapter('ch3');
  };

  tabBtns.matrix.addEventListener('click', handleTabMatrix);
  tabBtns.cat.addEventListener('click', handleTabCat);
  tabBtns.empirical.addEventListener('click', handleTabEmpirical);
  closeBtn.addEventListener('click', close);
  dialog.addEventListener('click', handleBackdrop);
  dialog.addEventListener('close', handleCloseEvent);
  goCh2Btn.addEventListener('click', handleGoCh2);
  goCh3Btn.addEventListener('click', handleGoCh3);

  buildMatrixContent();
  buildEmpiricalContent();

  return {
    open(tab: ComparisonTab = 'matrix', returnFocusTo?: HTMLElement | null): void {
      lastFocusTarget = returnFocusTo ?? (document.activeElement as HTMLElement | null);
      buildCatRecallContent();
      setTab(tab);
      options.onModalOpened?.();
      if (!dialog.open) {
        dialog.showModal();
      }
      closeBtn.focus();
    },

    close,
    isOpen(): boolean {
      return dialog.open;
    },

    dispose(): void {
      tabBtns.matrix.removeEventListener('click', handleTabMatrix);
      tabBtns.cat.removeEventListener('click', handleTabCat);
      tabBtns.empirical.removeEventListener('click', handleTabEmpirical);
      closeBtn.removeEventListener('click', close);
      dialog.removeEventListener('click', handleBackdrop);
      dialog.removeEventListener('close', handleCloseEvent);
      goCh2Btn.removeEventListener('click', handleGoCh2);
      goCh3Btn.removeEventListener('click', handleGoCh3);
    },
  };
}
