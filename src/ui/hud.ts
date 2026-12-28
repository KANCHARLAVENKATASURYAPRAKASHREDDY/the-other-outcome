// Top HUD toolbar, chapter switcher, single-<h1> coordinator, seated station bar,
// contextual interaction prompt, synchronized bottom narration dock, and subtle toasts.

import type { ChapterId } from '../physics/resultsDb';
import type { Interactable, NarrationManagerApi, NarrationSnapshot, StationDefinition } from '../core/types';
import { CHAPTER_TITLES } from '../core/chapterManager';

export interface HudUIOptions {
  narration: NarrationManagerApi;
  onNavigateChapter: (id: ChapterId) => void;
  onToggleSeated: () => void;
  onPrevStation: () => void;
  onNextStation: () => void;
  onToggleNotebook: () => void;
  onOpenSettings: () => void;
  onTriggerInteract: () => void;
  onNarrationRateChange: (rate: number) => void;
  onNarrationMuteToggle: () => void;
}

export interface HudUI {
  setActiveChapter(id: ChapterId): void;
  setSeatedState(seated: boolean): void;
  setStation(station: StationDefinition | null, hasMultiple: boolean): void;
  setNotebookExpanded(expanded: boolean): void;
  setHoveredInteractable(item: Interactable | null): void;
  setQuickControls(el: HTMLElement | null): void;
  setCurtainActive(active: boolean): void;
  showToast(message: string, tone?: 'info' | 'warm' | 'warn'): void;
  showPointerHint(visible: boolean): void;
  getSettingsButton(): HTMLButtonElement;
  dispose(): void;
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing required HUD element #${id}`);
  return node as T;
}

function swapHeadingTag(targetId: string, newTag: 'h1' | 'span' | 'div'): HTMLElement {
  const current = document.getElementById(targetId);
  if (!current) throw new Error(`Missing heading node #${targetId}`);
  if (current.tagName.toLowerCase() === newTag) return current;
  const replacement = document.createElement(newTag);
  replacement.id = current.id;
  replacement.className = current.className;
  for (const attr of Array.from(current.attributes)) {
    if (attr.name !== 'id' && attr.name !== 'class') {
      replacement.setAttribute(attr.name, attr.value);
    }
  }
  replacement.textContent = current.textContent;
  current.replaceWith(replacement);
  return replacement;
}

export function createHudUI(options: HudUIOptions): HudUI {
  const homeBtn = el<HTMLButtonElement>('hud-home-btn');
  const chaptersBtn = el<HTMLButtonElement>('hud-chapters-btn');
  const chaptersMenu = el<HTMLElement>('hud-chapters-menu');
  const seatedBtn = el<HTMLButtonElement>('hud-seated-toggle');
  const stationBar = el<HTMLDivElement>('hud-station-bar');
  const stationPrevBtn = el<HTMLButtonElement>('hud-station-prev');
  const stationLabel = el<HTMLSpanElement>('hud-station-label');
  const stationNextBtn = el<HTMLButtonElement>('hud-station-next');
  const notebookBtn = el<HTMLButtonElement>('hud-notebook-toggle');
  const settingsBtn = el<HTMLButtonElement>('hud-settings-btn');
  const crosshair = el<HTMLDivElement>('hud-crosshair');
  const interactPrompt = el<HTMLDivElement>('hud-interact-prompt');
  const interactBtn = el<HTMLButtonElement>('hud-interact-btn');
  const interactLabel = el<HTMLSpanElement>('hud-interact-label');
  const pointerHint = el<HTMLDivElement>('pointer-lock-hint');
  const quickControls = el<HTMLDivElement>('hud-quick-controls');
  const curtain = el<HTMLDivElement>('transition-curtain');
  const toastEl = el<HTMLDivElement>('hud-toast');

  // Narration elements.
  const narrBar = el<HTMLElement>('narration-bar');
  const narrSpeaker = el<HTMLSpanElement>('narration-speaker');
  const narrModeTag = el<HTMLSpanElement>('narration-mode-tag');
  const narrSubtitle = el<HTMLParagraphElement>('narration-subtitle');
  const narrProgress = el<HTMLDivElement>('narration-progress');
  const narrPauseBtn = el<HTMLButtonElement>('narration-pause-btn');
  const narrReplayBtn = el<HTMLButtonElement>('narration-replay-btn');
  const narrSkipBtn = el<HTMLButtonElement>('narration-skip-btn');
  const narrMuteBtn = el<HTMLButtonElement>('narration-mute-btn');
  const narrSpeedSlider = el<HTMLInputElement>('narration-speed-slider');
  const narrSpeedValue = el<HTMLSpanElement>('narration-speed-value');

  const navButtons: Array<{ id: ChapterId; node: HTMLButtonElement }> = [
    { id: 'intro', node: el<HTMLButtonElement>('hud-nav-intro') },
    { id: 'ch1', node: el<HTMLButtonElement>('hud-nav-ch1') },
    { id: 'ch2', node: el<HTMLButtonElement>('hud-nav-ch2') },
    { id: 'ch3', node: el<HTMLButtonElement>('hud-nav-ch3') },
    { id: 'ch4', node: el<HTMLButtonElement>('hud-nav-ch4') },
  ];

  const interactKey = interactBtn.querySelector('.interact-key') as HTMLSpanElement | null;
  const narrTextCol = narrBar.querySelector('.narration-text-col') as HTMLDivElement | null;
  const narrProgressTrack = narrBar.querySelector('.narration-progress-track') as HTMLDivElement | null;
  const narrSpeedWrap = narrBar.querySelector('.narr-speed-wrap') as HTMLLabelElement | null;

  let activeChapter: ChapterId = 'intro';
  let toastTimer: number | null = null;
  let seatedActive = false;

  // Diff cache to avoid rewriting unchanged narration DOM nodes at 60 Hz.
  let prevRateStr = '';
  let prevMuted: boolean | null = null;
  let prevPaused: boolean | null = null;
  let prevBarMode: 'hidden' | 'active' | 'idle' = 'hidden';
  let prevSpeaker = '';
  let prevSubtitle = '';
  let prevPct = -1;
  let prevModeTag = '';
  let prevModeTagHidden: boolean | null = null;

  const setMenuOpen = (open: boolean): void => {
    chaptersMenu.hidden = !open;
    chaptersBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  const syncToastMobileOffset = (): void => {
    if (toastEl.hidden) {
      toastEl.style.top = '';
      return;
    }
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
    let lowestTop = 0;
    if (!isMobile) {
      if (quickControls.childElementCount > 0) {
        lowestTop = Math.max(lowestTop, quickControls.getBoundingClientRect().bottom);
      }
      toastEl.style.top = lowestTop > 0 ? `${Math.ceil(lowestTop + 10)}px` : '';
      return;
    }
    if (!stationBar.hidden) {
      lowestTop = Math.max(lowestTop, stationBar.getBoundingClientRect().bottom);
    }
    if (quickControls.childElementCount > 0) {
      lowestTop = Math.max(lowestTop, quickControls.getBoundingClientRect().bottom);
    }
    if (activeChapter === 'intro' && !narrBar.hidden && narrBar.dataset.mode === 'active') {
      lowestTop = Math.max(lowestTop, narrBar.getBoundingClientRect().bottom);
    }
    toastEl.style.top = lowestTop > 0 ? `${Math.ceil(lowestTop + 10)}px` : '';
  };

  const handleChaptersToggle = (e: Event): void => {
    e.stopPropagation();
    setMenuOpen(chaptersMenu.hidden);
  };

  const handleDocClick = (e: MouseEvent): void => {
    if (!chaptersMenu.hidden && !chaptersMenu.contains(e.target as Node) && e.target !== chaptersBtn) {
      setMenuOpen(false);
    }
  };

  const handleHome = (): void => {
    setMenuOpen(false);
    options.onNavigateChapter('intro');
  };

  const handleKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLElement) {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.target.closest('dialog[open]')) return;
    }

    if (e.key === 'Escape' && !chaptersMenu.hidden) {
      setMenuOpen(false);
      chaptersBtn.focus();
      return;
    }
    if (e.code === 'KeyN' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      options.onToggleNotebook();
      return;
    }
    if (e.key === '[' && seatedActive) {
      options.onPrevStation();
      return;
    }
    if (e.key === ']' && seatedActive) {
      options.onNextStation();
      return;
    }
    if (activeChapter === 'intro' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.key === '1') options.onNavigateChapter('ch1');
      if (e.key === '2') options.onNavigateChapter('ch2');
      if (e.key === '3') options.onNavigateChapter('ch3');
      if (e.key === '4') options.onNavigateChapter('ch4');
    }
  };

  const updateNarrationUi = (snap: NarrationSnapshot): void => {
    const rateStr = `${snap.rate.toFixed(2)}×`;
    if (rateStr !== prevRateStr) {
      prevRateStr = rateStr;
      narrSpeedSlider.value = String(snap.rate);
      narrSpeedValue.textContent = rateStr;
    }

    if (snap.muted !== prevMuted) {
      prevMuted = snap.muted;
      narrMuteBtn.setAttribute('aria-pressed', snap.muted ? 'true' : 'false');
      const muteLabel = snap.muted ? 'Unmute narration' : 'Mute spoken voice';
      narrMuteBtn.title = muteLabel;
      narrMuteBtn.setAttribute('aria-label', muteLabel);
    }

    const isPaused = snap.status === 'paused';
    if (isPaused !== prevPaused) {
      prevPaused = isPaused;
      narrPauseBtn.textContent = isPaused ? '▶' : '❚❚';
      const pauseLabel = isPaused ? 'Resume narration' : 'Pause narration';
      narrPauseBtn.title = pauseLabel;
      narrPauseBtn.setAttribute('aria-label', pauseLabel);
    }

    const hasActiveSubtitle = Boolean(snap.activeEvent && snap.subtitlesEnabled);
    const showCompactDock = !hasActiveSubtitle && (snap.activeEvent !== null || snap.lastEvent !== null);
    const nextMode: 'hidden' | 'active' | 'idle' = hasActiveSubtitle
      ? 'active'
      : showCompactDock
        ? 'idle'
        : 'hidden';

    if (nextMode !== prevBarMode) {
      prevBarMode = nextMode;
      narrBar.dataset.mode = nextMode;
      if (nextMode === 'hidden') {
        narrBar.hidden = true;
      } else {
        narrBar.hidden = false;
        const isIdlePill = nextMode === 'idle';
        if (narrTextCol) narrTextCol.hidden = isIdlePill;
        if (narrProgressTrack) narrProgressTrack.hidden = isIdlePill;
        narrPauseBtn.hidden = isIdlePill && snap.activeEvent === null;
        narrSkipBtn.hidden = isIdlePill && snap.activeEvent === null;
        if (narrSpeedWrap) narrSpeedWrap.hidden = isIdlePill;
      }
      if (!toastEl.hidden) {
        syncToastMobileOffset();
      }
    } else if (nextMode === 'idle') {
      // Keep pause/skip visible when speaking with subtitles turned off.
      const hideActiveBtns = snap.activeEvent === null;
      if (narrPauseBtn.hidden !== hideActiveBtns) narrPauseBtn.hidden = hideActiveBtns;
      if (narrSkipBtn.hidden !== hideActiveBtns) narrSkipBtn.hidden = hideActiveBtns;
    }

    if (nextMode !== 'active' || !snap.activeEvent) {
      if (prevPct !== 0) {
        prevPct = 0;
        narrProgress.style.width = '0%';
        narrProgress.setAttribute('aria-valuenow', '0');
      }
      return;
    }

    if (snap.activeEvent.speaker !== prevSpeaker) {
      prevSpeaker = snap.activeEvent.speaker;
      narrSpeaker.textContent = prevSpeaker;
    }
    if (snap.activeEvent.text !== prevSubtitle) {
      prevSubtitle = snap.activeEvent.text;
      narrSubtitle.textContent = prevSubtitle;
      if (!toastEl.hidden) {
        syncToastMobileOffset();
      }
    }

    const pct = Math.round(Math.max(0, Math.min(100, snap.progress * 100)));
    if (pct !== prevPct) {
      prevPct = pct;
      narrProgress.style.width = `${pct}%`;
      narrProgress.setAttribute('aria-valuenow', String(pct));
    }

    const hideModeTag = snap.mode !== 'timed-fallback';
    const nextTagText = snap.muted ? 'Muted · Subtitles' : 'Timed Subtitles';
    if (hideModeTag !== prevModeTagHidden) {
      prevModeTagHidden = hideModeTag;
      narrModeTag.hidden = hideModeTag;
    }
    if (!hideModeTag && nextTagText !== prevModeTag) {
      prevModeTag = nextTagText;
      narrModeTag.textContent = nextTagText;
    }
  };

  const unsubNarration = options.narration.subscribe(updateNarrationUi);

  const handleSpeedInput = (): void => {
    const val = Number.parseFloat(narrSpeedSlider.value);
    if (Number.isFinite(val)) {
      options.onNarrationRateChange(val);
    }
  };

  const handlePause = (): void => options.narration.togglePause();
  const handleReplay = (): void => {
    options.narration.replayLast();
  };
  const handleSkip = (): void => options.narration.skipCurrent();
  const handleResize = (): void => {
    if (!toastEl.hidden) syncToastMobileOffset();
  };

  homeBtn.addEventListener('click', handleHome);
  chaptersBtn.addEventListener('click', handleChaptersToggle);
  document.addEventListener('click', handleDocClick);
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('resize', handleResize);
  seatedBtn.addEventListener('click', options.onToggleSeated);
  stationPrevBtn.addEventListener('click', options.onPrevStation);
  stationNextBtn.addEventListener('click', options.onNextStation);
  notebookBtn.addEventListener('click', options.onToggleNotebook);
  settingsBtn.addEventListener('click', options.onOpenSettings);
  interactBtn.addEventListener('click', options.onTriggerInteract);

  narrPauseBtn.addEventListener('click', handlePause);
  narrReplayBtn.addEventListener('click', handleReplay);
  narrSkipBtn.addEventListener('click', handleSkip);
  narrMuteBtn.addEventListener('click', options.onNarrationMuteToggle);
  narrSpeedSlider.addEventListener('input', handleSpeedInput);

  const navCleanups: Array<() => void> = [];
  for (const item of navButtons) {
    const onNav = () => {
      setMenuOpen(false);
      options.onNavigateChapter(item.id);
    };
    item.node.addEventListener('click', onNav);
    navCleanups.push(() => item.node.removeEventListener('click', onNav));
  }

  return {
    setActiveChapter(id: ChapterId): void {
      activeChapter = id;
      document.body.dataset.chapter = id;
      const isIntro = id === 'intro';

      // Guarantee strictly ONE <h1> in the active DOM at any moment.
      if (isIntro) {
        swapHeadingTag('hud-chapter-title', 'span').textContent = 'The Other Outcome';
        swapHeadingTag('intro-heading', 'h1');
      } else {
        swapHeadingTag('intro-heading', 'div');
        swapHeadingTag('hud-chapter-title', 'h1').textContent = CHAPTER_TITLES[id];
      }

      const introOverlay = document.getElementById('intro-overlay');
      if (introOverlay) {
        introOverlay.hidden = !isIntro;
      }

      for (const item of navButtons) {
        item.node.classList.toggle('is-current', item.id === id);
        if (item.id === id) {
          item.node.setAttribute('aria-current', 'page');
        } else {
          item.node.removeAttribute('aria-current');
        }
      }
      if (!toastEl.hidden) syncToastMobileOffset();
    },

    setSeatedState(seated: boolean): void {
      seatedActive = seated;
      seatedBtn.setAttribute('aria-pressed', seated ? 'true' : 'false');
      document.body.classList.toggle('seated-mode', seated);
      stationBar.hidden = !seated;
      if (!toastEl.hidden) syncToastMobileOffset();
    },

    setStation(station: StationDefinition | null, hasMultiple: boolean): void {
      if (!station) {
        stationLabel.textContent = 'Free View';
        stationPrevBtn.disabled = true;
        stationNextBtn.disabled = true;
        return;
      }
      stationLabel.textContent = station.label;
      stationPrevBtn.disabled = !hasMultiple;
      stationNextBtn.disabled = !hasMultiple;
    },

    setNotebookExpanded(expanded: boolean): void {
      notebookBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    },

    setHoveredInteractable(item: Interactable | null): void {
      if (!item) {
        crosshair.classList.remove('is-hovering');
        interactPrompt.hidden = true;
        delete interactPrompt.dataset.disabled;
        interactBtn.setAttribute('aria-disabled', 'false');
        return;
      }
      if (!item.enabled) {
        crosshair.classList.remove('is-hovering');
        if (item.disabledHint) {
          interactPrompt.hidden = false;
          interactPrompt.dataset.disabled = 'true';
          interactBtn.setAttribute('aria-disabled', 'true');
          if (interactKey) interactKey.textContent = 'Locked';
          interactLabel.textContent = item.disabledHint;
          interactBtn.title = item.disabledHint;
        } else {
          interactPrompt.hidden = true;
        }
        return;
      }
      crosshair.classList.add('is-hovering');
      interactPrompt.hidden = false;
      delete interactPrompt.dataset.disabled;
      interactBtn.setAttribute('aria-disabled', 'false');
      if (interactKey) interactKey.textContent = 'E / Click';
      interactLabel.textContent = item.label;
      interactBtn.title = item.actionHint;
    },

    setQuickControls(node: HTMLElement | null): void {
      quickControls.textContent = '';
      if (node) {
        quickControls.appendChild(node);
      }
      if (!toastEl.hidden) syncToastMobileOffset();
    },

    setCurtainActive(active: boolean): void {
      curtain.classList.toggle('is-active', active);
    },

    showToast(message: string, tone: 'info' | 'warm' | 'warn' = 'info'): void {
      if (toastTimer !== null) {
        window.clearTimeout(toastTimer);
        toastTimer = null;
      }
      toastEl.textContent = message;
      toastEl.dataset.tone = tone;
      toastEl.hidden = false;
      syncToastMobileOffset();
      toastTimer = window.setTimeout(() => {
        toastEl.hidden = true;
        toastEl.style.top = '';
        toastTimer = null;
      }, 3600);
    },

    showPointerHint(visible: boolean): void {
      pointerHint.hidden = !visible;
    },

    getSettingsButton(): HTMLButtonElement {
      return settingsBtn;
    },

    dispose(): void {
      unsubNarration();
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      homeBtn.removeEventListener('click', handleHome);
      chaptersBtn.removeEventListener('click', handleChaptersToggle);
      document.removeEventListener('click', handleDocClick);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      seatedBtn.removeEventListener('click', options.onToggleSeated);
      stationPrevBtn.removeEventListener('click', options.onPrevStation);
      stationNextBtn.removeEventListener('click', options.onNextStation);
      notebookBtn.removeEventListener('click', options.onToggleNotebook);
      settingsBtn.removeEventListener('click', options.onOpenSettings);
      interactBtn.removeEventListener('click', options.onTriggerInteract);
      narrPauseBtn.removeEventListener('click', handlePause);
      narrReplayBtn.removeEventListener('click', handleReplay);
      narrSkipBtn.removeEventListener('click', handleSkip);
      narrMuteBtn.removeEventListener('click', options.onNarrationMuteToggle);
      narrSpeedSlider.removeEventListener('input', handleSpeedInput);
      for (const off of navCleanups) off();
    },
  };
}
