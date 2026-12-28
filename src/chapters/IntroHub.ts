// Cinematic 1930s Vienna Study Intro Hub — diegetic world menu with darkness→lamp flicker→
// notebook glide, animated rain window, pendulum clock, volumetric light shaft, dust motes,
// and four interactive 3D notebook entries (01–04) plus accessible index bindings.

import * as THREE from 'three';
import { getEpistemicBadge } from '../physics/interpretations';
import type { ChapterId } from '../physics/resultsDb';
import type {
  ChapterContext,
  ChapterModule,
  Interactable,
  NotebookState,
  RoomBounds,
  StationDefinition,
} from '../core/types';
import {
  buildBankersLamp,
  buildBookshelf,
  buildBrassGalvanometer,
  buildInkwellAndQuill,
  buildLeatherChair,
  buildPaperStack,
  buildPendulumClock,
  buildStudyRoom,
  buildWalnutDesk,
  createDustMotes,
  createSoftContactShadow,
  disposeObjectTree,
  type BankersLampHandle,
  type DustMotesHandle,
  type PendulumClockHandle,
  type StudyRoomHandle,
} from '../core/roomHelpers';
import {
  createBrushedBrassTextureSet,
  createChalkboardTexture,
  createClockDialTexture,
  createContactShadowTexture,
  createDustMoteTexture,
  createGalvanometerDialTexture,
  createIntroNotebookSpreadTexture,
  createParchmentTexture,
  createParquetTextureSet,
  createPlasterWallTextureSet,
  createRainGlassTexture,
  createWalnutTextureSet,
  type PbrTextureSet,
} from '../core/textures';

const STATIONS: StationDefinition[] = [
  {
    id: 'intro-overview',
    label: 'Study Overview',
    position: [-0.42, 1.54, 2.34],
    lookAt: [0.68, 1.24, -0.96],
    fov: 54,
    hint: 'Click the open notebook, press 1–4, or use the study index.',
  },
  {
    id: 'intro-notebook',
    label: 'Open Notebook',
    position: [0.45, 1.32, 0.08],
    lookAt: [0.45, 0.88, -0.78],
    fov: 46,
    hint: 'Select entries 01–04 directly on the right-hand page.',
  },
  {
    id: 'intro-window',
    label: 'Window & Clock',
    position: [0.25, 1.54, 1.25],
    lookAt: [2.85, 1.88, -0.82],
    fov: 52,
  },
  {
    id: 'intro-chalkboard',
    label: 'Chalkboard',
    position: [-0.08, 1.54, 0.92],
    lookAt: [0.22, 1.98, -2.85],
    fov: 48,
  },
];

const START_CAM_POS = new THREE.Vector3(-0.78, 1.68, 2.52);
const START_CAM_LOOK = new THREE.Vector3(0.66, 1.26, -0.88);
const REST_CAM_POS = new THREE.Vector3(-0.42, 1.54, 2.34);
const REST_CAM_LOOK = new THREE.Vector3(0.68, 1.24, -0.96);

export function createIntroHubChapter(): ChapterModule {
  let ctx: ChapterContext | null = null;
  let root: THREE.Group | null = null;
  let roomHandle: StudyRoomHandle | null = null;
  let lampHandle: BankersLampHandle | null = null;
  let clockHandle: PendulumClockHandle | null = null;
  let dustHandle: DustMotesHandle | null = null;
  let galvNeedle: ((norm: number) => void) | null = null;
  let fillLight: THREE.PointLight | null = null;
  let moonLight: THREE.DirectionalLight | null = null;
  let hemiLight: THREE.HemisphereLight | null = null;
  let entryHitboxMats: Array<{ objId: string; mat: THREE.MeshStandardMaterial }> = [];
  let textureSets: PbrTextureSet[] = [];
  let standaloneTextures: THREE.Texture[] = [];
  let interactables: Interactable[] = [];
  let cleanupDomListeners: Array<() => void> = [];

  let cinematicActive = true;
  let cinematicElapsed = 0;
  let lampOn = true;
  let lampFlickerTriggered = false;
  let arrivalTriggered = false;
  let overlayShown = false;

  const setIntroOverlayVisible = (visible: boolean): void => {
    overlayShown = visible;
    const overlay = document.getElementById('intro-overlay');
    if (overlay) {
      overlay.classList.toggle('is-visible', visible);
    }
    const skipBtn = document.getElementById('intro-skip-cinematic');
    if (skipBtn) {
      skipBtn.hidden = !cinematicActive;
    }
  };

  const syncIntroBadges = (): void => {
    if (!ctx) return;
    const summary = ctx.resultsDb.getSummary();
    const map: Array<{ id: ChapterId; elId: string }> = [
      { id: 'ch1', elId: 'intro-badge-ch1' },
      { id: 'ch2', elId: 'intro-badge-ch2' },
      { id: 'ch3', elId: 'intro-badge-ch3' },
      { id: 'ch4', elId: 'intro-badge-ch4' },
    ];
    for (const item of map) {
      const badge = document.getElementById(item.elId);
      if (!badge) continue;
      if (item.id === 'ch1' && summary.ch1Outcome) {
        badge.hidden = false;
        badge.dataset.tone = summary.ch1Outcome;
        badge.textContent = summary.ch1Outcome;
      } else if (summary.completedChapters.includes(item.id)) {
        badge.hidden = false;
        badge.dataset.tone = 'done';
        badge.textContent = 'Logged';
      } else if (item.id === 'ch4' && summary.ch4CompletedScenarios.length > 0) {
        badge.hidden = false;
        badge.dataset.tone = 'done';
        badge.textContent = `${summary.ch4CompletedScenarios.length}/6`;
      } else {
        badge.hidden = true;
      }
    }
  };

  const pushNotebookState = (): void => {
    if (!ctx) return;
    const summary = ctx.resultsDb.getSummary();
    const state: NotebookState = {
      chapterId: 'intro',
      chapterNumber: '00',
      title: 'The Other Outcome',
      era: '1935 — Present',
      badge: getEpistemicBadge('open-question'),
      objective: 'Choose one of the four quantum laboratories from the study desk or index.',
      explanation:
        'Each experience places you in a first-person laboratory to run real calculations, manipulate instruments, and compare what physics proves against what remains open to interpretation.',
      diagram: {
        kind: 'intro-map',
        completed: summary.completedChapters,
        ch1Outcome: summary.ch1Outcome,
        registered: ctx.getRegisteredChapters(),
      },
      readings: [
        {
          id: 'intro-completed',
          label: 'Experiences Logged',
          value: `${summary.completedChapters.length} / 4`,
          mono: true,
        },
        {
          id: 'intro-cat',
          label: 'Ch 01 Sealed Box',
          value: summary.ch1Outcome ? summary.ch1Outcome.toUpperCase() : 'Unopened',
          tone: summary.ch1Outcome === 'alive' ? 'alive' : summary.ch1Outcome === 'dead' ? 'dead' : 'neutral',
        },
        {
          id: 'intro-cph-trials',
          label: 'Ch 03 Measurements',
          value: String(summary.ch3TrialsCount),
          mono: true,
        },
        {
          id: 'intro-slit-hits',
          label: 'Ch 04 Electrons Sampled',
          value: String(summary.ch4TotalElectrons),
          mono: true,
        },
      ],
      discoveries: [
        {
          id: 'disc-ch1',
          label: '01 — Schrödinger’s Cat (1935 thought experiment)',
          unlocked: summary.ch1TrialsCount > 0,
        },
        {
          id: 'disc-ch2',
          label: '02 — Many-Worlds relative-state framing',
          unlocked: summary.ch2BranchesViewed.length >= 2,
        },
        {
          id: 'disc-ch3',
          label: '03 — Copenhagen Born-rule measurements',
          unlocked: summary.ch3TrialsCount > 0,
        },
        {
          id: 'disc-ch4',
          label: '04 — Single-electron double-slit scenarios',
          unlocked: summary.ch4CompletedScenarios.length > 0,
        },
      ],
      equations: [],
      reflectionQuestion: 'What is reality when nobody is watching?',
      goDeeper: [
        {
          id: 'intro-epistemology',
          heading: 'Six Epistemic Categories',
          body: 'Throughout all four laboratories, badges distinguish experimentally established phenomena, mathematical predictions, thought experiments, interpretations, educational visualizations, and unresolved scientific questions.',
          badge: 'established-phenomenon',
        },
      ],
      references: [],
      actions: [
        {
          id: 'intro-open-comparison-btn',
          label: 'Compare Copenhagen & Many-Worlds',
          variant: 'secondary',
          onClick: () => ctx?.openComparisonModal('matrix'),
        },
      ],
    };
    ctx.updateNotebook(state);
  };

  const skipCinematic = (): void => {
    if (!ctx) return;
    cinematicActive = false;
    cinematicElapsed = 10;
    const vol = ctx.getEffectiveQuality() === 'high';
    lampHandle?.setBrightness(lampOn ? 1.0 : 0.14, vol);
    if (hemiLight) hemiLight.intensity = 0.86;
    if (moonLight) moonLight.intensity = 1.2;
    if (fillLight) fillLight.intensity = 2.55;
    ctx.controller.setCameraPose(
      [REST_CAM_POS.x, REST_CAM_POS.y, REST_CAM_POS.z],
      { lookAt: [REST_CAM_LOOK.x, REST_CAM_LOOK.y, REST_CAM_LOOK.z] },
      true,
    );
    setIntroOverlayVisible(true);
    if (!arrivalTriggered) {
      arrivalTriggered = true;
      // Trigger opening with delayMs: 0 so critical opening always speaks before notebook_arrive.
      ctx.narration.trigger('intro.opening', { delayMs: 0 });
      ctx.narration.trigger('intro.notebook_arrive');
    }
  };

  return {
    id: 'intro',

    mount(context: ChapterContext): void {
      ctx = context;
      root = new THREE.Group();
      root.name = 'intro-hub-root';
      cinematicElapsed = 0;
      lampFlickerTriggered = false;
      arrivalTriggered = false;
      overlayShown = false;
      lampOn = true;
      entryHitboxMats = [];
      textureSets = [];
      standaloneTextures = [];
      interactables = [];
      cleanupDomListeners = [];

      const q = ctx.getEffectiveQuality();
      const summary = ctx.resultsDb.getSummary();

      // Atmospheric warm-slate background & light distance fog preserving wood/book legibility.
      ctx.scene.background = new THREE.Color('#1b1713');
      ctx.scene.fog = new THREE.FogExp2('#1f1a15', 0.042);

      // Build procedural PBR texture sets.
      const parquet = createParquetTextureSet([4, 4]);
      const walnut = createWalnutTextureSet(512, 512, [2, 2], 1935);
      const plaster = createPlasterWallTextureSet('#685949', [2, 1]);
      const brass = createBrushedBrassTextureSet();
      textureSets.push(parquet, walnut, plaster, brass);

      const rainGlass = createRainGlassTexture();
      const chalkTex = createChalkboardTexture('intro');
      const clockDialTex = createClockDialTexture();
      const galvDialTex = createGalvanometerDialTexture();
      const paperTex = createParchmentTexture(256);
      const notebookTex = createIntroNotebookSpreadTexture(summary.completedChapters, summary.ch1Outcome);
      const shadowTex = createContactShadowTexture();
      const dustTex = createDustMoteTexture();
      standaloneTextures.push(
        rainGlass,
        chalkTex,
        clockDialTex,
        galvDialTex,
        paperTex,
        notebookTex,
        shadowTex,
        dustTex,
      );

      // Architectural study room.
      roomHandle = buildStudyRoom({
        width: 7.4,
        depth: 5.9,
        height: 3.45,
        parquet,
        walnut,
        plaster,
        rainGlass,
        windowZ: -0.92,
        rainDropsEnabled: q !== 'low',
      });
      root.add(roomHandle.group);

      // Lighting rig (rich chiaroscuro: readable walnut/books/wainscoting with dramatic banker's lamp pool).
      hemiLight = new THREE.HemisphereLight('#b2cee5', '#73563f', 0.56);
      root.add(hemiLight);

      moonLight = new THREE.DirectionalLight('#aecfe8', 0.96);
      moonLight.position.set(4.1, 2.75, -0.75);
      moonLight.target.position.set(0.2, 0.9, -1.0);
      root.add(moonLight, moonLight.target);

      fillLight = new THREE.PointLight('#ffe2b8', 2.0, 14.0, 1.2);
      fillLight.position.set(0.35, 2.86, 0.78);
      root.add(fillLight);

      // Bookshelves framing back-left and far-right back corners.
      const shelfLeft = buildBookshelf(1.56, 2.42, 0.36, walnut, 1924);
      shelfLeft.position.set(-2.55, 0, -2.74);
      root.add(shelfLeft);

      const shelfRight = buildBookshelf(1.04, 2.38, 0.36, walnut, 1933);
      shelfRight.position.set(2.96, 0, -2.74);
      root.add(shelfRight);

      // Slate-green chalkboard centered cleanly behind desk.
      const boardFrameMat = new THREE.MeshStandardMaterial({
        map: walnut.map,
        roughness: 0.55,
      });
      const boardGroup = new THREE.Group();
      boardGroup.position.set(0.08, 2.02, -2.86);
      const boardBacking = new THREE.Mesh(new THREE.BoxGeometry(2.18, 1.20, 0.05), boardFrameMat);
      boardGroup.add(boardBacking);
      const boardFace = new THREE.Mesh(
        new THREE.PlaneGeometry(2.04, 1.04),
        new THREE.MeshStandardMaterial({ map: chalkTex, roughness: 0.88, metalness: 0.02 }),
      );
      boardFace.position.z = 0.028;
      boardGroup.add(boardFace);
      const chalkRail = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.04, 0.11), boardFrameMat);
      chalkRail.position.set(0, -0.60, 0.055);
      boardGroup.add(chalkRail);
      root.add(boardGroup);

      // Wall-mounted Vienna regulator pendulum clock on back wall right of chalkboard (fully visible!).
      clockHandle = buildPendulumClock(walnut, brass, clockDialTex);
      clockHandle.group.position.set(1.76, 2.00, -2.81);
      root.add(clockHandle.group);

      // Oiled walnut study desk (shifted right of center so left overlay never obscures it).
      const desk = buildWalnutDesk(1.98, 0.94, 0.78, walnut, brass, shadowTex);
      desk.position.set(0.45, 0, -0.82);
      root.add(desk);

      // Leather chair angled naturally behind the desk.
      const chair = buildLeatherChair(walnut);
      chair.position.set(0.32, 0, -1.62);
      chair.rotation.y = 0.24;
      root.add(chair);

      // Hero Banker's Lamp on right rear of desk.
      lampHandle = buildBankersLamp(brass);
      lampHandle.group.position.set(1.12, 0.78, -1.04);
      lampHandle.group.rotation.y = -0.45;
      root.add(lampHandle.group);

      // Vintage brass galvanometer left of notebook.
      const galv = buildBrassGalvanometer(walnut, brass, galvDialTex);
      galv.group.position.set(-0.18, 0.78, -1.00);
      galv.group.rotation.y = 0.36;
      galvNeedle = galv.setNeedle;
      root.add(galv.group);

      // Sealed walnut study box foreshadowing Ch 01 on far-left corner.
      const protoBox = new THREE.Group();
      const pbWood = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.18, 0.22),
        new THREE.MeshStandardMaterial({ map: walnut.map, roughness: 0.48 }),
      );
      pbWood.position.y = 0.09;
      pbWood.castShadow = true;
      pbWood.receiveShadow = true;
      protoBox.add(pbWood);
      const pbBand = new THREE.Mesh(
        new THREE.BoxGeometry(0.288, 0.016, 0.228),
        new THREE.MeshStandardMaterial({ map: brass.map, metalness: 0.86, roughness: 0.32 }),
      );
      pbBand.position.y = 0.135;
      protoBox.add(pbBand);
      protoBox.position.set(-0.36, 0.78, -0.66);
      protoBox.rotation.y = 0.22;
      protoBox.add(createSoftContactShadow(0.36, 0.30, 0.42, shadowTex));
      root.add(protoBox);

      // Paper stack + inkwell & quill for lived-in scholar storytelling.
      const papers = buildPaperStack(paperTex, 7, 1935);
      papers.position.set(1.06, 0.78, -0.58);
      papers.rotation.y = -0.25;
      root.add(papers);

      const inkwell = buildInkwellAndQuill(brass);
      inkwell.position.set(0.88, 0.78, -0.66);
      root.add(inkwell);

      // Open two-page linen rag notebook resting on an angled walnut lectern.
      const lectern = new THREE.Group();
      lectern.position.set(0.45, 0.785, -0.76);

      const standBase = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.03, 0.38),
        new THREE.MeshStandardMaterial({ map: walnut.map, roughness: 0.52 }),
      );
      standBase.position.y = 0.015;
      standBase.castShadow = true;
      lectern.add(standBase);

      const bookPivot = new THREE.Group();
      bookPivot.position.set(0, 0.13, -0.02);
      bookPivot.rotation.x = -0.56;

      // Dark oxblood leather cover backing.
      const cover = new THREE.Mesh(
        new THREE.BoxGeometry(0.70, 0.39, 0.026),
        new THREE.MeshStandardMaterial({ color: '#472522', roughness: 0.72 }),
      );
      cover.castShadow = true;
      cover.receiveShadow = true;
      bookPivot.add(cover);

      // Crisp open pages plane with 2048×1024 procedural spread.
      const pageMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.66, 0.35),
        new THREE.MeshStandardMaterial({
          map: notebookTex,
          roughness: 0.84,
          metalness: 0.0,
        }),
      );
      pageMesh.position.z = 0.016;
      pageMesh.receiveShadow = true;
      bookPivot.add(pageMesh);

      // Four interactive hitboxes covering right-page ink entries 01–04 (zero leaked template mat).
      const entryDefs: Array<{ id: ChapterId; objId: string; label: string; yOff: number }> = [
        { id: 'ch1', objId: 'obj-intro-entry-ch1', label: '01 — The Unopened Box', yOff: 0.088 },
        { id: 'ch2', objId: 'obj-intro-entry-ch2', label: '02 — The Other Outcome', yOff: 0.030 },
        { id: 'ch3', objId: 'obj-intro-entry-ch3', label: '03 — The Moment of Measurement', yOff: -0.028 },
        { id: 'ch4', objId: 'obj-intro-entry-ch4', label: '04 — The Disappearing Pattern', yOff: -0.086 },
      ];

      const entryHitboxes: Array<{ def: (typeof entryDefs)[number]; mesh: THREE.Mesh }> = [];
      for (const def of entryDefs) {
        const mat = new THREE.MeshStandardMaterial({
          color: '#b08a47',
          emissive: '#c89c52',
          emissiveIntensity: 0.18,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
        });
        const hitMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.295, 0.052), mat);
        hitMesh.position.set(0.165, def.yOff, 0.019);
        bookPivot.add(hitMesh);
        entryHitboxes.push({ def, mesh: hitMesh });
        entryHitboxMats.push({ objId: def.objId, mat });
      }

      lectern.add(bookPivot);
      root.add(lectern);

      // Subtle atmospheric dust motes drifting across the warm study volume.
      dustHandle = createDustMotes(
        190,
        {
          min: new THREE.Vector3(-1.2, 0.88, -1.8),
          max: new THREE.Vector3(2.8, 2.68, 0.9),
        },
        dustTex,
      );
      root.add(dustHandle.points);

      ctx.scene.add(root);

      // Build disjoint obj-* interactable registry.
      interactables = [
        ...entryHitboxes.map(({ def, mesh }) => ({
          id: def.objId,
          mesh,
          label: def.label,
          actionHint: `Enter ${def.label}`,
          enabled: true,
          highlightTarget: mesh,
          stationId: 'intro-notebook',
          onInteract: () => {
            ctx?.audio.playPageTurn();
            void ctx?.navigateToChapter(def.id);
          },
        })),
        {
          id: 'obj-intro-notebook',
          mesh: cover,
          label: 'Open Field Notebook',
          actionHint: 'Inspect notebook entries',
          enabled: true,
          highlightTarget: cover,
          stationId: 'intro-notebook',
          onInteract: () => {
            ctx?.audio.playPageTurn();
            ctx?.controller.goToStation('intro-notebook', false);
          },
        },
        {
          id: 'obj-intro-lamp',
          mesh: lampHandle.group,
          label: "Banker's Lamp",
          actionHint: 'Toggle desk lamp',
          enabled: true,
          highlightTarget: lampHandle.group,
          onInteract: () => {
            lampOn = !lampOn;
            ctx?.audio.playSwitchClack(false);
            lampHandle?.setBrightness(
              lampOn ? 1.0 : 0.14,
              ctx?.getEffectiveQuality() === 'high',
            );
          },
        },
        {
          id: 'obj-intro-clock',
          mesh: clockHandle.group,
          label: 'Vienna Regulator Clock',
          actionHint: 'Listen to clock escapement',
          enabled: true,
          highlightTarget: clockHandle.group,
          onInteract: () => {
            ctx?.audio.playClockTick(0.35);
            ctx?.showToast('Time flows continuously — until a measurement asks when it happened.', 'warm');
          },
        },
      ];

      // Wire DOM intro overlay chapter buttons & hover narration cues.
      const btnEntries: Array<{ btnId: string; target: ChapterId; hoverDialogue: string }> = [
        { btnId: 'intro-enter-ch1', target: 'ch1', hoverDialogue: 'intro.hover_ch1' },
        { btnId: 'intro-enter-ch2', target: 'ch2', hoverDialogue: 'intro.hover_ch2' },
        { btnId: 'intro-enter-ch3', target: 'ch3', hoverDialogue: 'intro.hover_ch3' },
        { btnId: 'intro-enter-ch4', target: 'ch4', hoverDialogue: 'intro.hover_ch4' },
      ];
      for (const b of btnEntries) {
        const node = document.getElementById(b.btnId);
        if (!node) continue;
        const onClick = () => {
          ctx?.audio.playPageTurn();
          void ctx?.navigateToChapter(b.target);
        };
        const onEnter = () => {
          if (overlayShown) {
            ctx?.narration.trigger(b.hoverDialogue);
          }
        };
        node.addEventListener('click', onClick);
        node.addEventListener('mouseenter', onEnter);
        cleanupDomListeners.push(() => {
          node.removeEventListener('click', onClick);
          node.removeEventListener('mouseenter', onEnter);
        });
      }

      const skipBtn = document.getElementById('intro-skip-cinematic');
      if (skipBtn) {
        const onSkip = () => skipCinematic();
        skipBtn.addEventListener('click', onSkip);
        cleanupDomListeners.push(() => skipBtn.removeEventListener('click', onSkip));
      }

      // Ambience & initial camera setup.
      ctx.audio.setAmbience('study-rain');
      ctx.audio.setClockRate(1.0);
      syncIntroBadges();
      pushNotebookState();

      if (ctx.getSettings().reducedMotion) {
        skipCinematic();
      } else {
        cinematicActive = true;
        setIntroOverlayVisible(false);
        lampHandle.setBrightness(0.08, false);
        ctx.controller.setCameraPose(
          [START_CAM_POS.x, START_CAM_POS.y, START_CAM_POS.z],
          { lookAt: [START_CAM_LOOK.x, START_CAM_LOOK.y, START_CAM_LOOK.z] },
          true,
        );
      }
    },

    update(dt: number, elapsed: number): void {
      if (!ctx) return;
      const q = ctx.getEffectiveQuality();
      const volEnabled = q === 'high';

      roomHandle?.updateRain(dt, elapsed, q !== 'low');
      clockHandle?.update(elapsed, 1.0);
      dustHandle?.update(elapsed, ctx.graphics.getDustParticleScale());
      galvNeedle?.(Math.sin(elapsed * 0.7) * 0.14 + Math.sin(elapsed * 2.1) * 0.04);

      // Subtle warm highlight feedback when hovering 3D notebook entry rows (0 when unhovered).
      const hoveredId = ctx.interaction.getHovered()?.id ?? null;
      const hoverLerp = Math.min(1, dt * 12);
      for (const entry of entryHitboxMats) {
        const targetOp = hoveredId === entry.objId ? 0.22 : 0.0;
        if (Math.abs(entry.mat.opacity - targetOp) > 0.002) {
          entry.mat.opacity = THREE.MathUtils.lerp(entry.mat.opacity, targetOp, hoverLerp);
        } else if (entry.mat.opacity !== targetOp) {
          entry.mat.opacity = targetOp;
        }
      }

      if (cinematicActive) {
        cinematicElapsed += dt;

        // Authentic tungsten lamp flicker from 0.45s to 1.65s.
        if (cinematicElapsed < 0.45) {
          lampHandle?.setBrightness(0.08, false);
          if (hemiLight) hemiLight.intensity = 0.42;
          if (fillLight) fillLight.intensity = 0.72;
          if (moonLight) moonLight.intensity = 0.65;
        } else if (cinematicElapsed < 1.65) {
          if (!lampFlickerTriggered) {
            lampFlickerTriggered = true;
            ctx.audio.playLampFlicker();
            ctx.narration.trigger('intro.opening');
          }
          const t = (cinematicElapsed - 0.45) / 1.2;
          const flicker =
            t < 0.22
              ? 0.55
              : t < 0.34
                ? 0.18
                : t < 0.58
                  ? 0.85
                  : t < 0.68
                    ? 0.45
                    : Math.min(1, 0.72 + t * 0.32);
          lampHandle?.setBrightness(flicker, volEnabled);
          if (hemiLight) hemiLight.intensity = THREE.MathUtils.lerp(0.42, 0.86, t);
          if (fillLight) fillLight.intensity = THREE.MathUtils.lerp(0.72, 2.55, t);
          if (moonLight) moonLight.intensity = THREE.MathUtils.lerp(0.65, 1.2, t);
        } else {
          lampHandle?.setBrightness(lampOn ? 1.0 : 0.14, volEnabled);
          if (hemiLight) hemiLight.intensity = 0.86;
          if (fillLight) fillLight.intensity = 2.55;
          if (moonLight) moonLight.intensity = 1.2;
        }

        // Smooth camera glide toward the desk & open notebook.
        if (cinematicElapsed >= 1.2 && cinematicElapsed <= 4.3) {
          const raw = Math.min(1, (cinematicElapsed - 1.2) / 3.1);
          const eased = 1 - Math.pow(1 - raw, 3);
          const px = THREE.MathUtils.lerp(START_CAM_POS.x, REST_CAM_POS.x, eased);
          const py = THREE.MathUtils.lerp(START_CAM_POS.y, REST_CAM_POS.y, eased);
          const pz = THREE.MathUtils.lerp(START_CAM_POS.z, REST_CAM_POS.z, eased);
          const lx = THREE.MathUtils.lerp(START_CAM_LOOK.x, REST_CAM_LOOK.x, eased);
          const ly = THREE.MathUtils.lerp(START_CAM_LOOK.y, REST_CAM_LOOK.y, eased);
          const lz = THREE.MathUtils.lerp(START_CAM_LOOK.z, REST_CAM_LOOK.z, eased);
          ctx.controller.setCameraPose([px, py, pz], { lookAt: [lx, ly, lz] }, true);
        }

        if (cinematicElapsed >= 2.6 && !overlayShown) {
          setIntroOverlayVisible(true);
        }

        if (cinematicElapsed >= 4.35) {
          cinematicActive = false;
          if (!arrivalTriggered) {
            arrivalTriggered = true;
            ctx.narration.trigger('intro.notebook_arrive');
          }
          const skipBtn = document.getElementById('intro-skip-cinematic');
          if (skipBtn) skipBtn.hidden = true;
        }
      } else {
        // Gentle living tungsten warmth pulse when settled.
        if (lampOn) {
          const pulse = 0.97 + Math.sin(elapsed * 2.4) * 0.025 + Math.sin(elapsed * 6.3) * 0.008;
          lampHandle?.setBrightness(pulse, volEnabled);
        }
      }
    },

    getStations(): StationDefinition[] {
      return STATIONS;
    },

    getInteractiveObjects(): Interactable[] {
      return interactables;
    },

    getRoomBounds(): RoomBounds {
      const deskBox = new THREE.Box3(
        new THREE.Vector3(-0.62, 0, -1.35),
        new THREE.Vector3(1.52, 1.0, -0.28),
      );
      return {
        minX: -3.2,
        maxX: 3.1,
        minZ: -2.2,
        maxZ: 2.55,
        floorY: 0,
        eyeHeight: 1.54,
        obstacles: [deskBox],
      };
    },

    getPhysicsSnapshot(): Record<string, unknown> {
      return {
        cinematicActive,
        lampOn,
        overlayShown,
      };
    },

    setDebugState(patch: Record<string, unknown>): void {
      if (patch.skipCinematic === true) {
        skipCinematic();
      }
      if (typeof patch.lampOn === 'boolean' && ctx) {
        lampOn = patch.lampOn;
        lampHandle?.setBrightness(lampOn ? 1.0 : 0.14, ctx.getEffectiveQuality() === 'high');
      }
    },

    dispose(): void {
      for (const off of cleanupDomListeners) off();
      cleanupDomListeners = [];

      if (root) {
        ctx?.scene.remove(root);
        disposeObjectTree(root);
        root = null;
      }
      for (const set of textureSets) set.dispose();
      textureSets = [];
      for (const tex of standaloneTextures) tex.dispose();
      standaloneTextures = [];

      entryHitboxMats = [];
      roomHandle = null;
      lampHandle = null;
      clockHandle = null;
      dustHandle = null;
      galvNeedle = null;
      fillLight = null;
      moonLight = null;
      hemiLight = null;
      interactables = [];
      ctx = null;
    },
  };
}
