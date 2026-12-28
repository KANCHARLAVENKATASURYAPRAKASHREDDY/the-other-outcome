// Collapsible right-side Educational Lab Notebook (mobile bottom drawer).
// Safely populates deterministic UX spec §D.5 IDs with throttled diagram updates and saved toggle states.

import type { ChapterId } from '../physics/resultsDb';
import type { NotebookState, SaveStoreApi } from '../core/types';
import { renderNotebookDiagramSvg } from './diagrams';

export interface NotebookUI {
  render(state: NotebookState, opts?: { force?: boolean }): void;
  setCollapsed(collapsed: boolean, persist?: boolean): void;
  isCollapsed(): boolean;
  toggleCollapsed(): void;
  setThrottleMs(ms: number): void;
  dispose(): void;
}

export interface NotebookUIOptions {
  saveStore: SaveStoreApi;
  onCollapsedChange?: (collapsed: boolean) => void;
  getThrottleMs?: () => number;
}

function qs<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required notebook element #${id}`);
  return el as T;
}

export function createNotebookUI(options: NotebookUIOptions): NotebookUI {
  const panel = qs<HTMLElement>('notebook-panel');
  const closeBtn = qs<HTMLButtonElement>('notebook-close-btn');
  const chapterLabel = qs<HTMLSpanElement>('notebook-chapter-label');
  const eraLabel = qs<HTMLSpanElement>('notebook-era-label');
  const titleEl = qs<HTMLHeadingElement>('notebook-title');
  const badgeEl = qs<HTMLSpanElement>('notebook-badge');
  const secondaryBadgesEl = qs<HTMLDivElement>('notebook-secondary-badges');
  const disclaimerEl = qs<HTMLDivElement>('notebook-disclaimer');
  const objectiveEl = qs<HTMLParagraphElement>('notebook-objective');
  const stepProgressEl = qs<HTMLDivElement>('notebook-step-progress');
  const explanationEl = qs<HTMLParagraphElement>('notebook-explanation');
  const diagramSection = qs<HTMLElement>('notebook-diagram-section');
  const diagramEl = qs<HTMLDivElement>('notebook-diagram');
  const readingsSection = qs<HTMLElement>('notebook-readings-section');
  const readingsEl = qs<HTMLDListElement>('notebook-readings');
  const discoveriesSection = qs<HTMLElement>('notebook-discoveries-section');
  const discoveriesEl = qs<HTMLUListElement>('notebook-discoveries');
  const equationsSection = qs<HTMLElement>('notebook-equations-section');
  const equationsToggle = qs<HTMLButtonElement>('notebook-equations-toggle');
  const equationsList = qs<HTMLDivElement>('notebook-equations-list');
  const reflectionEl = qs<HTMLParagraphElement>('notebook-reflection');
  const goDeeperToggle = qs<HTMLButtonElement>('notebook-go-deeper-toggle');
  const goDeeperBody = qs<HTMLDivElement>('notebook-go-deeper-body');
  const referencesToggle = qs<HTMLButtonElement>('notebook-references-toggle');
  const referencesBody = qs<HTMLDivElement>('notebook-references-body');
  const actionsEl = qs<HTMLDivElement>('notebook-actions');

  const db = options.saveStore.getDb();
  let currentChapter: ChapterId = 'intro';
  let throttleMs = options.getThrottleMs?.() ?? 66;
  let lastRenderTimeMs = 0;
  let pendingTimer: number | null = null;
  let pendingState: NotebookState | null = null;

  // On narrow viewports start collapsed regardless of saved desktop preference on first view.
  const isMobileInit = typeof window !== 'undefined' && window.innerWidth <= 900;
  let collapsed = isMobileInit ? true : db.getState().ui.notebookCollapsed;

  const applyCollapsedDom = (): void => {
    panel.dataset.collapsed = collapsed ? 'true' : 'false';
    panel.setAttribute('aria-hidden', collapsed ? 'true' : 'false');
    document.body.classList.toggle('notebook-open', !collapsed);
    options.onCollapsedChange?.(collapsed);
  };
  applyCollapsedDom();

  const setCollapsibleState = (
    toggleBtn: HTMLButtonElement,
    bodyEl: HTMLDivElement,
    open: boolean,
  ): void => {
    toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    const chevron = toggleBtn.querySelector('.toggle-chevron');
    if (chevron) chevron.textContent = open ? '−' : '+';
    bodyEl.hidden = !open;
  };

  const renderImmediate = (state: NotebookState): void => {
    currentChapter = state.chapterId;
    chapterLabel.textContent =
      state.chapterNumber === '00' ? 'STUDY INDEX' : `EXPERIENCE ${state.chapterNumber}`;
    eraLabel.textContent = state.era;
    titleEl.textContent = state.title;

    badgeEl.dataset.kind = state.badge.kind;
    badgeEl.textContent = state.badge.label;
    badgeEl.title = state.badge.note ?? '';

    secondaryBadgesEl.textContent = '';
    if (state.secondaryBadges && state.secondaryBadges.length > 0) {
      for (const b of state.secondaryBadges) {
        const span = document.createElement('span');
        span.className = 'epistemic-badge';
        span.dataset.kind = b.kind;
        span.textContent = b.label;
        if (b.note) span.title = b.note;
        secondaryBadgesEl.appendChild(span);
      }
    }

    if (state.disclaimerBanner) {
      disclaimerEl.hidden = false;
      disclaimerEl.dataset.kind = state.disclaimerBanner.kind;
      disclaimerEl.textContent = state.disclaimerBanner.text;
    } else {
      disclaimerEl.hidden = true;
      disclaimerEl.textContent = '';
    }

    objectiveEl.textContent = state.objective;
    if (state.stepProgress) {
      stepProgressEl.hidden = false;
      stepProgressEl.textContent = `Step ${state.stepProgress.current} / ${state.stepProgress.total}`;
    } else {
      stepProgressEl.hidden = true;
      stepProgressEl.textContent = '';
    }

    explanationEl.textContent = state.explanation;

    const svg = renderNotebookDiagramSvg(state.diagram);
    if (svg) {
      diagramSection.hidden = false;
      diagramEl.innerHTML = svg;
    } else {
      diagramSection.hidden = true;
      diagramEl.textContent = '';
    }

    readingsEl.textContent = '';
    readingsSection.hidden = state.readings.length === 0;
    for (const r of state.readings) {
      const dt = document.createElement('dt');
      dt.textContent = r.label;
      const dd = document.createElement('dd');
      dd.id = `nb-read-${r.id}`;
      dd.textContent = r.unit ? `${r.value} ${r.unit}` : r.value;
      if (r.tone) dd.dataset.tone = r.tone;
      readingsEl.append(dt, dd);
    }

    discoveriesEl.textContent = '';
    discoveriesSection.hidden = state.discoveries.length === 0;
    for (const d of state.discoveries) {
      const li = document.createElement('li');
      li.className = `notebook-discovery-item${d.unlocked ? ' is-unlocked' : ''}`;
      const mark = document.createElement('span');
      mark.className = 'discovery-mark';
      mark.textContent = d.unlocked ? '◆' : '◇';
      mark.setAttribute('aria-hidden', 'true');
      const txt = document.createElement('span');
      txt.textContent = d.label;
      li.append(mark, txt);
      discoveriesEl.appendChild(li);
    }

    // Equations collapsible section.
    equationsSection.hidden = state.equations.length === 0;
    equationsList.textContent = '';
    for (const eq of state.equations) {
      const wrap = document.createElement('div');
      wrap.className = 'equation-item';
      const lbl = document.createElement('div');
      lbl.className = 'equation-label';
      lbl.textContent = eq.label;
      const expr = document.createElement('div');
      expr.className = 'equation-expr';
      expr.textContent = eq.expression;
      const mean = document.createElement('div');
      mean.className = 'equation-meaning';
      mean.textContent = eq.plainMeaning;
      wrap.append(lbl, expr, mean);
      equationsList.appendChild(wrap);
    }

    const uiPrefs = db.getState().ui;
    setCollapsibleState(
      equationsToggle,
      equationsList,
      Boolean(uiPrefs.equationsVisibleByChapter[currentChapter]),
    );

    reflectionEl.textContent = state.reflectionQuestion;

    // Go Deeper section.
    goDeeperBody.textContent = '';
    const hasGoDeeper = state.goDeeper.length > 0;
    goDeeperToggle.parentElement!.hidden = !hasGoDeeper;
    for (const item of state.goDeeper) {
      const block = document.createElement('div');
      block.className = 'deeper-item';
      const h3 = document.createElement('h3');
      h3.textContent = item.heading;
      const p = document.createElement('p');
      p.textContent = item.body;
      block.append(h3, p);
      if (item.equation) {
        const eqDiv = document.createElement('div');
        eqDiv.className = 'equation-expr';
        eqDiv.textContent = item.equation;
        block.appendChild(eqDiv);
      }
      goDeeperBody.appendChild(block);
    }
    setCollapsibleState(
      goDeeperToggle,
      goDeeperBody,
      Boolean(uiPrefs.goDeeperOpenByChapter[currentChapter]),
    );

    // Scientific references section.
    referencesBody.textContent = '';
    const hasRefs = state.references.length > 0;
    referencesToggle.parentElement!.hidden = !hasRefs;
    if (hasRefs) {
      const ul = document.createElement('ul');
      ul.className = 'ref-list';
      for (const ref of state.references) {
        const li = document.createElement('li');
        li.className = 'ref-item';
        const authors = document.createTextNode(`${ref.authors} (${ref.year}). `);
        const title = document.createElement('span');
        title.className = 'ref-title';
        title.textContent = ref.title;
        const pub = document.createTextNode(`. ${ref.publication}. ${ref.note}`);
        li.append(authors, title, pub);
        ul.appendChild(li);
      }
      referencesBody.appendChild(ul);
    }
    setCollapsibleState(
      referencesToggle,
      referencesBody,
      Boolean(uiPrefs.referencesOpenByChapter[currentChapter]),
    );

    // Contextual actions.
    actionsEl.textContent = '';
    if (state.actions && state.actions.length > 0) {
      for (const action of state.actions) {
        const btn = document.createElement('button');
        btn.id = action.id;
        btn.type = 'button';
        btn.disabled = Boolean(action.disabled);
        btn.textContent = action.label;
        btn.className =
          action.variant === 'primary'
            ? 'btn-primary'
            : action.variant === 'secondary'
              ? 'btn-secondary'
              : 'btn-subtle';
        btn.addEventListener('click', action.onClick);
        actionsEl.appendChild(btn);
      }
    }

    lastRenderTimeMs = performance.now();
  };

  const handleClose = (): void => {
    setCollapsed(true, true);
  };

  const handleEquationsToggle = (): void => {
    const next = equationsToggle.getAttribute('aria-expanded') !== 'true';
    setCollapsibleState(equationsToggle, equationsList, next);
    const prev = db.getState().ui.equationsVisibleByChapter;
    db.updateUi({ equationsVisibleByChapter: { ...prev, [currentChapter]: next } });
    options.saveStore.save();
  };

  const handleGoDeeperToggle = (): void => {
    const next = goDeeperToggle.getAttribute('aria-expanded') !== 'true';
    setCollapsibleState(goDeeperToggle, goDeeperBody, next);
    const prev = db.getState().ui.goDeeperOpenByChapter;
    db.updateUi({ goDeeperOpenByChapter: { ...prev, [currentChapter]: next } });
    options.saveStore.save();
  };

  const handleReferencesToggle = (): void => {
    const next = referencesToggle.getAttribute('aria-expanded') !== 'true';
    setCollapsibleState(referencesToggle, referencesBody, next);
    const prev = db.getState().ui.referencesOpenByChapter;
    db.updateUi({ referencesOpenByChapter: { ...prev, [currentChapter]: next } });
    options.saveStore.save();
  };

  closeBtn.addEventListener('click', handleClose);
  equationsToggle.addEventListener('click', handleEquationsToggle);
  goDeeperToggle.addEventListener('click', handleGoDeeperToggle);
  referencesToggle.addEventListener('click', handleReferencesToggle);

  const setCollapsed = (nextCollapsed: boolean, persist = true): void => {
    collapsed = nextCollapsed;
    applyCollapsedDom();
    if (persist) {
      db.updateUi({ notebookCollapsed: collapsed });
      options.saveStore.save();
    }
  };

  return {
    render(state: NotebookState, opts: { force?: boolean } = {}): void {
      const now = performance.now();
      const chapterChanged = state.chapterId !== currentChapter;
      if (opts.force || chapterChanged || now - lastRenderTimeMs >= throttleMs) {
        if (pendingTimer !== null) {
          window.clearTimeout(pendingTimer);
          pendingTimer = null;
        }
        pendingState = null;
        renderImmediate(state);
        return;
      }
      pendingState = state;
      if (pendingTimer === null) {
        const wait = Math.max(16, throttleMs - (now - lastRenderTimeMs));
        pendingTimer = window.setTimeout(() => {
          pendingTimer = null;
          if (pendingState) {
            const toRender = pendingState;
            pendingState = null;
            renderImmediate(toRender);
          }
        }, wait);
      }
    },

    setCollapsed,

    isCollapsed(): boolean {
      return collapsed;
    },

    toggleCollapsed(): void {
      setCollapsed(!collapsed, true);
    },

    setThrottleMs(ms: number): void {
      throttleMs = Math.max(16, ms);
    },

    dispose(): void {
      if (pendingTimer !== null) {
        window.clearTimeout(pendingTimer);
        pendingTimer = null;
      }
      closeBtn.removeEventListener('click', handleClose);
      equationsToggle.removeEventListener('click', handleEquationsToggle);
      goDeeperToggle.removeEventListener('click', handleGoDeeperToggle);
      referencesToggle.removeEventListener('click', handleReferencesToggle);
    },
  };
}
