// Accessible native <dialog> Settings Modal using UX spec §D.6 IDs.
// Supports graphics presets, audio/narration controls, local voice select, comfort toggles,
// inline progress reset confirmation (no window.confirm), Escape close, and focus restore.

import type { GraphicsPreset, SettingsState, TouchControlsMode } from '../physics/resultsDb';

export interface SettingsModalOptions {
  getSettings: () => SettingsState;
  getVoices: () => SpeechSynthesisVoice[];
  onChange: (patch: Partial<SettingsState>) => void;
  onResetProgress: () => void;
}

export interface SettingsModalUI {
  open(returnFocusTo?: HTMLElement | null): void;
  close(): void;
  sync(settings: SettingsState): void;
  refreshVoices(): void;
  isOpen(): boolean;
  dispose(): void;
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing required settings element #${id}`);
  return node as T;
}

export function createSettingsModalUI(options: SettingsModalOptions): SettingsModalUI {
  const dialog = el<HTMLDialogElement>('settings-modal');
  const closeBtn = el<HTMLButtonElement>('settings-close-btn');

  const presetBtns: Record<GraphicsPreset, HTMLButtonElement> = {
    auto: el<HTMLButtonElement>('settings-graphics-auto'),
    low: el<HTMLButtonElement>('settings-graphics-low'),
    medium: el<HTMLButtonElement>('settings-graphics-medium'),
    high: el<HTMLButtonElement>('settings-graphics-high'),
  };

  const masterVol = el<HTMLInputElement>('settings-master-volume');
  const sfxVol = el<HTMLInputElement>('settings-sfx-volume');
  const sfxMute = el<HTMLInputElement>('settings-sfx-mute');
  const narrVol = el<HTMLInputElement>('settings-narration-volume');
  const narrRate = el<HTMLInputElement>('settings-narration-rate');
  const voiceSelect = el<HTMLSelectElement>('settings-voice-select');
  const narrMute = el<HTMLInputElement>('settings-narration-mute');
  const subtitlesToggle = el<HTMLInputElement>('settings-subtitles-toggle');
  const seatedToggle = el<HTMLInputElement>('settings-seated-toggle');
  const headBobToggle = el<HTMLInputElement>('settings-headbob-toggle');
  const reducedMotionToggle = el<HTMLInputElement>('settings-reduced-motion-toggle');
  const invertYToggle = el<HTMLInputElement>('settings-invert-y-toggle');
  const sensitivitySlider = el<HTMLInputElement>('settings-sensitivity-slider');
  const touchModeSelect = el<HTMLSelectElement>('settings-touch-mode-select');

  const resetBtn = el<HTMLButtonElement>('settings-reset-progress-btn');
  const resetConfirmRow = el<HTMLDivElement>('settings-reset-confirm-row');
  const resetConfirmBtn = el<HTMLButtonElement>('settings-reset-confirm-btn');
  const resetCancelBtn = el<HTMLButtonElement>('settings-reset-cancel-btn');

  let lastFocusTarget: HTMLElement | null = null;

  const refreshVoices = (): void => {
    const voices = options.getVoices();
    const currentUri = options.getSettings().narrationVoiceUri ?? '';
    voiceSelect.textContent = '';

    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent =
      voices.length > 0
        ? 'Automatic (preferred English voice)'
        : 'Timed subtitle fallback (no local voices detected)';
    voiceSelect.appendChild(defaultOpt);

    for (const v of voices) {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = `${v.name} (${v.lang})`;
      voiceSelect.appendChild(opt);
    }
    voiceSelect.value = currentUri;
  };

  const sync = (s: SettingsState): void => {
    (Object.keys(presetBtns) as GraphicsPreset[]).forEach((p) => {
      presetBtns[p].setAttribute('aria-pressed', s.graphicsPreset === p ? 'true' : 'false');
    });
    masterVol.value = String(s.masterVolume);
    sfxVol.value = String(s.sfxVolume);
    sfxMute.checked = s.sfxMuted;
    narrVol.value = String(s.narrationVolume);
    narrRate.value = String(s.narrationRate);
    narrMute.checked = s.narrationMuted;
    subtitlesToggle.checked = s.subtitlesEnabled;
    seatedToggle.checked = s.seatedMode;
    headBobToggle.checked = s.headBobEnabled;
    reducedMotionToggle.checked = s.reducedMotion;
    invertYToggle.checked = s.invertLookY;
    sensitivitySlider.value = String(s.mouseSensitivity);
    touchModeSelect.value = s.touchControlsMode;
    voiceSelect.value = s.narrationVoiceUri ?? '';
  };

  const close = (): void => {
    resetConfirmRow.hidden = true;
    resetBtn.hidden = false;
    if (dialog.open) {
      dialog.close();
    }
    lastFocusTarget?.focus();
    lastFocusTarget = null;
  };

  const handleBackdropClick = (e: MouseEvent): void => {
    if (e.target === dialog) {
      close();
    }
  };

  const handleDialogClose = (): void => {
    resetConfirmRow.hidden = true;
    resetBtn.hidden = false;
    if (lastFocusTarget) {
      lastFocusTarget.focus();
      lastFocusTarget = null;
    }
  };

  const cleanups: Array<() => void> = [];
  const bind = <K extends keyof HTMLElementEventMap>(
    node: HTMLElement,
    type: K,
    handler: (ev: HTMLElementEventMap[K]) => void,
  ): void => {
    node.addEventListener(type, handler);
    cleanups.push(() => node.removeEventListener(type, handler));
  };

  (Object.keys(presetBtns) as GraphicsPreset[]).forEach((preset) => {
    bind(presetBtns[preset], 'click', () => {
      options.onChange({ graphicsPreset: preset });
    });
  });

  bind(masterVol, 'input', () => options.onChange({ masterVolume: Number(masterVol.value) }));
  bind(sfxVol, 'input', () => options.onChange({ sfxVolume: Number(sfxVol.value) }));
  bind(sfxMute, 'change', () => options.onChange({ sfxMuted: sfxMute.checked }));
  bind(narrVol, 'input', () => options.onChange({ narrationVolume: Number(narrVol.value) }));
  bind(narrRate, 'input', () => options.onChange({ narrationRate: Number(narrRate.value) }));
  bind(voiceSelect, 'change', () =>
    options.onChange({ narrationVoiceUri: voiceSelect.value || null }),
  );
  bind(narrMute, 'change', () => options.onChange({ narrationMuted: narrMute.checked }));
  bind(subtitlesToggle, 'change', () =>
    options.onChange({ subtitlesEnabled: subtitlesToggle.checked }),
  );
  bind(seatedToggle, 'change', () => options.onChange({ seatedMode: seatedToggle.checked }));
  bind(headBobToggle, 'change', () =>
    options.onChange({ headBobEnabled: headBobToggle.checked }),
  );
  bind(reducedMotionToggle, 'change', () =>
    options.onChange({ reducedMotion: reducedMotionToggle.checked }),
  );
  bind(invertYToggle, 'change', () => options.onChange({ invertLookY: invertYToggle.checked }));
  bind(sensitivitySlider, 'input', () =>
    options.onChange({ mouseSensitivity: Number(sensitivitySlider.value) }),
  );
  bind(touchModeSelect, 'change', () =>
    options.onChange({ touchControlsMode: touchModeSelect.value as TouchControlsMode }),
  );

  bind(resetBtn, 'click', () => {
    resetBtn.hidden = true;
    resetConfirmRow.hidden = false;
    resetCancelBtn.focus();
  });

  bind(resetCancelBtn, 'click', () => {
    resetConfirmRow.hidden = true;
    resetBtn.hidden = false;
    resetBtn.focus();
  });

  bind(resetConfirmBtn, 'click', () => {
    options.onResetProgress();
    resetConfirmRow.hidden = true;
    resetBtn.hidden = false;
  });

  closeBtn.addEventListener('click', close);
  dialog.addEventListener('click', handleBackdropClick);
  dialog.addEventListener('close', handleDialogClose);

  sync(options.getSettings());
  refreshVoices();

  return {
    open(returnFocusTo?: HTMLElement | null): void {
      lastFocusTarget = returnFocusTo ?? (document.activeElement as HTMLElement | null);
      refreshVoices();
      sync(options.getSettings());
      if (!dialog.open) {
        dialog.showModal();
      }
      closeBtn.focus();
    },

    close,
    sync,
    refreshVoices,
    isOpen(): boolean {
      return dialog.open;
    },

    dispose(): void {
      for (const off of cleanups) off();
      cleanups.length = 0;
      closeBtn.removeEventListener('click', close);
      dialog.removeEventListener('click', handleBackdropClick);
      dialog.removeEventListener('close', handleDialogClose);
    },
  };
}
