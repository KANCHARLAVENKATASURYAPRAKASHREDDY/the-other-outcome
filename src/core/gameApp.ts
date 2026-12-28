// Central application coordinator owning WebGLRenderer, PMREM room env, context-lost recovery,
// audio/narration/save/graphics/controller/interaction wiring, UI shell, and window.__TOO_DEBUG__.

import * as THREE from 'three';
import type { SettingsState } from '../physics/resultsDb';
import { createAudioManager } from './audioManager';
import { createChapterManager } from './chapterManager';
import { registerAllDialogues } from './dialogueSystem';
import { createFirstPersonController } from './firstPersonController';
import { createGraphicsManager } from './graphicsManager';
import { createInteractionManager } from './interactionManager';
import { createNarrationManager } from './narrationManager';
import { createSaveStore } from './saveStore';
import type { ChapterContext, ChapterFactory, EffectiveQuality, FpsSampleResult } from './types';
import { createComparisonOverlayUI } from '../ui/comparisonOverlay';
import { createHudUI } from '../ui/hud';
import { createMobileControlsUI } from '../ui/mobileControls';
import { createNotebookUI } from '../ui/notebook';
import { createSettingsModalUI } from '../ui/settingsModal';
import { createIntroHubChapter } from '../chapters/IntroHub';

export const APP_VERSION = '1.0.0';

function buildProceduralStudioEnv(renderer: THREE.WebGLRenderer): THREE.Texture | null {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#231e19');

    // Warm tungsten ceiling/desk bounce panels & cool twilight window panel.
    const warmMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.65, 1.05) });
    const coolMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 1.08, 1.32) });
    const softFloorMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.24, 0.16) });

    const lampPanel = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), warmMat);
    lampPanel.position.set(0, 6, 1);
    lampPanel.rotation.x = Math.PI / 2;
    envScene.add(lampPanel);

    const winPanel = new THREE.Mesh(new THREE.PlaneGeometry(5, 6), coolMat);
    winPanel.position.set(7, 1.5, 0);
    winPanel.rotation.y = -Math.PI / 2;
    envScene.add(winPanel);

    const floorPanel = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), softFloorMat);
    floorPanel.position.set(0, -4, 0);
    floorPanel.rotation.x = -Math.PI / 2;
    envScene.add(floorPanel);

    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    warmMat.dispose();
    coolMat.dispose();
    softFloorMat.dispose();
    lampPanel.geometry.dispose();
    winPanel.geometry.dispose();
    floorPanel.geometry.dispose();
    return rt.texture;
  } catch {
    return null;
  }
}

export interface GameApp {
  start(): Promise<void>;
  registerChapter(factory: ChapterFactory): void;
  dispose(): void;
}

export function createGameApp(): GameApp {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const fallbackEl = document.getElementById('webgl-fallback') as HTMLElement;
  const fallbackMsg = document.getElementById('webgl-fallback-message') as HTMLElement;
  const fallbackRetryBtn = document.getElementById('webgl-fallback-retry-btn') as HTMLButtonElement;

  const saveStore = createSaveStore();
  const resultsDb = saveStore.getDb();
  const initialSettings = resultsDb.getState().settings;

  const graphics = createGraphicsManager(initialSettings.graphicsPreset);
  const audio = createAudioManager();
  audio.setMasterVolume(initialSettings.masterVolume);
  audio.setSfxVolume(initialSettings.sfxVolume);
  audio.setSfxMuted(initialSettings.sfxMuted);

  const narration = createNarrationManager({
    resultsDb,
    onGlobalPlayed: () => saveStore.save(),
    initialMuted: initialSettings.narrationMuted,
    initialRate: initialSettings.narrationRate,
    initialVolume: initialSettings.narrationVolume,
    initialVoiceUri: initialSettings.narrationVoiceUri,
    initialSubtitlesEnabled: initialSettings.subtitlesEnabled,
  });
  registerAllDialogues(narration);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    50,
    Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
    0.08,
    80,
  );

  let renderer: THREE.WebGLRenderer | null = null;
  let contextLost = false;
  let envMapTex: THREE.Texture | null = null;
  let rafId = 0;
  let lastFrameMs = 0;
  let elapsedSec = 0;
  let audioUnlocked = false;
  let disposed = false;

  const unlockAudioOnce = (): void => {
    if (audioUnlocked) return;
    audioUnlocked = true;
    void audio.unlock();
  };

  const applyEnvForQuality = (q: EffectiveQuality): void => {
    if (!renderer) return;
    if (q === 'high') {
      if (!envMapTex) {
        envMapTex = buildProceduralStudioEnv(renderer);
      }
      scene.environment = envMapTex;
    } else {
      scene.environment = null;
      if (envMapTex) {
        envMapTex.dispose();
        envMapTex = null;
      }
    }
  };

  const syncBodySettingsClasses = (s: SettingsState): void => {
    document.body.classList.toggle('reduced-motion', s.reducedMotion);
  };
  syncBodySettingsClasses(initialSettings);

  // Initialize UI modules.
  const mobileControls = createMobileControlsUI({
    onMoveInput: (x, y) => controller.setTouchMoveInput(x, y),
    onLookDelta: (dx, dy) => controller.applyLookDelta(dx, dy),
    onInteract: () => {
      unlockAudioOnce();
      interaction.triggerHovered();
    },
    onToggleNotebook: () => notebook.toggleCollapsed(),
    onNextStation: () => controller.nextStation(),
  });
  mobileControls.setMode(initialSettings.touchControlsMode);

  let hud: ReturnType<typeof createHudUI> | null = null;

  const notebook = createNotebookUI({
    saveStore,
    getThrottleMs: () => graphics.getChartThrottleMs(),
    onCollapsedChange: (collapsed) => {
      hud?.setNotebookExpanded(!collapsed);
    },
  });

  const controller = createFirstPersonController({
    camera,
    domElement: canvas,
    getSettings: () => resultsDb.getState().settings,
    onStationChange: (st) => {
      const mod = chapterManager.getCurrentModule();
      const count = mod ? mod.getStations().length : 0;
      hud?.setStation(st, count > 1);
    },
    onFirstInteractGesture: unlockAudioOnce,
  });

  const interaction = createInteractionManager({
    camera,
    domElement: canvas,
    isSeatedMode: () => resultsDb.getState().settings.seatedMode,
    isPointerLocked: () => controller.isPointerLocked(),
    wasLastGestureDrag: () => controller.wasLastGestureDrag(),
    onHoverChange: (item) => {
      hud?.setHoveredInteractable(item);
      mobileControls.setInteractVisible(Boolean(item && item.enabled), item?.label);
    },
    onDisabledInteract: (item) => {
      if (item.disabledHint) {
        hud?.showToast(item.disabledHint, 'warm');
      }
    },
    onFirstInteractGesture: unlockAudioOnce,
  });

  const comparisonOverlay = createComparisonOverlayUI({
    resultsDb,
    onNavigateChapter: (id) => {
      void chapterManager.goTo(id);
    },
    onModalOpened: () => {
      resultsDb.setCh3Preferences({ comparisonModalOpened: true });
      saveStore.save();
    },
  });

  const applySettingsPatch = (patch: Partial<SettingsState>): void => {
    const updated = resultsDb.updateSettings(patch);
    saveStore.save();
    syncBodySettingsClasses(updated);

    if (patch.graphicsPreset !== undefined) {
      graphics.setPreset(updated.graphicsPreset);
      applyEnvForQuality(graphics.getEffectiveQuality());
      notebook.setThrottleMs(graphics.getChartThrottleMs());
    }
    if (patch.masterVolume !== undefined) audio.setMasterVolume(updated.masterVolume);
    if (patch.sfxVolume !== undefined) audio.setSfxVolume(updated.sfxVolume);
    if (patch.sfxMuted !== undefined) audio.setSfxMuted(updated.sfxMuted);
    if (patch.narrationVolume !== undefined) narration.setVolume(updated.narrationVolume);
    if (patch.narrationMuted !== undefined) narration.setMuted(updated.narrationMuted);
    if (patch.narrationRate !== undefined) narration.setRate(updated.narrationRate);
    if (patch.narrationVoiceUri !== undefined) narration.setVoice(updated.narrationVoiceUri);
    if (patch.subtitlesEnabled !== undefined) narration.setSubtitlesEnabled(updated.subtitlesEnabled);
    if (patch.seatedMode !== undefined) {
      controller.setSeatedMode(updated.seatedMode);
      hud?.setSeatedState(updated.seatedMode);
    }
    if (patch.touchControlsMode !== undefined) {
      mobileControls.setMode(updated.touchControlsMode);
    }
    settingsModal.sync(updated);
  };

  const settingsModal = createSettingsModalUI({
    getSettings: () => resultsDb.getState().settings,
    getVoices: () => narration.getAvailableVoices(),
    onChange: applySettingsPatch,
    onResetProgress: () => {
      saveStore.clear(true);
      narration.resetDedup('all');
      hud?.showToast('Laboratory ledger cleared. Starting fresh.', 'info');
      void chapterManager.goTo(chapterManager.getCurrentId(), { instant: true });
    },
  });

  const hudInstance = createHudUI({
    narration,
    onNavigateChapter: (id) => {
      unlockAudioOnce();
      void chapterManager.goTo(id);
    },
    onToggleSeated: () => {
      unlockAudioOnce();
      const next = !resultsDb.getState().settings.seatedMode;
      applySettingsPatch({ seatedMode: next });
      hudInstance.showToast(next ? 'Seated mode enabled — use ‹ › to move between viewpoints.' : 'Free exploration enabled.', 'info');
    },
    onPrevStation: () => controller.prevStation(),
    onNextStation: () => controller.nextStation(),
    onToggleNotebook: () => notebook.toggleCollapsed(),
    onOpenSettings: () => settingsModal.open(hudInstance.getSettingsButton()),
    onTriggerInteract: () => {
      unlockAudioOnce();
      interaction.triggerHovered();
    },
    onNarrationRateChange: (rate) => applySettingsPatch({ narrationRate: rate }),
    onNarrationMuteToggle: () =>
      applySettingsPatch({ narrationMuted: !resultsDb.getState().settings.narrationMuted }),
  });
  hud = hudInstance;

  hudInstance.setSeatedState(initialSettings.seatedMode);
  hudInstance.setNotebookExpanded(!notebook.isCollapsed());

  const chapterManager = createChapterManager({
    buildContext: (scheduleTimer, launchOptions): ChapterContext => ({
      scene,
      camera,
      resultsDb,
      saveStore,
      narration,
      audio,
      graphics,
      controller,
      interaction,
      updateNotebook: (state) => notebook.render(state),
      setQuickControls: (el) => hudInstance.setQuickControls(el),
      navigateToChapter: async (target, opts) => {
        await chapterManager.goTo(target, opts);
      },
      openComparisonModal: (initialTab) => comparisonOverlay.open(initialTab),
      showToast: (message, tone) => hudInstance.showToast(message, tone),
      scheduleTimer,
      getEffectiveQuality: () => graphics.getEffectiveQuality(),
      getSettings: () => resultsDb.getState().settings,
      getRegisteredChapters: () => chapterManager.getRegisteredIds(),
      launchOptions,
    }),
    onBeforeUnmount: () => {
      interaction.setInteractables([]);
      hudInstance.setQuickControls(null);
      narration.clearQueue(true);
      narration.resetDedup('chapter');
    },
    onBeforeMount: (_id, mod) => {
      if (mod.getRoomBounds) {
        controller.setBounds(mod.getRoomBounds());
      }
    },
    onChapterMounted: (id, mod) => {
      hudInstance.setActiveChapter(id);
      if (id === 'intro') {
        notebook.setCollapsed(true, false);
      } else if (window.innerWidth > 900 && !resultsDb.getState().ui.notebookCollapsed) {
        notebook.setCollapsed(false, false);
      }
      mobileControls.setChapterContext(id === 'intro');
      const stations = mod.getStations();
      controller.setStations(stations);
      interaction.setInteractables(mod.getInteractiveObjects());
      resultsDb.markChapterVisited(id);
      resultsDb.updateUi({ lastChapter: id });
      saveStore.save();
    },
    onUnregisteredChapter: (_id, title) => {
      hudInstance.showToast(`${title} will be available once unlocked in this build.`, 'warm');
    },
    setCurtainActive: (active) => hudInstance.setCurtainActive(active),
    isReducedMotion: () => resultsDb.getState().settings.reducedMotion,
  });

  // Register Intro Hub & Ch 01 (Phases 3–5 register ch2–ch4 via registerChapter()).
  chapterManager.register({
    id: 'intro',
    title: 'The Other Outcome',
    load: async () => ({ createChapter: createIntroHubChapter }),
  });
  chapterManager.register({
    id: 'ch1',
    title: '01 — The Unopened Box',
    load: () =>
      import('../chapters/Ch1Schrodinger').then((m) => ({
        createChapter: m.createCh1Schrodinger,
      })),
  });
  chapterManager.register({
    id: 'ch2',
    title: '02 — The Other Outcome',
    load: () =>
      import('../chapters/Ch2ManyWorlds').then((m) => ({
        createChapter: m.createCh2ManyWorlds,
      })),
  });
  chapterManager.register({
    id: 'ch3',
    title: '03 — The Moment of Measurement',
    load: () =>
      import('../chapters/Ch3Copenhagen').then((m) => ({
        createChapter: m.createCh3Copenhagen,
      })),
  });
  chapterManager.register({
    id: 'ch4',
    title: '04 — The Disappearing Pattern',
    load: () =>
      import('../chapters/Ch4DoubleSlit').then((m) => ({
        createChapter: m.createCh4DoubleSlit,
      })),
  });

  const handleResize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (renderer) {
      renderer.setSize(w, h, false);
    }
  };

  const handleContextLost = (e: Event): void => {
    e.preventDefault();
    contextLost = true;
    fallbackMsg.textContent =
      'The WebGL graphics context was interrupted. Click below to restore the laboratory.';
    fallbackEl.hidden = false;
  };

  const handleContextRestored = (): void => {
    contextLost = false;
    fallbackEl.hidden = true;
    applyEnvForQuality(graphics.getEffectiveQuality());
    handleResize();
  };

  const handleRetryClick = (): void => {
    window.location.reload();
  };

  const handleFirstKey = (): void => unlockAudioOnce();

  const initRenderer = (): boolean => {
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.28;
      graphics.attachRenderer(renderer);
      applyEnvForQuality(graphics.getEffectiveQuality());
      handleResize();
      return true;
    } catch (err) {
      console.error('WebGL initialization failed:', err);
      fallbackMsg.textContent =
        'Unable to initialize WebGL 2 in this browser. Hardware or software WebGL acceleration is required.';
      fallbackEl.hidden = false;
      return false;
    }
  };

  const unsubQuality = graphics.onQualityChange((effective) => {
    applyEnvForQuality(effective);
    notebook.setThrottleMs(graphics.getChartThrottleMs());
  });

  // Expose QA / diagnostic handle matching exact TooDebugHandle contract.
  const getWebglInfo = () => {
    if (!renderer) {
      return { renderer: 'unavailable', maxTextureSize: 0, pixelRatio: 1, contextLost: true };
    }
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    return {
      renderer: name,
      maxTextureSize: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)),
      pixelRatio: renderer.getPixelRatio(),
      contextLost,
    };
  };

  window.__TOO_DEBUG__ = {
    version: APP_VERSION,
    getState: () => ({
      version: APP_VERSION,
      chapter: chapterManager.getCurrentId(),
      activeStationId: controller.getActiveStationId(),
      seatedMode: resultsDb.getState().settings.seatedMode,
      notebookCollapsed: notebook.isCollapsed(),
      effectiveQuality: graphics.getEffectiveQuality(),
      configuredPreset: graphics.getConfiguredPreset(),
      camera: controller.getCameraPose(),
      renderer: (() => {
        const st = graphics.getStats();
        return {
          fps: st.fps,
          drawCalls: st.drawCalls,
          triangles: st.triangles,
          pixelRatio: st.pixelRatio,
        };
      })(),
      narration: narration.getState(),
      physics: chapterManager.getCurrentModule()?.getPhysicsSnapshot?.() ?? {},
      saveSummary: resultsDb.getSummary(),
      interactablesCount: interaction.list().length,
    }),
    getCurrentChapter: () => chapterManager.getCurrentId(),
    goToChapter: async (id, opts) => {
      await chapterManager.goTo(id, opts);
    },
    getCameraPose: () => controller.getCameraPose(),
    setCameraPose: (pos, target) => controller.setCameraPose(pos, target, true),
    getStations: () => chapterManager.getCurrentModule()?.getStations() ?? [],
    goToStation: (stationId, instant = true) => controller.goToStation(stationId, instant),
    listInteractables: () =>
      interaction.list().map((it) => ({
        id: it.id,
        label: it.label,
        actionHint: it.actionHint,
        enabled: it.enabled,
        completed: Boolean(it.completed),
        stationId: it.stationId ?? null,
      })),
    triggerInteractable: (id) => interaction.triggerById(id, 'debug'),
    getPhysicsState: () => chapterManager.getCurrentModule()?.getPhysicsSnapshot?.() ?? {},
    setChapterDebugState: (patch) => {
      chapterManager.getCurrentModule()?.setDebugState?.(patch);
    },
    getFpsSample: (frames = 30): Promise<FpsSampleResult> =>
      new Promise((resolve) => {
        const target = Math.max(5, Math.min(240, frames));
        const samples: number[] = [];
        let prev = performance.now();
        const step = () => {
          const now = performance.now();
          samples.push(Math.max(0.5, now - prev));
          prev = now;
          if (samples.length >= target) {
            const sorted = [...samples].sort((a, b) => a - b);
            const avgMs = samples.reduce((a, b) => a + b, 0) / samples.length;
            const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? avgMs;
            resolve({
              avgFps: Math.round((1000 / avgMs) * 10) / 10,
              minFps: Math.round((1000 / (sorted[sorted.length - 1] ?? avgMs)) * 10) / 10,
              maxFps: Math.round((1000 / (sorted[0] ?? avgMs)) * 10) / 10,
              p95FrameMs: Math.round(p95 * 100) / 100,
              samples: samples.length,
            });
            return;
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    getNarrationState: () => narration.getState(),
    getSaveSnapshot: () => resultsDb.getState(),
    resetSave: () => {
      saveStore.clear(true);
      narration.resetDedup('all');
    },
    getWebglInfo,
  };

  const loop = (nowMs: number): void => {
    if (disposed) return;
    rafId = window.requestAnimationFrame(loop);

    const rawDt = lastFrameMs === 0 ? 0.016 : (nowMs - lastFrameMs) / 1000;
    lastFrameMs = nowMs;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    elapsedSec += dt;

    controller.setControlsLocked(settingsModal.isOpen() || comparisonOverlay.isOpen());
    controller.update(dt);
    interaction.update(dt);
    chapterManager.update(dt, elapsedSec);
    narration.tick(rawDt > 0 ? Math.min(250, rawDt * 1000) : 16);
    graphics.sampleFrame(rawDt);

    if (renderer && !contextLost) {
      renderer.render(scene, camera);
    }
  };

  window.addEventListener('resize', handleResize);
  window.addEventListener('keydown', handleFirstKey, { once: true });
  canvas.addEventListener('webglcontextlost', handleContextLost);
  canvas.addEventListener('webglcontextrestored', handleContextRestored);
  fallbackRetryBtn.addEventListener('click', handleRetryClick);

  return {
    registerChapter(factory: ChapterFactory): void {
      chapterManager.register(factory);
    },

    async start(): Promise<void> {
      const ok = initRenderer();
      if (!ok) return;
      await chapterManager.goTo('intro', { instant: true });
      notebook.setCollapsed(true, false);
      lastFrameMs = 0;
      rafId = window.requestAnimationFrame(loop);
    },

    dispose(): void {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      unsubQuality();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleFirstKey);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      fallbackRetryBtn.removeEventListener('click', handleRetryClick);
      chapterManager.dispose();
      interaction.dispose();
      controller.dispose();
      notebook.dispose();
      hudInstance.dispose();
      mobileControls.dispose();
      settingsModal.dispose();
      comparisonOverlay.dispose();
      narration.dispose();
      audio.dispose();
      graphics.dispose();
      if (envMapTex) {
        envMapTex.dispose();
        envMapTex = null;
      }
      if (renderer) {
        renderer.dispose();
        renderer = null;
      }
      delete window.__TOO_DEBUG__;
    },
  };
}
