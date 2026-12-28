// Mobile touch controls: virtual left thumbstick, right drag-look pad, and contextual action buttons.
// Shown on narrow / coarse-pointer viewports (<= 768px) or when touchControlsMode === 'always'.

import type { TouchControlsMode } from '../physics/resultsDb';

export interface MobileControlsOptions {
  onMoveInput: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onInteract: () => void;
  onToggleNotebook: () => void;
  onNextStation: () => void;
}

export interface MobileControlsUI {
  setMode(mode: TouchControlsMode): void;
  setChapterContext(isIntro: boolean): void;
  setInteractVisible(visible: boolean, label?: string): void;
  dispose(): void;
}

export function createMobileControlsUI(options: MobileControlsOptions): MobileControlsUI {
  const container = document.getElementById('mobile-controls') as HTMLDivElement;
  const joystick = document.getElementById('mobile-joystick') as HTMLDivElement;
  const knob = document.getElementById('mobile-joystick-knob') as HTMLDivElement;
  const lookPad = document.getElementById('mobile-look-pad') as HTMLDivElement;
  const interactBtn = document.getElementById('mobile-interact-btn') as HTMLButtonElement;
  const notebookBtn = document.getElementById('mobile-notebook-btn') as HTMLButtonElement;
  const stationBtn = document.getElementById('mobile-jump-station-btn') as HTMLButtonElement;

  let mode: TouchControlsMode = 'auto';
  let isIntro = true;
  let joyPointerId: number | null = null;
  let lookPointerId: number | null = null;
  let lastLookX = 0;
  let lastLookY = 0;
  const maxRadius = 34;

  const isCoarseOrNarrow = (): boolean => {
    const coarse =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    return coarse || window.innerWidth <= 768;
  };

  const updateVisibility = (): void => {
    const shouldShow =
      mode === 'always' ? true : mode === 'hidden' ? false : isCoarseOrNarrow();
    container.hidden = !shouldShow;
    container.dataset.introHidden = isIntro && mode === 'auto' ? 'true' : 'false';
  };

  const resetStick = (): void => {
    joyPointerId = null;
    knob.style.transform = 'translate(0px, 0px)';
    options.onMoveInput(0, 0);
  };

  const handleJoyDown = (e: PointerEvent): void => {
    e.preventDefault();
    joyPointerId = e.pointerId;
    joystick.setPointerCapture(e.pointerId);
    handleJoyMove(e);
  };

  const handleJoyMove = (e: PointerEvent): void => {
    if (e.pointerId !== joyPointerId) return;
    const rect = joystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    options.onMoveInput(dx / maxRadius, dy / maxRadius);
  };

  const handleJoyUp = (e: PointerEvent): void => {
    if (e.pointerId === joyPointerId) {
      resetStick();
    }
  };

  const handleLookDown = (e: PointerEvent): void => {
    e.preventDefault();
    lookPointerId = e.pointerId;
    lastLookX = e.clientX;
    lastLookY = e.clientY;
    lookPad.setPointerCapture(e.pointerId);
  };

  const handleLookMove = (e: PointerEvent): void => {
    if (e.pointerId !== lookPointerId) return;
    const dx = e.clientX - lastLookX;
    const dy = e.clientY - lastLookY;
    lastLookX = e.clientX;
    lastLookY = e.clientY;
    options.onLookDelta(dx * 1.45, dy * 1.45);
  };

  const handleLookUp = (e: PointerEvent): void => {
    if (e.pointerId === lookPointerId) {
      lookPointerId = null;
    }
  };

  const handleResize = (): void => {
    updateVisibility();
  };

  joystick.addEventListener('pointerdown', handleJoyDown);
  joystick.addEventListener('pointermove', handleJoyMove);
  joystick.addEventListener('pointerup', handleJoyUp);
  joystick.addEventListener('pointercancel', handleJoyUp);

  lookPad.addEventListener('pointerdown', handleLookDown);
  lookPad.addEventListener('pointermove', handleLookMove);
  lookPad.addEventListener('pointerup', handleLookUp);
  lookPad.addEventListener('pointercancel', handleLookUp);

  interactBtn.addEventListener('click', options.onInteract);
  notebookBtn.addEventListener('click', options.onToggleNotebook);
  stationBtn.addEventListener('click', options.onNextStation);
  window.addEventListener('resize', handleResize);

  updateVisibility();

  return {
    setMode(nextMode: TouchControlsMode): void {
      mode = nextMode;
      updateVisibility();
    },

    setChapterContext(nextIsIntro: boolean): void {
      isIntro = nextIsIntro;
      updateVisibility();
    },

    setInteractVisible(visible: boolean, label?: string): void {
      interactBtn.hidden = !visible;
      if (label) {
        interactBtn.setAttribute('aria-label', `Interact: ${label}`);
        interactBtn.title = label;
      }
    },

    dispose(): void {
      joystick.removeEventListener('pointerdown', handleJoyDown);
      joystick.removeEventListener('pointermove', handleJoyMove);
      joystick.removeEventListener('pointerup', handleJoyUp);
      joystick.removeEventListener('pointercancel', handleJoyUp);

      lookPad.removeEventListener('pointerdown', handleLookDown);
      lookPad.removeEventListener('pointermove', handleLookMove);
      lookPad.removeEventListener('pointerup', handleLookUp);
      lookPad.removeEventListener('pointercancel', handleLookUp);

      interactBtn.removeEventListener('click', options.onInteract);
      notebookBtn.removeEventListener('click', options.onToggleNotebook);
      stationBtn.removeEventListener('click', options.onNextStation);
      window.removeEventListener('resize', handleResize);
    },
  };
}
