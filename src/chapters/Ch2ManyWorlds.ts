// Phase 3: Experience 02 — Many-Worlds Interpretation ("The Other Outcome", Everett 1957)
// Returns to the exact recorded room/clock/box/moment from Ch 01, parts into an architecturally
// consistent dual-branch comparison (Branch A warm morning amber ALIVE vs Branch B cool overcast
// slate dusk DECAYED), features an interactive 6-stage sculptural branching visualization and
// isolated first-person Branch A / Branch B educational replays, and ends with the exact verbatim
// reflection question from ORIGINAL_REQUEST.md §7.

import * as THREE from 'three';
import {
  T_HALF_DEFAULT,
  commitSealedBox,
} from '../physics/decay';
import {
  CH2_ENDING_QUESTION,
  CH2_MANDATORY_DISCLAIMERS,
  buildManyWorldsPresentation,
  getEpistemicBadge,
  type ManyWorldsPresentation,
} from '../physics/interpretations';
import { getReferencesForChapter } from '../physics/references';
import {
  FALLBACK_CH1_BOX_ID,
  FALLBACK_CH1_SEED,
  type Ch2BranchId,
  type Ch2Perspective,
  type SealedBoxRecord,
} from '../physics/resultsDb';
import type {
  ChapterContext,
  ChapterModule,
  Interactable,
  NotebookState,
  RoomBounds,
  StationDefinition,
} from '../core/types';
import {
  buildBookshelf,
  buildInkwellAndQuill,
  buildLeatherChair,
  buildPaperStack,
  buildPendulumClock,
  buildWalnutDesk,
  createDustMotes,
  createSoftContactShadow,
  disposeObjectTree,
  type DustMotesHandle,
  type PendulumClockHandle,
} from '../core/roomHelpers';
import {
  createBrassPlaqueTexture,
  createBrushedBrassTextureSet,
  createCh2BranchLedgerTexture,
  createCh2ChalkboardTexture,
  createCh2FolioTexture,
  createCh2MorningGlassTexture,
  createCh2SlateDuskGlassTexture,
  createCh2ThresholdSignTexture,
  createClockDialTexture,
  createContactShadowTexture,
  createDustMoteTexture,
  createGeigerScaleTexture,
  createParchmentTexture,
  createParquetTextureSet,
  createPlasterWallTextureSet,
  createStopwatchDialTexture,
  createWalnutTextureSet,
  createWoodcutCatPlateTexture,
  createCh1DurationDialTexture,
  type PbrTextureSet,
} from '../core/textures';

const ROOM_W = 4.64;
const ROOM_D = 5.4;
const ROOM_H = 3.42;
const SPLIT_OFFSET_X = 2.46; // Room A at -2.46, Room B at +2.46 (0.28m etched glass threshold corridor)

const DESK_LOCAL_Z = -0.78;
const BOX_LOCAL_POS = new THREE.Vector3(0.40, 0.78, -0.84);
const CAT_BOX_LOCAL = new THREE.Vector3(0.40, 0.812, -0.84);

const STUDY_SPAWN_POS: [number, number, number] = [-0.22, 1.54, 2.18];
const STUDY_SPAWN_LOOK: [number, number, number] = [0.08, 1.04, -0.78];

// Split overview biases lookAt X slightly right so both full outer windows sit balanced left of the 282px desktop notebook.
const SPLIT_CAM_POS: [number, number, number] = [1.35, 1.98, 8.15];
const SPLIT_CAM_LOOK: [number, number, number] = [1.35, 1.44, -0.80];

const TREE_CAM_POS: [number, number, number] = [0.42, 1.98, 3.35];
const TREE_CAM_LOOK: [number, number, number] = [0.16, 1.88, -0.15];

interface VizStageInfo {
  index: number;
  shortLabel: string;
  title: string;
  description: string;
  badgeKind: 'interpretation' | 'mathematical-prediction' | 'educational-visualization' | 'open-question';
  dialogueId: string;
}

const VIZ_STAGES: ReadonlyArray<VizStageInfo> = Object.freeze([
  {
    index: 0,
    shortLabel: '1. Branching',
    title: 'Quantum Branching (Unitary Evolution)',
    description:
      'In Everett’s 1957 relative-state formulation, the universal state |Ψ⟩ obeys the Schrödinger equation continuously with no collapse postulate. Both decay pathways remain in the mathematical evolution.',
    badgeKind: 'interpretation',
    dialogueId: 'ch2.viz_branching',
  },
  {
    index: 1,
    shortLabel: '2. Entanglement',
    title: 'Entanglement Chain',
    description:
      'Interaction couples atom → detector → symbolic indicator into a single inseparable state: α|undecayed, quiet, alive⟩ + β|decayed, triggered, dead⟩. Neither subsystem carries independent definite properties alone.',
    badgeKind: 'mathematical-prediction',
    dialogueId: 'ch2.viz_entanglement',
  },
  {
    index: 2,
    shortLabel: '3. Decoherence',
    title: 'Environmental Decoherence',
    description:
      'Air molecules, room surfaces, and lamp photons rapidly correlate with each macrostate (⟨E_A|E_B⟩ ≈ 0). This extinguishes off-diagonal interference terms so branches behave independently—decoherence separates structures without human choices creating worlds.',
    badgeKind: 'mathematical-prediction',
    dialogueId: 'ch2.decoherence_note',
  },
  {
    index: 3,
    shortLabel: '4. Correlations',
    title: 'Observer Correlations (Relative States)',
    description:
      'Because the observer is also modeled as a physical quantum system, obs_A becomes correlated solely with ALIVE records and obs_B solely with DECAYED records. Neither version can feel a split or detect the other.',
    badgeKind: 'interpretation',
    dialogueId: 'ch2.viz_correlations',
  },
  {
    index: 4,
    shortLabel: '5. Outcomes',
    title: 'Alternative Outcomes',
    description:
      'Both macroscopically consistent laboratories exist as terms in the same universal state vector. Comparing them across this glass plane is strictly an educational gameplay visualization—never a real physical doorway.',
    badgeKind: 'educational-visualization',
    dialogueId: 'ch2.viz_alternatives',
  },
  {
    index: 5,
    shortLabel: '6. Weights',
    title: 'Branch Probability Weights (Born Rule)',
    description:
      'The branch thicknesses and glass nodes scale dynamically with your Ch 01 box’s exact Born weights |α|² = 2^(−t/T½) and |β|² = 1 − 2^(−t/T½). Why rational observers in a deterministic multiverse should expect Born frequencies remains actively debated.',
    badgeKind: 'open-question',
    dialogueId: 'ch2.viz_weights',
  },
]);

interface BranchRoomHandle {
  branchId: Ch2BranchId;
  outcome: 'alive' | 'dead';
  group: THREE.Group;
  innerWall: THREE.Mesh;
  clock: PendulumClockHandle;
  lidPivot: THREE.Group;
  latchPivot: THREE.Group;
  catTokenGroup: THREE.Group;
  catRiserStem: THREE.Mesh;
  catPlateMat: THREE.MeshStandardMaterial;
  atomCoreMat: THREE.MeshStandardMaterial;
  atomShells: THREE.Mesh[];
  outcomeLampMat: THREE.MeshStandardMaterial;
  outcomeFlagPivot: THREE.Group;
  detectorNeedlePivot: THREE.Group;
  boxInnerLight: THREE.PointLight;
  lampLight: THREE.PointLight;
  windowFill: THREE.PointLight;
  portalMesh: THREE.Group;
  ledgerMesh: THREE.Group;
  chalkboardMesh: THREE.Group;
  chalkFaceMat: THREE.MeshStandardMaterial;
  boxMesh: THREE.Group;
  rainLines: THREE.LineSegments | null;
  rainSpeeds: number[];
  lidAngle: number;
  lidTarget: number;
  latchAngle: number;
  latchTarget: number;
  catRevealRise: number;
}

function fmtPct(p: number): string {
  return `${(Math.max(0, Math.min(1, p)) * 100).toFixed(1)}%`;
}

export function createCh2ManyWorlds(): ChapterModule {
  let ctx: ChapterContext | null = null;
  let root: THREE.Group | null = null;
  let roomA: BranchRoomHandle | null = null;
  let roomB: BranchRoomHandle | null = null;
  let dividerGroup: THREE.Group | null = null;
  let branchTreeGroup: THREE.Group | null = null;
  let treeEntangleRings: THREE.Mesh[] = [];
  let treeInterferenceArcs: THREE.Mesh[] = [];
  let treeObserverNodeA: THREE.Mesh | null = null;
  let treeObserverNodeB: THREE.Mesh | null = null;
  let treeWeightOrbA: THREE.Mesh | null = null;
  let treeWeightOrbB: THREE.Mesh | null = null;
  let treeBranchMatA: THREE.MeshStandardMaterial | null = null;
  let treeBranchMatB: THREE.MeshStandardMaterial | null = null;
  let treeStemMat: THREE.MeshStandardMaterial | null = null;
  let treeDecoherePoints: THREE.Points | null = null;
  let treeDecohereBase: Float32Array | null = null;
  let treeWeightRingA: THREE.Mesh | null = null;
  let treeWeightRingB: THREE.Mesh | null = null;
  let folioInteractGroup: THREE.Group | null = null;
  let dustHandle: DustMotesHandle | null = null;
  let hemiLight: THREE.HemisphereLight | null = null;
  let overheadShadowLight: THREE.DirectionalLight | null = null;

  let textureSets: PbrTextureSet[] = [];
  let standaloneTextures: THREE.Texture[] = [];
  let sharedGeometries: THREE.BufferGeometry[] = [];
  let sharedMaterials: THREE.Material[] = [];

  let catTexSealed: THREE.CanvasTexture | null = null;
  let catTexAlive: THREE.CanvasTexture | null = null;
  let catTexDead: THREE.CanvasTexture | null = null;
  let chalkTexHub: THREE.CanvasTexture | null = null;
  let chalkTexA: THREE.CanvasTexture | null = null;
  let chalkTexB: THREE.CanvasTexture | null = null;

  let interactables: Interactable[] = [];
  let controlsRoot: HTMLDivElement | null = null;

  // Chapter state
  let sourceBox: SealedBoxRecord | null = null;
  let presentation: ManyWorldsPresentation | null = null;
  let initializedDirectly = false;
  let boxOpened = false;
  let branchRevealed = false;
  let revealProgress = 0; // 0 = unified single study, 1 = parted dual-branch visualization
  let revealTarget = 0;
  let activePerspective: Ch2Perspective = 'hub';
  let viewedBranches: Ch2BranchId[] = [];
  let vizStage = 0; // 0..5
  let completedReflection = false;
  let lastStationSynced: string | null = null;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    sharedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    sharedMaterials.push(m);
    return m;
  };

  const getPlayerBranch = (): Ch2BranchId => (sourceBox?.outcome === 'dead' ? 'B' : 'A');

  const getStations = (): StationDefinition[] => [
    {
      id: 'ch2-study',
      label: 'The Same Moment',
      position: STUDY_SPAWN_POS,
      lookAt: STUDY_SPAWN_LOOK,
      fov: 52,
      hint: 'Unlatch the sealed box to revisit your exact recorded outcome.',
    },
    {
      id: 'ch2-box',
      label: 'Sealed Box',
      position: [0.54, 1.42, 0.42],
      lookAt: [0.38, 0.98, -0.84],
      fov: 48,
    },
    {
      id: 'ch2-split',
      label: 'Split Comparison',
      position: SPLIT_CAM_POS,
      lookAt: SPLIT_CAM_LOOK,
      fov: 54,
      hint: 'Educational visualization: compare Branch A (Alive) and Branch B (Decayed). Branches cannot communicate.',
    },
    {
      id: 'ch2-tree',
      label: 'Branching Tree',
      position: TREE_CAM_POS,
      lookAt: TREE_CAM_LOOK,
      fov: 50,
      hint: 'Click the brass branching tree or use ◀/▶ Stage controls to step through all 6 concepts.',
    },
    {
      id: 'ch2-branch-a',
      label: 'Branch A (Alive)',
      position: [-SPLIT_OFFSET_X - 0.16, 1.50, 1.24],
      lookAt: [-SPLIT_OFFSET_X + 0.18, 0.96, -0.80],
      fov: 50,
      hint: 'Branch A Educational Replay — this observer remembers only: ALIVE.',
    },
    {
      id: 'ch2-branch-b',
      label: 'Branch B (Dead)',
      position: [SPLIT_OFFSET_X - 0.16, 1.50, 1.24],
      lookAt: [SPLIT_OFFSET_X + 0.18, 0.96, -0.80],
      fov: 50,
      hint: 'Branch B Educational Replay — this observer remembers only: DECAYED.',
    },
  ];

  const getRoomBoundsForPerspective = (): RoomBounds => {
    const deskHalfW = 1.18;
    if (activePerspective === 'A') {
      const cx = -SPLIT_OFFSET_X;
      return {
        minX: cx - ROOM_W / 2 + 0.48,
        maxX: cx + ROOM_W / 2 - 0.48,
        minZ: -2.05,
        maxZ: 2.38,
        floorY: 0,
        eyeHeight: 1.54,
        obstacles: [
          new THREE.Box3(
            new THREE.Vector3(cx - deskHalfW, 0, -1.34),
            new THREE.Vector3(cx + deskHalfW, 1.0, -0.22),
          ),
        ],
      };
    }
    if (activePerspective === 'B') {
      const cx = SPLIT_OFFSET_X;
      return {
        minX: cx - ROOM_W / 2 + 0.48,
        maxX: cx + ROOM_W / 2 - 0.48,
        minZ: -2.05,
        maxZ: 2.38,
        floorY: 0,
        eyeHeight: 1.54,
        obstacles: [
          new THREE.Box3(
            new THREE.Vector3(cx - deskHalfW, 0, -1.34),
            new THREE.Vector3(cx + deskHalfW, 1.0, -0.22),
          ),
        ],
      };
    }
    if (!branchRevealed) {
      return {
        minX: -1.84,
        maxX: 1.84,
        minZ: -2.05,
        maxZ: 2.55,
        floorY: 0,
        eyeHeight: 1.54,
        obstacles: [
          new THREE.Box3(
            new THREE.Vector3(-deskHalfW, 0, -1.34),
            new THREE.Vector3(deskHalfW, 1.0, -0.22),
          ),
        ],
      };
    }
    // Split comparison gallery bounds (cannot walk through central threshold partition).
    return {
      minX: -4.4,
      maxX: 4.8,
      minZ: 1.05,
      maxZ: 10.6,
      floorY: 0,
      eyeHeight: 2.02,
      obstacles: [],
    };
  };

  const applyRoomVisibilityAndLayout = (): void => {
    if (!roomA || !roomB) return;

    const playerBranch = getPlayerBranch();
    const isReplayA = branchRevealed && activePerspective === 'A';
    const isReplayB = branchRevealed && activePerspective === 'B';
    const isSplitHub = branchRevealed && activePerspective === 'hub';

    if (isReplayA) {
      roomA.group.visible = true;
      roomB.group.visible = false;
      roomA.group.position.x = -SPLIT_OFFSET_X;
      roomA.innerWall.visible = true; // Fully enclosed: "to me, there is no other room"
      roomA.portalMesh.visible = false;
      if (chalkTexA) {
        roomA.chalkFaceMat.map = chalkTexA;
        roomA.chalkFaceMat.needsUpdate = true;
      }
      if (dividerGroup) dividerGroup.visible = false;
      if (branchTreeGroup) branchTreeGroup.visible = false;
      if (folioInteractGroup) folioInteractGroup.visible = false;
      ctx?.scene.background && (ctx.scene.background as THREE.Color).set('#262018');
      if (ctx?.scene.fog instanceof THREE.FogExp2) {
        ctx.scene.fog.color.set('#2a2219');
        ctx.scene.fog.density = 0.036;
      }
      if (hemiLight) {
        hemiLight.color.set('#f4d8aa');
        hemiLight.groundColor.set('#6d4d2c');
        hemiLight.intensity = 0.92;
      }
      if (overheadShadowLight) {
        overheadShadowLight.color.set('#ffe2b4');
        overheadShadowLight.intensity = 1.05;
      }
    } else if (isReplayB) {
      roomA.group.visible = false;
      roomB.group.visible = true;
      roomB.group.position.x = SPLIT_OFFSET_X;
      roomB.innerWall.visible = true; // Fully enclosed: "to me, there is no other room"
      roomB.portalMesh.visible = false;
      if (chalkTexB) {
        roomB.chalkFaceMat.map = chalkTexB;
        roomB.chalkFaceMat.needsUpdate = true;
      }
      if (dividerGroup) dividerGroup.visible = false;
      if (branchTreeGroup) branchTreeGroup.visible = false;
      if (folioInteractGroup) folioInteractGroup.visible = false;
      ctx?.scene.background && (ctx.scene.background as THREE.Color).set('#141c24');
      if (ctx?.scene.fog instanceof THREE.FogExp2) {
        ctx.scene.fog.color.set('#18212b');
        ctx.scene.fog.density = 0.044;
      }
      if (hemiLight) {
        hemiLight.color.set('#9ab4cb');
        hemiLight.groundColor.set('#2c3944');
        hemiLight.intensity = 0.78;
      }
      if (overheadShadowLight) {
        overheadShadowLight.color.set('#b8cfe2');
        overheadShadowLight.intensity = 0.88;
      }
    } else if (isSplitHub) {
      roomA.group.visible = true;
      roomB.group.visible = true;
      roomA.group.position.x = -SPLIT_OFFSET_X * revealProgress;
      roomB.group.position.x = SPLIT_OFFSET_X * revealProgress;
      roomA.innerWall.visible = revealProgress < 0.08;
      roomB.innerWall.visible = revealProgress < 0.08;
      roomA.portalMesh.visible = revealProgress > 0.35;
      roomB.portalMesh.visible = revealProgress > 0.35;
      if (chalkTexHub) {
        roomA.chalkFaceMat.map = chalkTexHub;
        roomA.chalkFaceMat.needsUpdate = true;
        roomB.chalkFaceMat.map = chalkTexHub;
        roomB.chalkFaceMat.needsUpdate = true;
      }
      if (dividerGroup) {
        dividerGroup.visible = revealProgress > 0.08;
        dividerGroup.scale.setScalar(0.35 + 0.65 * revealProgress);
      }
      if (branchTreeGroup) {
        branchTreeGroup.visible = revealProgress > 0.25;
        const ts = Math.max(0.01, (revealProgress - 0.25) / 0.75);
        branchTreeGroup.scale.setScalar(ts);
      }
      if (folioInteractGroup) folioInteractGroup.visible = false;
      ctx?.scene.background && (ctx.scene.background as THREE.Color).set('#191715');
      if (ctx?.scene.fog instanceof THREE.FogExp2) {
        ctx.scene.fog.color.set('#1c1917');
        ctx.scene.fog.density = 0.022;
      }
      if (hemiLight) {
        hemiLight.color.set('#d2d6dc');
        hemiLight.groundColor.set('#4c3d30');
        hemiLight.intensity = 0.86;
      }
      if (overheadShadowLight) {
        overheadShadowLight.color.set('#f5e8d4');
        overheadShadowLight.intensity = 0.96;
      }
    } else {
      // Pre-reveal single unified study matching the player's Ch 01 room & outcome.
      const showA = playerBranch === 'A';
      roomA.group.visible = showA;
      roomB.group.visible = !showA;
      roomA.group.position.x = 0;
      roomB.group.position.x = 0;
      roomA.innerWall.visible = true;
      roomB.innerWall.visible = true;
      roomA.portalMesh.visible = false;
      roomB.portalMesh.visible = false;
      if (dividerGroup) dividerGroup.visible = false;
      if (branchTreeGroup) branchTreeGroup.visible = false;
      if (folioInteractGroup) folioInteractGroup.visible = boxOpened;
      if (showA && chalkTexA) {
        roomA.chalkFaceMat.map = chalkTexA;
        roomA.chalkFaceMat.needsUpdate = true;
      } else if (!showA && chalkTexB) {
        roomB.chalkFaceMat.map = chalkTexB;
        roomB.chalkFaceMat.needsUpdate = true;
      }
      ctx?.scene.background && (ctx.scene.background as THREE.Color).set(showA ? '#211c16' : '#181d22');
      if (ctx?.scene.fog instanceof THREE.FogExp2) {
        ctx.scene.fog.color.set(showA ? '#241e17' : '#1a2026');
        ctx.scene.fog.density = 0.038;
      }
      if (hemiLight) {
        hemiLight.color.set(showA ? '#e6d0ae' : '#9fb6cb');
        hemiLight.groundColor.set('#4c3b2c');
        hemiLight.intensity = 0.84;
      }
      if (overheadShadowLight) {
        overheadShadowLight.color.set(showA ? '#ffe4bd' : '#bfd2e4');
        overheadShadowLight.intensity = 0.95;
      }
    }

    // Update box open state across both rooms (Branch A always ALIVE, Branch B always DECAYED).
    const openAngle = boxOpened ? -1.82 : 0;
    const openLatch = boxOpened ? -0.68 : 0.02;
    roomA.lidTarget = openAngle;
    roomA.latchTarget = openLatch;
    roomB.lidTarget = openAngle;
    roomB.latchTarget = openLatch;

    const showPlate = (r: BranchRoomHandle, outcome: 'alive' | 'dead') => {
      if (boxOpened) {
        r.catPlateMat.map = outcome === 'alive' ? catTexAlive : catTexDead;
      } else {
        r.catPlateMat.map = catTexSealed;
      }
      r.catPlateMat.needsUpdate = true;
    };
    showPlate(roomA, 'alive');
    showPlate(roomB, 'dead');
  };

  const applyVizStageVisuals = (elapsed: number): void => {
    if (!branchTreeGroup || !treeBranchMatA || !treeBranchMatB || !treeStemMat) return;
    const reduced = ctx?.getSettings().reducedMotion ?? false;
    const pulse = reduced ? 1.0 : 0.85 + 0.15 * Math.sin(elapsed * 2.4);

    // Stage 0: Branching — unitary stem & both arcs gently emphasized
    // Stage 1: Entanglement — coupling rings glow & spin correlated
    // Stage 2: Decoherence — interference bridge arcs fade to zero, decoherence mist drifts outward
    // Stage 3: Correlations — observer relative-state nodes light distinctly on A & B sides
    // Stage 4: Outcomes — full branch glow + dual-room equilibrium
    // Stage 5: Weights — Born counterweight rings & proportional orbs emphasized
    treeStemMat.emissiveIntensity = vizStage === 0 ? 0.38 * pulse : 0.12;
    treeBranchMatA.emissiveIntensity = vizStage === 4 || vizStage === 5 ? 0.56 * pulse : vizStage === 0 ? 0.34 : 0.20;
    treeBranchMatB.emissiveIntensity = vizStage === 4 || vizStage === 5 ? 0.56 * pulse : vizStage === 0 ? 0.34 : 0.20;

    treeEntangleRings.forEach((ring, i) => {
      const active = vizStage === 1;
      const mat = ring.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = active ? 0.58 * pulse : vizStage >= 1 ? 0.16 : 0.05;
      ring.visible = vizStage >= 0;
      if (!reduced) {
        const dir = i % 2 === 0 ? 1 : -1;
        ring.rotation.z = elapsed * (active ? 1.15 : 0.35) * dir;
        ring.rotation.y = Math.sin(elapsed * 0.6 + i) * (active ? 0.45 : 0.18);
      }
    });

    // Off-diagonal interference bridge arcs appear coherently before decoherence, vanish once decohered (stage >= 2).
    const interferenceVisible = vizStage < 2;
    treeInterferenceArcs.forEach((arc, i) => {
      arc.visible = interferenceVisible;
      if (interferenceVisible) {
        const mat = arc.material as THREE.MeshBasicMaterial;
        mat.opacity = vizStage === 1 ? 0.28 : 0.38 * (0.7 + 0.3 * Math.sin(elapsed * 2.2 + i));
      }
    });

    // Decoherence mist drifts along threshold divider from stage 2 onward.
    if (treeDecoherePoints && treeDecohereBase) {
      treeDecoherePoints.visible = vizStage >= 2;
      if (vizStage >= 2) {
        const pos = treeDecoherePoints.geometry.attributes.position.array as Float32Array;
        const count = pos.length / 3;
        for (let i = 0; i < count; i += 1) {
          const bx = treeDecohereBase[i * 3];
          const by = treeDecohereBase[i * 3 + 1];
          const bz = treeDecohereBase[i * 3 + 2];
          if (reduced) {
            pos[i * 3] = bx;
            pos[i * 3 + 1] = by;
            pos[i * 3 + 2] = bz;
          } else {
            pos[i * 3] = bx + Math.sin(elapsed * 0.55 + i * 0.7) * 0.08;
            pos[i * 3 + 1] = by + Math.cos(elapsed * 0.42 + i * 1.1) * 0.06;
            pos[i * 3 + 2] = bz + Math.sin(elapsed * 0.38 + i * 0.9) * 0.05;
          }
        }
        treeDecoherePoints.geometry.attributes.position.needsUpdate = true;
      }
    }

    if (treeObserverNodeA && treeObserverNodeB) {
      const mA = treeObserverNodeA.material as THREE.MeshStandardMaterial;
      const mB = treeObserverNodeB.material as THREE.MeshStandardMaterial;
      const obsActive = vizStage === 3;
      mA.emissiveIntensity = obsActive ? 0.85 * pulse : vizStage >= 3 ? 0.28 : 0.08;
      mB.emissiveIntensity = obsActive ? 0.85 * pulse : vizStage >= 3 ? 0.28 : 0.08;
    }

    if (treeWeightOrbA && treeWeightOrbB && treeWeightRingA && treeWeightRingB) {
      const wActive = vizStage === 5;
      treeWeightRingA.visible = wActive;
      treeWeightRingB.visible = wActive;
      if (wActive && !reduced) {
        treeWeightRingA.rotation.z = elapsed * 0.8;
        treeWeightRingB.rotation.z = -elapsed * 0.8;
      }
      const mA = treeWeightOrbA.material as THREE.MeshStandardMaterial;
      const mB = treeWeightOrbB.material as THREE.MeshStandardMaterial;
      mA.emissiveIntensity = wActive ? 0.65 * pulse : 0.26;
      mB.emissiveIntensity = wActive ? 0.65 * pulse : 0.26;
    }
  };

  const syncInteractables = (): void => {
    for (const it of interactables) {
      switch (it.id) {
        case 'obj-ch2-box-latch':
          it.enabled = !boxOpened && !branchRevealed;
          it.completed = boxOpened;
          it.disabledHint = boxOpened ? 'Box opened — inspect the quantum-state folio.' : undefined;
          break;
        case 'obj-ch2-quantum-folio':
          it.enabled = boxOpened && !branchRevealed;
          it.completed = branchRevealed;
          it.disabledHint = 'Open the sealed box first to record this moment.';
          break;
        case 'obj-ch2-branch-tree':
          it.enabled = branchRevealed && activePerspective === 'hub';
          it.label = `Branching Tree · ${VIZ_STAGES[vizStage].shortLabel}`;
          it.actionHint = 'Advance to next visualization stage (1–6)';
          break;
        case 'obj-ch2-portal-a':
          it.enabled = branchRevealed && activePerspective !== 'A';
          break;
        case 'obj-ch2-portal-b':
          it.enabled = branchRevealed && activePerspective !== 'B';
          break;
        case 'obj-ch2-notebook-a':
          it.enabled = true;
          break;
        case 'obj-ch2-notebook-b':
          it.enabled = true;
          break;
        case 'obj-ch2-box-a':
        case 'obj-ch2-box-b':
          it.enabled = true;
          break;
        case 'obj-ch2-chalkboard-a':
        case 'obj-ch2-chalkboard-b':
          it.enabled = true;
          break;
      }
    }
  };

  const pushNotebook = (): void => {
    if (!ctx || !sourceBox || !presentation) return;
    const [bA, bB] = presentation.branches;
    const stage = VIZ_STAGES[vizStage];
    const isReplayA = branchRevealed && activePerspective === 'A';
    const isReplayB = branchRevealed && activePerspective === 'B';
    const directNote = initializedDirectly
      ? ` Initialized deterministic seeded box (${sourceBox.boxId}) for direct entry.`
      : '';

    let disclaimerText: string;
    let disclaimerKind: 'interpretation' | 'visualization' = 'interpretation';
    let objective: string;
    let explanation: string;
    let reflection: string;
    let readings: NotebookState['readings'];
    let stepProgress: NotebookState['stepProgress'];

    if (isReplayA) {
      disclaimerKind = 'visualization';
      disclaimerText = `Branch A Educational Replay — Remembers Only: ALIVE. ${CH2_MANDATORY_DISCLAIMERS.noCommunication} ${CH2_MANDATORY_DISCLAIMERS.educationalVisualization}`;
      objective = 'Observe this warm amber study where every gauge, plate, and note remembers only ALIVE. Then inspect Branch B or return to Split Comparison.';
      explanation =
        'Inside Branch A, the radioactive nucleus remained undecayed. The Geiger needle rests at zero, the woodcut plate reads ALIVE, and the desk ledger holds no trace of any other outcome. No observer inside this room can sense or message Branch B.';
      reflection = completedReflection
        ? CH2_ENDING_QUESTION
        : 'Inside this room, every clue tells a single seamless story. Could you ever detect another branch from in here?';
      readings = [
        { id: 'ch2-replay-label', label: 'Active Replay', value: 'Branch A (ALIVE)', tone: 'alive' },
        { id: 'ch2-remembered', label: 'Remembers Only', value: 'ALIVE', tone: 'alive' },
        { id: 'ch2-other-known', label: 'Other Branch Known', value: 'None (isolated)', tone: 'neutral' },
        { id: 'ch2-box-id', label: 'Box ID', value: sourceBox.boxId, mono: true },
        { id: 'ch2-weight-a', label: 'Born Weight |α|²', value: fmtPct(bA.weight), tone: 'amber', mono: true },
        { id: 'ch2-comm', label: 'Branch Contact', value: 'Impossible', tone: 'neutral' },
      ];
      stepProgress = { current: 5, total: 6, label: 'Branch A Replay' };
    } else if (isReplayB) {
      disclaimerKind = 'visualization';
      disclaimerText = `Branch B Educational Replay — Remembers Only: DECAYED. ${CH2_MANDATORY_DISCLAIMERS.noCommunication} ${CH2_MANDATORY_DISCLAIMERS.educationalVisualization}`;
      objective = 'Observe this cool slate dusk study where every gauge, plate, and note remembers only DECAYED. Then inspect Branch A or return to Split Comparison.';
      explanation =
        'Inside Branch B, the Geiger detector clicked once and deflected. The dimmed atom vial, tipped flag, woodcut plate, and desk ledger all agree: DECAYED. No memory of an intact outcome exists anywhere in this room.';
      reflection = completedReflection
        ? CH2_ENDING_QUESTION
        : 'If your memory here is perfectly consistent with a decay, what would betray the presence of another version of you?';
      readings = [
        { id: 'ch2-replay-label', label: 'Active Replay', value: 'Branch B (DECAYED)', tone: 'dead' },
        { id: 'ch2-remembered', label: 'Remembers Only', value: 'DECAYED', tone: 'dead' },
        { id: 'ch2-other-known', label: 'Other Branch Known', value: 'None (isolated)', tone: 'neutral' },
        { id: 'ch2-box-id', label: 'Box ID', value: sourceBox.boxId, mono: true },
        { id: 'ch2-weight-b', label: 'Born Weight |β|²', value: fmtPct(bB.weight), tone: 'slate', mono: true },
        { id: 'ch2-comm', label: 'Branch Contact', value: 'Impossible', tone: 'neutral' },
      ];
      stepProgress = { current: 6, total: 6, label: 'Branch B Replay' };
    } else if (branchRevealed) {
      disclaimerKind = 'visualization';
      disclaimerText = 'Educational Gameplay Visualization — Branches cannot communicate. Many-Worlds is an interpretation, not experimentally confirmed.';
      objective = completedReflection
        ? 'Reflect on Everett’s relative-state puzzle, revisit either branch replay, or compare Many-Worlds with Copenhagen.'
        : 'Step through all 6 visualization stages, then enter BOTH Branch A (Alive) and Branch B (Dead) educational replays.';
      explanation = `${stage.title}: ${stage.description}`;
      reflection = CH2_ENDING_QUESTION;
      readings = [
        { id: 'ch2-box-id', label: 'Source Box', value: sourceBox.boxId, mono: true },
        {
          id: 'ch2-ch1-outcome',
          label: 'Ch 01 Recorded',
          value: sourceBox.outcome.toUpperCase(),
          tone: sourceBox.outcome === 'alive' ? 'alive' : 'dead',
        },
        { id: 'ch2-viz-stage', label: 'Visualization Stage', value: `${vizStage + 1} / 6`, mono: true },
        { id: 'ch2-weight-a', label: 'Branch A |α|²', value: fmtPct(bA.weight), tone: 'amber', mono: true },
        { id: 'ch2-weight-b', label: 'Branch B |β|²', value: fmtPct(bB.weight), tone: 'slate', mono: true },
        {
          id: 'ch2-visited',
          label: 'Replays Viewed',
          value: `${viewedBranches.length} / 2${viewedBranches.length ? ` (${viewedBranches.join(', ')})` : ''}`,
          mono: true,
        },
        { id: 'ch2-comm', label: 'Branch Contact', value: 'None (decoupled)', tone: 'neutral' },
      ];
      stepProgress = { current: completedReflection ? 6 : 3 + Math.min(2, viewedBranches.length), total: 6, label: stage.shortLabel };
    } else {
      disclaimerKind = 'interpretation';
      disclaimerText = `${CH2_MANDATORY_DISCLAIMERS.interpretation} ${CH2_MANDATORY_DISCLAIMERS.noChoiceSplitting}`;
      objective = boxOpened
        ? 'Click the "Inspect Quantum State" folio on the desk (or "Reveal Dual Branches") to step outside the single-outcome story.'
        : 'Unlatch the sealed box from Ch 01 to witness the exact same recorded moment.';
      explanation = boxOpened
        ? `Your recorded outcome matches Ch 01 verbatim: ${sourceBox.outcome.toUpperCase()} (${sourceBox.boxId}, t = ${Math.round(sourceBox.durationSec)}s, T½ = ${Math.round(sourceBox.halfLifeSec)}s). Now ask Hugh Everett’s 1957 question: what if the Schrödinger equation never discarded the other term?`
        : `You are back in the exact same 1930s study, with the same ticking clock and sealed box (${sourceBox.boxId}).${directNote} Open the box to observe your recorded result.`;
      reflection = 'What if the equation never selected a single outcome?';
      readings = [
        { id: 'ch2-box-id', label: 'Source Box', value: sourceBox.boxId, mono: true },
        { id: 'ch2-origin', label: 'Record Source', value: initializedDirectly ? 'Direct Seeded Init' : 'From Ch 01 Ledger' },
        { id: 'ch2-halflife', label: 'Half-life T½', value: `${Math.round(sourceBox.halfLifeSec)} s`, mono: true },
        { id: 'ch2-duration', label: 'Duration t', value: `${Math.round(sourceBox.durationSec)} s`, mono: true },
        { id: 'ch2-weight-a', label: 'P(alive) = |α|²', value: fmtPct(bA.weight), tone: 'amber', mono: true },
        { id: 'ch2-weight-b', label: 'P(decayed) = |β|²', value: fmtPct(bB.weight), tone: 'slate', mono: true },
        {
          id: 'ch2-box-state',
          label: 'Box Status',
          value: boxOpened ? sourceBox.outcome.toUpperCase() : 'Sealed',
          tone: boxOpened ? (sourceBox.outcome === 'alive' ? 'alive' : 'dead') : 'amber',
        },
      ];
      stepProgress = { current: boxOpened ? 2 : 1, total: 6, label: boxOpened ? 'Inspect State' : 'Open Box' };
    }

    const actions: NotebookState['actions'] = branchRevealed
      ? [
          {
            id: 'ch2-nb-reflect-btn',
            label: 'Read Ending Question',
            variant: 'subtle',
            onClick: () => triggerEndingReflection(),
          },
          {
            id: 'ch2-nb-compare-btn',
            label: 'Compare Interpretations',
            variant: 'secondary',
            onClick: () => ctx?.openComparisonModal('matrix'),
          },
        ]
      : undefined;

    ctx.updateNotebook({
      chapterId: 'ch2',
      chapterNumber: '02',
      title: 'The Other Outcome',
      era: 'Princeton, 1957 (Everett)',
      badge: getEpistemicBadge('interpretation'),
      secondaryBadges: [
        getEpistemicBadge('educational-visualization'),
        getEpistemicBadge('mathematical-prediction'),
        getEpistemicBadge('open-question'),
      ],
      disclaimerBanner: {
        kind: disclaimerKind,
        text: disclaimerText,
      },
      objective,
      stepProgress,
      explanation,
      diagram: {
        kind: 'branch-tree',
        weightAlive: bA.weight,
        weightDead: bB.weight,
        revealed: branchRevealed,
        activePerspective,
        viewedBranches: [...viewedBranches],
      },
      readings,
      discoveries: [
        {
          id: 'ch2-disc-same',
          label: 'Exact Ch 01 moment reopened consistently',
          unlocked: boxOpened,
          category: 'established-phenomenon',
        },
        {
          id: 'ch2-disc-unitary',
          label: 'Unitary evolution keeps both terms in |Ψ⟩',
          unlocked: branchRevealed,
          category: 'interpretation',
        },
        {
          id: 'ch2-disc-decohere',
          label: 'Decoherence suppresses cross-branch interference',
          unlocked: branchRevealed && vizStage >= 2,
          category: 'mathematical-prediction',
        },
        {
          id: 'ch2-disc-branch-a',
          label: 'Branch A replay experienced (remembers ALIVE only)',
          unlocked: viewedBranches.includes('A'),
          category: 'educational-visualization',
        },
        {
          id: 'ch2-disc-branch-b',
          label: 'Branch B replay experienced (remembers DECAYED only)',
          unlocked: viewedBranches.includes('B'),
          category: 'educational-visualization',
        },
        {
          id: 'ch2-disc-born',
          label: 'Born-rule derivation in Many-Worlds remains debated',
          unlocked: completedReflection || (branchRevealed && vizStage === 5),
          category: 'open-question',
        },
      ],
      equations: [
        {
          id: 'eq-mwi-schrod',
          label: 'Universal Unitary Evolution',
          expression: 'iℏ ∂/∂t |Ψ⟩ = Ĥ |Ψ⟩',
          plainMeaning: 'Everett keeps pure linear evolution everywhere with no separate collapse postulate.',
          optional: true,
        },
        {
          id: 'eq-mwi-relstate',
          label: 'Relative-State Decomposition',
          expression: '|Ψ⟩ = α|undecayed, quiet, alive, obs_A, E_A⟩ + β|decayed, triggered, dead, obs_B, E_B⟩',
          plainMeaning: 'Each observer state is strictly correlated with its own apparatus, cat, and environment record.',
          optional: true,
        },
        {
          id: 'eq-mwi-weights',
          label: 'Branch Probability Weights',
          expression: '|α|² = 2^(−t/T½) ,   |β|² = 1 − 2^(−t/T½) ,   ⟨E_A|E_B⟩ ≈ 0',
          plainMeaning: 'Weights match Ch 01’s exact decay law while environmental orthogonality suppresses interference.',
          optional: true,
        },
      ],
      reflectionQuestion: reflection,
      goDeeper: [
        {
          id: 'ch2-deep-guardrails',
          heading: 'Scientific Status & Guardrails',
          body: `${CH2_MANDATORY_DISCLAIMERS.interpretation} ${CH2_MANDATORY_DISCLAIMERS.noChoiceSplitting} ${CH2_MANDATORY_DISCLAIMERS.noCommunication}`,
          badge: 'interpretation',
        },
        {
          id: 'ch2-deep-emergent',
          heading: 'Emergent Quasi-Classical Branches (Not Literal Copies)',
          body: 'In modern Everettian accounts (Wallace 2012; Saunders et al. 2010), "worlds" emerge approximately via environmental decoherence rather than existing as a literal fundamental pair of twin rooms. Drawing two clean rooms here is a simplified educational gameplay visualization of the alive and decayed subspaces.',
          badge: 'educational-visualization',
        },
        {
          id: 'ch2-deep-born',
          heading: 'The Unresolved Born-Rule Debate',
          body: CH2_MANDATORY_DISCLAIMERS.bornRuleCaveat,
          badge: 'open-question',
        },
      ],
      references: [...getReferencesForChapter('ch2')],
      actions,
    });
  };

  const renderQuickControls = (): void => {
    if (!ctx || !sourceBox || !presentation) return;
    if (!controlsRoot) {
      controlsRoot = document.createElement('div');
      controlsRoot.id = 'ch2-controls';
      controlsRoot.className = 'exp-controls';
    }
    controlsRoot.textContent = '';

    const [bA, bB] = presentation.branches;

    const makeBtn = (
      id: string,
      label: string,
      onClick: () => void,
      opts: { primary?: boolean; pressed?: boolean; disabled?: boolean; extraClass?: string } = {},
    ): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.id = id;
      btn.type = 'button';
      btn.className = `exp-btn${opts.primary ? ' exp-btn-primary' : ''}${opts.extraClass ? ` ${opts.extraClass}` : ''}`;
      btn.textContent = label;
      btn.disabled = Boolean(opts.disabled);
      if (opts.pressed !== undefined) {
        btn.setAttribute('aria-pressed', opts.pressed ? 'true' : 'false');
      }
      btn.addEventListener('click', onClick);
      return btn;
    };

    const pill = document.createElement('span');
    pill.id = 'ch2-perspective-pill';
    pill.className = 'exp-step-pill';
    if (!branchRevealed) {
      pill.textContent = boxOpened
        ? `RECORDED: ${sourceBox.outcome.toUpperCase()}`
        : initializedDirectly
          ? 'SEEDED BOX · SEALED'
          : 'CH 01 MOMENT · SEALED';
      if (boxOpened) pill.dataset.tone = sourceBox.outcome;
    } else if (activePerspective === 'A') {
      pill.dataset.tone = 'branch-a';
      pill.textContent = 'BRANCH A · ALIVE ONLY';
      pill.title = 'Branch A Educational Replay — Remembers Only: ALIVE';
    } else if (activePerspective === 'B') {
      pill.dataset.tone = 'branch-b';
      pill.textContent = 'BRANCH B · DECAYED ONLY';
      pill.title = 'Branch B Educational Replay — Remembers Only: DECAYED';
    } else {
      pill.textContent = 'VISUALIZATION · NO CONTACT';
      pill.title = 'Educational Gameplay Visualization — Branches Cannot Communicate';
    }
    controlsRoot.appendChild(pill);

    if (!boxOpened) {
      controlsRoot.appendChild(
        makeBtn('ch2-open-box-btn', 'Open Sealed Box', () => handleOpenBox(), { primary: true }),
      );
    } else if (!branchRevealed) {
      controlsRoot.appendChild(
        makeBtn('ch2-reveal-branches-btn', 'Inspect Quantum State', () => handleRevealBranches(), {
          primary: true,
        }),
      );
    } else {
      // Split & Branch Replay Controls (single sleek row on 1280px desktop)
      const splitBtn = makeBtn('ch2-view-hub-btn', 'Split View', () => enterPerspective('hub'), {
        pressed: activePerspective === 'hub',
      });
      splitBtn.title = 'Split Comparison View';
      controlsRoot.appendChild(splitBtn);

      const btnA = makeBtn('ch2-view-branch-a-btn', 'Branch A', () => enterPerspective('A'), {
        pressed: activePerspective === 'A',
        extraClass: 'exp-btn-branch-a',
      });
      btnA.title = 'Branch A Educational Replay (Alive Only)';
      controlsRoot.appendChild(btnA);

      const btnB = makeBtn('ch2-view-branch-b-btn', 'Branch B', () => enterPerspective('B'), {
        pressed: activePerspective === 'B',
        extraClass: 'exp-btn-branch-b',
      });
      btnB.title = 'Branch B Educational Replay (Decayed Only)';
      controlsRoot.appendChild(btnB);

      const sep1 = document.createElement('span');
      sep1.className = 'exp-divider';
      sep1.setAttribute('aria-hidden', 'true');
      controlsRoot.appendChild(sep1);

      // 6-stage quantum visualization stepper
      const prevBtn = makeBtn('ch2-viz-prev-btn', '‹', () => setVizStage((vizStage + 5) % 6));
      prevBtn.title = 'Previous visualization stage';
      prevBtn.setAttribute('aria-label', 'Previous visualization stage');
      controlsRoot.appendChild(prevBtn);

      const stagePill = document.createElement('span');
      stagePill.id = 'ch2-viz-stage-pill';
      stagePill.className = 'exp-readout';
      stagePill.textContent = `${vizStage + 1}/6 ${VIZ_STAGES[vizStage].shortLabel.slice(3)}`;
      controlsRoot.appendChild(stagePill);

      const nextBtn = makeBtn('ch2-viz-next-btn', '›', () => setVizStage((vizStage + 1) % 6));
      nextBtn.title = 'Next visualization stage';
      nextBtn.setAttribute('aria-label', 'Next visualization stage');
      controlsRoot.appendChild(nextBtn);

      const sep2 = document.createElement('span');
      sep2.className = 'exp-divider';
      sep2.setAttribute('aria-hidden', 'true');
      controlsRoot.appendChild(sep2);

      const wt = document.createElement('span');
      wt.id = 'ch2-weight-readout';
      wt.className = 'exp-readout';
      wt.textContent = `|α|² ${Math.round(bA.weight * 100)}% · |β|² ${Math.round(bB.weight * 100)}%`;
      wt.title = `Branch weights: |α|² = ${fmtPct(bA.weight)}, |β|² = ${fmtPct(bB.weight)}`;
      controlsRoot.appendChild(wt);

      controlsRoot.appendChild(
        makeBtn('ch2-go-compare-btn', 'Compare', () => ctx?.openComparisonModal('matrix')),
      );
      const ch3Btn = makeBtn('ch2-go-ch3-btn', 'Copenhagen', () => {
        void ctx?.navigateToChapter('ch3');
      });
      ch3Btn.title = 'Explore Copenhagen Interpretation';
      controlsRoot.appendChild(ch3Btn);

      const ch1Btn = makeBtn('ch2-back-ch1-btn', 'Ch 01', () => {
        void ctx?.navigateToChapter('ch1');
      });
      ch1Btn.title = 'Return to Schrödinger’s Cat (Ch 01)';
      controlsRoot.appendChild(ch1Btn);
    }

    ctx.setQuickControls(controlsRoot);
  };

  const persistCh2 = (): void => {
    if (!ctx || !sourceBox || !presentation) return;
    const [bA, bB] = presentation.branches;
    ctx.resultsDb.setCh2State({
      sourceBoxId: sourceBox.boxId,
      initialObservedOutcome: sourceBox.outcome,
      branchRevealed,
      viewedBranches: [...viewedBranches],
      activePerspective,
      branchWeights: { alive: bA.weight, dead: bB.weight },
      completedReflection,
      lastVisitedIso: new Date().toISOString(),
    });
    ctx.saveStore.save();
  };

  const handleOpenBox = (): void => {
    if (!ctx || !sourceBox || boxOpened) return;
    boxOpened = true;
    ctx.audio.playLidCreak(true);
    ctx.audio.playSwitchClack(false);
    if (sourceBox.decayed) {
      ctx.audio.playGeigerClick(0.95, 0.0);
    }
    applyRoomVisibilityAndLayout();
    syncInteractables();
    renderQuickControls();
    pushNotebook();
    ctx.narration.trigger(sourceBox.outcome === 'alive' ? 'ch2.open_alive' : 'ch2.open_dead');
    ctx.showToast(
      `Matched recorded moment: ${sourceBox.outcome.toUpperCase()} (${sourceBox.boxId}). Inspect the quantum-state folio.`,
      sourceBox.outcome === 'alive' ? 'info' : 'warm',
    );
  };

  const getSplitCameraPose = (): { pos: [number, number, number]; look: [number, number, number] } => {
    const isNarrow = typeof window !== 'undefined' && window.innerWidth <= 900;
    if (isNarrow) {
      return {
        pos: [0, 1.98, 9.8],
        look: [0, 1.44, -0.80],
      };
    }
    return { pos: SPLIT_CAM_POS, look: SPLIT_CAM_LOOK };
  };

  const handleRevealBranches = (instant = false): void => {
    if (!ctx || !sourceBox) return;
    if (!boxOpened) {
      boxOpened = true;
    }
    if (branchRevealed) {
      enterPerspective('hub', instant);
      return;
    }
    branchRevealed = true;
    activePerspective = 'hub';
    revealTarget = 1;
    if (instant || ctx.getSettings().reducedMotion) {
      revealProgress = 1;
    }
    ctx.audio.playBranchReveal();
    applyRoomVisibilityAndLayout();
    ctx.controller.setBounds(getRoomBoundsForPerspective());
    lastStationSynced = 'ch2-split';
    const splitCam = getSplitCameraPose();
    ctx.controller.setCameraPose(splitCam.pos, { lookAt: splitCam.look }, instant);
    syncInteractables();
    renderQuickControls();
    pushNotebook();
    persistCh2();
    ctx.narration.trigger('ch2.branch_reveal');
    ctx.showToast('Educational Gameplay Visualization — Branches cannot communicate.', 'warm');
  };

  const setVizStage = (nextStage: number): void => {
    if (!ctx) return;
    const clamped = Math.max(0, Math.min(5, Math.floor(nextStage)));
    vizStage = clamped;
    const stage = VIZ_STAGES[clamped];
    ctx.audio.playSwitchClack(false);
    if (branchRevealed && activePerspective !== 'hub') {
      enterPerspective('hub');
    } else {
      syncInteractables();
      renderQuickControls();
      pushNotebook();
    }
    if (stage.dialogueId === 'ch2.decoherence_note') {
      ctx.narration.trigger('ch2.decoherence_note');
    } else {
      const stageNarration: Record<number, string> = {
        0: 'Stage one, unitary evolution. In Everett’s 1957 formulation, the Schrödinger equation never pauses or collapses—both amplitudes continue evolving smoothly together.',
        1: 'Stage two, entanglement. The atom couples to the detector, which couples to the symbolic indicator. Neither part can be described separately from the combined state.',
        3: 'Stage four, observer correlations. Within each relative state, the observer’s eyes, notes, and memory align strictly with that branch’s outcome—never both.',
        4: 'Stage five, alternative outcomes. Both terms remain inside the universal description. Step into either room below to feel how complete—and isolated—each perspective appears from inside.',
        5: 'Stage six, branch weights. Squared amplitudes give the Born weights for alive and decayed. Yet why observers in a deterministic multiverse should assign those probabilities remains actively debated.',
      };
      ctx.narration.enqueue({
        id: stage.dialogueId,
        chapterId: 'ch2',
        trigger: `Visualization stage ${clamped + 1}: ${stage.title}`,
        speaker: 'Observer (Everett Framing)',
        text: stageNarration[clamped] ?? stage.description,
        priority: 'normal',
        dedupScope: 'chapter',
        epistemicTag: stage.badgeKind,
      });
    }
    ctx.showToast(`Stage ${clamped + 1}/6 — ${stage.title}`, 'info');
  };

  const triggerEndingReflection = (): void => {
    if (!ctx) return;
    completedReflection = true;
    ctx.resultsDb.markChapterCompleted('ch2');
    persistCh2();
    ctx.narration.trigger('ch2.disclaimer');
    ctx.narration.trigger('ch2.ending_question');
    renderQuickControls();
    pushNotebook();
    ctx.showToast(`“${CH2_ENDING_QUESTION}”`, 'warm');
  };

  const enterPerspective = (next: Ch2Perspective, instant = false): void => {
    if (!ctx || !branchRevealed) return;
    activePerspective = next;
    ctx.audio.playPageTurn();

    if (next === 'A' || next === 'B') {
      if (!viewedBranches.includes(next)) {
        viewedBranches = [...viewedBranches, next];
      }
      ctx.resultsDb.markCh2BranchViewed(next);
      lastStationSynced = next === 'A' ? 'ch2-branch-a' : 'ch2-branch-b';
      const targetX = next === 'A' ? -SPLIT_OFFSET_X : SPLIT_OFFSET_X;
      ctx.controller.setBounds(getRoomBoundsForPerspective());
      ctx.controller.setCameraPose(
        [targetX - 0.16, 1.50, 1.24],
        { lookAt: [targetX + 0.18, 0.96, -0.80] },
        instant,
      );
      applyRoomVisibilityAndLayout();
      syncInteractables();
      renderQuickControls();
      pushNotebook();
      // Clear stale branch narration so subtitles immediately reflect ONLY the entered branch.
      ctx.narration.clearQueue(true);
      ctx.narration.trigger(next === 'A' ? 'ch2.perspective_a' : 'ch2.perspective_b');
      ctx.showToast(
        next === 'A'
          ? 'Branch A Educational Replay — Remembers Only: ALIVE'
          : 'Branch B Educational Replay — Remembers Only: DECAYED',
        next === 'A' ? 'info' : 'warm',
      );

      // Disclaimer after first branch replay; exact ending question once BOTH branches visited.
      if (viewedBranches.includes('A') && viewedBranches.includes('B') && !completedReflection) {
        completedReflection = true;
        ctx.resultsDb.markChapterCompleted('ch2');
        ctx.scheduleTimer(() => {
          if (!ctx) return;
          ctx.narration.trigger('ch2.disclaimer');
          ctx.narration.trigger('ch2.ending_question');
        }, 420);
      } else if (viewedBranches.length === 1) {
        ctx.scheduleTimer(() => {
          if (!ctx) return;
          ctx.narration.trigger('ch2.disclaimer');
        }, 650);
      }
      persistCh2();
      return;
    }

    // Returning to split comparison overview.
    lastStationSynced = 'ch2-split';
    ctx.controller.setBounds(getRoomBoundsForPerspective());
    const splitCam = getSplitCameraPose();
    ctx.controller.setCameraPose(splitCam.pos, { lookAt: splitCam.look }, instant);
    applyRoomVisibilityAndLayout();
    syncInteractables();
    renderQuickControls();
    pushNotebook();
    persistCh2();
  };

  // ── Lean Shared Room & Apparatus Builder ──────────────────────────────────
  const buildBranchStudy = (
    branchId: Ch2BranchId,
    outcome: 'alive' | 'dead',
    mats: {
      parquet: PbrTextureSet;
      walnut: PbrTextureSet;
      plaster: PbrTextureSet;
      brass: PbrTextureSet;
      windowTex: THREE.Texture;
      chalkTex: THREE.Texture;
      clockDialTex: THREE.Texture;
      paperTex: THREE.Texture;
      geigerTex: THREE.Texture;
      swTex: THREE.Texture;
      durDialTex: THREE.Texture;
      ledgerTex: THREE.Texture;
      shadowTex: THREE.Texture;
      signTex: THREE.Texture;
    },
    rainEnabled: boolean,
  ): BranchRoomHandle => {
    const isAlive = outcome === 'alive';
    const g = new THREE.Group();
    g.name = `ch2-branch-${branchId.toLowerCase()}-room`;

    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: mats.parquet.map,
        bumpMap: mats.parquet.bumpMap,
        bumpScale: 0.012,
        roughnessMap: mats.parquet.roughnessMap,
        color: isAlive ? '#e6d6c0' : '#aeb9c4',
        roughness: 0.72,
      }),
    );
    const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(ROOM_W, ROOM_D)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    g.add(floor);

    // Woven study rug tinted gently by branch mood (never neon).
    const rug = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.75, 0.012, 2.2)),
      trackMat(new THREE.MeshStandardMaterial({ color: isAlive ? '#593b2a' : '#2c3944', roughness: 0.94 })),
    );
    rug.position.set(0, 0.006, -0.45);
    rug.receiveShadow = true;
    g.add(rug);

    const plasterMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: mats.plaster.map,
        roughnessMap: mats.plaster.roughnessMap,
        color: isAlive ? '#d8c5a8' : '#8ea0b2',
        roughness: 0.92,
      }),
    );
    const woodMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: mats.walnut.map,
        roughnessMap: mats.walnut.roughnessMap,
        color: isAlive ? '#d2be9e' : '#9caab8',
        roughness: 0.56,
        metalness: 0.05,
      }),
    );
    const brassMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: mats.brass.map,
        roughnessMap: mats.brass.roughnessMap,
        roughness: 0.30,
        metalness: 0.86,
      }),
    );

    const ceiling = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(ROOM_W, ROOM_D)),
      trackMat(new THREE.MeshStandardMaterial({ color: isAlive ? '#44382c' : '#262e36', roughness: 0.95 })),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = ROOM_H;
    g.add(ceiling);

    for (const bz of [-1.8, 0, 1.8]) {
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(ROOM_W, 0.14, 0.18)), woodMat);
      beam.position.set(0, ROOM_H - 0.07, bz);
      g.add(beam);
    }

    // Back wall + wainscoting
    const backWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(ROOM_W, ROOM_H)), plasterMat);
    backWall.position.set(0, ROOM_H / 2, -ROOM_D / 2);
    backWall.receiveShadow = true;
    g.add(backWall);

    const backWain = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(ROOM_W, 1.12, 0.04)), woodMat);
    backWain.position.set(0, 0.56, -ROOM_D / 2 + 0.02);
    g.add(backWain);

    const backRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(ROOM_W, 0.07, 0.08)), woodMat);
    backRail.position.set(0, 1.14, -ROOM_D / 2 + 0.04);
    g.add(backRail);

    // Outer side wall with leaded window (LEFT for Branch A, RIGHT for Branch B).
    const outerSign = isAlive ? -1 : 1;
    const outerWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(ROOM_D, ROOM_H)), plasterMat);
    outerWall.position.set(outerSign * (ROOM_W / 2), ROOM_H / 2, 0);
    outerWall.rotation.y = isAlive ? Math.PI / 2 : -Math.PI / 2;
    outerWall.receiveShadow = true;
    g.add(outerWall);

    const winGroup = new THREE.Group();
    winGroup.position.set(outerSign * (ROOM_W / 2 - 0.02), 1.98, -0.58);
    winGroup.rotation.y = isAlive ? Math.PI / 2 : -Math.PI / 2;
    const winW = 1.76;
    const winH = 2.02;
    const glassPane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(winW, winH)),
      trackMat(new THREE.MeshBasicMaterial({ map: mats.windowTex })),
    );
    glassPane.position.z = 0.01;
    winGroup.add(glassPane);

    // Mullions & deep frame.
    const fTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(winW + 0.2, 0.11, 0.12)), woodMat);
    fTop.position.set(0, winH / 2 + 0.04, 0.06);
    winGroup.add(fTop);
    const fBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(winW + 0.24, 0.09, 0.18)), woodMat);
    fBot.position.set(0, -winH / 2 - 0.03, 0.09);
    winGroup.add(fBot);
    for (const sx of [-1, 1]) {
      const fSide = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, winH + 0.12, 0.12)), woodMat);
      fSide.position.set(sx * (winW / 2 + 0.04), 0, 0.06);
      winGroup.add(fSide);
    }
    const mV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.035, winH, 0.05)), woodMat);
    mV.position.set(0, 0, 0.05);
    winGroup.add(mV);
    const mH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(winW, 0.035, 0.05)), woodMat);
    mH.position.set(0, 0, 0.05);
    winGroup.add(mH);

    // Animated rain lines strictly on Branch B cool overcast window.
    let rainLines: THREE.LineSegments | null = null;
    const rainSpeeds: number[] = [];
    if (!isAlive) {
      const streakCount = 32;
      const arr = new Float32Array(streakCount * 6);
      let s = 1957;
      const nextR = () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      for (let i = 0; i < streakCount; i += 1) {
        const x = (nextR() - 0.5) * (winW - 0.16);
        const y = (nextR() - 0.5) * (winH - 0.16);
        const len = 0.09 + nextR() * 0.14;
        rainSpeeds.push(1.2 + nextR() * 1.1);
        const o = i * 6;
        arr[o] = x;
        arr[o + 1] = y;
        arr[o + 2] = 0.03;
        arr[o + 3] = x - len * 0.08;
        arr[o + 4] = y - len;
        arr[o + 5] = 0.03;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      rainLines = new THREE.LineSegments(
        geo,
        trackMat(new THREE.LineBasicMaterial({ color: '#c4d8e8', transparent: true, opacity: 0.42 })),
      );
      rainLines.visible = rainEnabled;
      winGroup.add(rainLines);
    }
    g.add(winGroup);

    // Inner dividing wall (closed when viewing single study or isolated Branch A/B replay; hidden in split overview).
    const innerWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(ROOM_D, ROOM_H)), plasterMat);
    innerWall.position.set(-outerSign * (ROOM_W / 2), ROOM_H / 2, 0);
    innerWall.rotation.y = isAlive ? -Math.PI / 2 : Math.PI / 2;
    g.add(innerWall);

    // Subtle overhead portal arch plaque visible during Split Comparison View.
    const portalMesh = new THREE.Group();
    portalMesh.position.set(0, 2.66, ROOM_D / 2 - 0.06);
    const signBack = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.76, 0.36, 0.04)),
      woodMat,
    );
    portalMesh.add(signBack);
    const signFace = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.66, 0.32)),
      trackMat(new THREE.MeshStandardMaterial({ map: mats.signTex, roughness: 0.46 })),
    );
    signFace.position.z = 0.022;
    portalMesh.add(signFace);
    portalMesh.visible = false;
    g.add(portalMesh);

    // Bookshelf (same InstancedMesh craft, positioned cleanly inside back corner).
    const shelf = buildBookshelf(1.06, 2.34, 0.34, mats.walnut, 1935);
    shelf.position.set(-1.66, 0, -ROOM_D / 2 + 0.18);
    g.add(shelf);

    // Chalkboard centered on back wall.
    const chalkboardMesh = new THREE.Group();
    chalkboardMesh.position.set(0.06, 2.02, -ROOM_D / 2 + 0.06);
    chalkboardMesh.add(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.96, 1.06, 0.045)), woodMat));
    const chalkFaceMat = trackMat(
      new THREE.MeshStandardMaterial({ map: mats.chalkTex, roughness: 0.88, metalness: 0.02 }),
    );
    const chalkFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.84, 0.94)), chalkFaceMat);
    chalkFace.position.z = 0.026;
    chalkboardMesh.add(chalkFace);
    g.add(chalkboardMesh);

    // Exact same Vienna regulator pendulum clock.
    const clock = buildPendulumClock(mats.walnut, mats.brass, mats.clockDialTex);
    clock.group.position.set(1.58, 2.00, -ROOM_D / 2 + 0.10);
    g.add(clock.group);

    // Identical walnut desk & leather chair.
    const desk = buildWalnutDesk(2.22, 0.98, 0.78, mats.walnut, mats.brass, mats.shadowTex);
    desk.position.set(0, 0, DESK_LOCAL_Z);
    g.add(desk);

    const chair = buildLeatherChair(mats.walnut);
    chair.position.set(-0.92, 0, -1.62);
    chair.rotation.y = 0.32;
    g.add(chair);

    // Balanced, glare-free desk lamp visual (no harsh whiteout spot — single point light).
    const lampBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.095, 0.03, 18)), brassMat);
    lampBase.position.set(0.88, 0.795, -1.08);
    g.add(lampBase);
    const lampStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.32, 10)), brassMat);
    lampStem.position.set(0.88, 0.955, -1.08);
    g.add(lampStem);
    const shadeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isAlive ? '#246342' : '#243c4e',
        emissive: isAlive ? '#3c7a52' : '#2e4f66',
        emissiveIntensity: isAlive ? 0.58 : 0.32,
        roughness: 0.25,
        side: THREE.DoubleSide,
      }),
    );
    const shade = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.22, 16, 1, true, 0, Math.PI)),
      shadeMat,
    );
    shade.rotation.z = Math.PI / 2;
    shade.position.set(0.88, 1.11, -1.04);
    g.add(shade);

    const lampLight = new THREE.PointLight(isAlive ? '#ffcf88' : '#a8c8e0', isAlive ? 0.88 : 0.55, 5.2, 1.5);
    lampLight.position.set(0.48, 1.18, -0.78);
    g.add(lampLight);

    const windowFill = new THREE.PointLight(isAlive ? '#ffdba0' : '#7ba0be', isAlive ? 2.1 : 1.55, 7.0, 1.25);
    windowFill.position.set(outerSign * (ROOM_W / 2 - 0.55), 1.92, -0.45);
    g.add(windowFill);

    // 1. Simulated Radioactive Atom Chamber (bright intact amber-green in A, dimmed decayed in B).
    const atomGroup = new THREE.Group();
    atomGroup.position.set(-0.76, 0.78, -0.88);
    const atomBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.105, 0.12, 0.036, 20)), brassMat);
    atomBase.position.y = 0.018;
    atomGroup.add(atomBase);
    const atomCoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isAlive ? '#d8a856' : '#586068',
        emissive: isAlive ? '#d4943a' : '#263038',
        emissiveIntensity: isAlive ? 0.72 : 0.10,
        roughness: 0.28,
        metalness: 0.35,
      }),
    );
    const atomCore = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.024, 14, 10)), atomCoreMat);
    atomCore.position.y = 0.15;
    atomGroup.add(atomCore);
    const atomShells: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i += 1) {
      const sMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: isAlive ? (i === 1 ? '#5c8f74' : '#d2a964') : '#5d6c78',
          emissive: isAlive ? (i === 1 ? '#3e6e54' : '#9c722e') : '#1c242b',
          emissiveIntensity: isAlive ? 0.38 : 0.06,
          roughness: 0.34,
          metalness: 0.5,
        }),
      );
      const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.044 + i * 0.008, 0.0028, 8, 24)), sMat);
      ring.position.y = 0.15;
      ring.rotation.set(i * 0.85, i * 1.12, 0.35);
      atomGroup.add(ring);
      atomShells.push(ring);
    }
    const jarGlass = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.22, 20, 1, true)),
      trackMat(
        new THREE.MeshPhysicalMaterial({
          color: isAlive ? '#d8e0d6' : '#adc0cc',
          transparent: true,
          opacity: 0.26,
          roughness: 0.1,
          depthWrite: false,
        }),
      ),
    );
    jarGlass.position.y = 0.146;
    atomGroup.add(jarGlass);
    g.add(atomGroup);

    // 2. Virtual Geiger-Müller Detector (needle resting at left in A, deflected right in B).
    const detGroup = new THREE.Group();
    detGroup.position.set(-0.34, 0.78, -0.90);
    const detBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.25, 0.14, 0.16)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#241f1b', roughness: 0.38 })),
    );
    detBody.position.set(0, 0.09, -0.01);
    detGroup.add(detBody);
    const detDial = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.18, 0.105)),
      trackMat(new THREE.MeshStandardMaterial({ map: mats.geigerTex, roughness: 0.48 })),
    );
    detDial.position.set(0, 0.095, 0.072);
    detGroup.add(detDial);
    const detectorNeedlePivot = new THREE.Group();
    detectorNeedlePivot.position.set(0, 0.056, 0.076);
    const needle = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.004, 0.072, 0.003)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#8a3228', roughness: 0.4 })),
    );
    needle.position.y = 0.036;
    detectorNeedlePivot.add(needle);
    detectorNeedlePivot.rotation.z = isAlive ? 0.72 : -0.62;
    detGroup.add(detectorNeedlePivot);
    g.add(detGroup);

    // 3. Duration Dial & Stopwatch (matching Ch 01 silhouettes).
    const dialPlate = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.04, 0.18)),
      trackMat(new THREE.MeshStandardMaterial({ map: mats.durDialTex, roughness: 0.48 })),
    );
    dialPlate.position.set(-0.36, 0.80, -0.48);
    g.add(dialPlate);

    const swCasing = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.066, 0.032, 20)), brassMat);
    swCasing.rotation.x = Math.PI / 2 - 0.35;
    swCasing.position.set(0.04, 0.85, -0.48);
    g.add(swCasing);
    const swFace = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(0.056, 22)),
      trackMat(new THREE.MeshStandardMaterial({ map: mats.swTex, roughness: 0.42 })),
    );
    swFace.rotation.x = -0.35;
    swFace.position.set(0.04, 0.856, -0.461);
    g.add(swFace);

    // 4. Braided cloth coupling cable joining detector to box.
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.21, 0.86, -0.88),
      new THREE.Vector3(-0.08, 0.818, -0.89),
      new THREE.Vector3(0.04, 0.812, -0.87),
      new THREE.Vector3(0.16, 0.86, -0.84),
    ]);
    const cableMesh = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(cableCurve, 18, 0.008, 8, false)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#5c2c26', roughness: 0.82 })),
    );
    g.add(cableMesh);

    // 5. Experimental Chamber Box with hinged lid, latch, symbolic cat plaque & indicator lamp.
    const boxMesh = new THREE.Group();
    boxMesh.position.copy(BOX_LOCAL_POS);
    const BW = 0.46;
    const BH = 0.27;
    const BD = 0.33;
    const BT = 0.022;

    const bBottom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(BW, BT, BD)), woodMat);
    bBottom.position.y = BT / 2;
    bBottom.receiveShadow = true;
    boxMesh.add(bBottom);

    const bBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(BW, BH - BT, BT)), woodMat);
    bBack.position.set(0, BT + (BH - BT) / 2, -BD / 2 + BT / 2);
    boxMesh.add(bBack);
    const bFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(BW, BH - BT, BT)), woodMat);
    bFront.position.set(0, BT + (BH - BT) / 2, BD / 2 - BT / 2);
    boxMesh.add(bFront);
    for (const sx of [-1, 1]) {
      const bSide = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(BT, BH - BT, BD - BT * 2)), woodMat);
      bSide.position.set(sx * (BW / 2 - BT / 2), BT + (BH - BT) / 2, 0);
      boxMesh.add(bSide);
    }

    const boxPlaqueTex = createBrassPlaqueTexture(
      isAlive ? 'BRANCH A · ALIVE' : 'BRANCH B · DECAYED',
      'Everett (1957) · Symbolic Only',
    );
    standaloneTextures.push(boxPlaqueTex);
    const boxPlaque = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.24, 0.072)),
      trackMat(new THREE.MeshStandardMaterial({ map: boxPlaqueTex, roughness: 0.48 })),
    );
    boxPlaque.position.set(0, 0.11, BD / 2 + 0.004);
    boxMesh.add(boxPlaque);

    // Outcome Indicator Lamp & Flag
    const outcomeLampMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isAlive ? '#3e8558' : '#9e4033',
        emissive: isAlive ? '#4c9e69' : '#b84b3c',
        emissiveIntensity: isAlive ? 0.72 : 0.76,
        roughness: 0.25,
      }),
    );
    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.024, 12, 10)), outcomeLampMat);
    bulb.position.set(-BW / 2 + 0.03, BH + 0.048, -0.05);
    boxMesh.add(bulb);

    const outcomeFlagPivot = new THREE.Group();
    outcomeFlagPivot.position.set(-BW / 2 - 0.01, BH - 0.04, -0.08);
    const fArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.008, 0.088, 0.012)), brassMat);
    fArm.position.y = 0.044;
    outcomeFlagPivot.add(fArm);
    const fTip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.012, 0.03, 0.042)),
      brassMat,
    );
    fTip.position.y = 0.092;
    outcomeFlagPivot.add(fTip);
    outcomeFlagPivot.rotation.z = isAlive ? 0.08 : -0.82;
    boxMesh.add(outcomeFlagPivot);

    // Hinged lid
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, BH, -BD / 2);
    const lidSlab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(BW + 0.012, 0.026, BD + 0.012)), woodMat);
    lidSlab.position.set(0, 0.013, BD / 2);
    lidSlab.castShadow = true;
    lidPivot.add(lidSlab);
    const lidHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.018, 0.02)), brassMat);
    lidHandle.position.set(0, 0.042, BD - 0.05);
    lidPivot.add(lidHandle);
    boxMesh.add(lidPivot);

    // Front brass latch
    const latchPivot = new THREE.Group();
    latchPivot.position.set(0, BH - 0.042, BD / 2 + 0.012);
    const lPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.064, 0.086, 0.015)), brassMat);
    lPlate.position.y = 0.018;
    latchPivot.add(lPlate);
    const lKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.014, 10, 10)), brassMat);
    lKnob.position.set(0, 0.048, 0.015);
    latchPivot.add(lKnob);
    boxMesh.add(latchPivot);

    const boxInnerLight = new THREE.PointLight(isAlive ? '#cfe8d6' : '#e6ccc0', 0.35, 1.3, 2.0);
    boxInnerLight.position.set(0, 0.22, 0.02);
    boxMesh.add(boxInnerLight);
    boxMesh.add(createSoftContactShadow(BW + 0.2, BD + 0.2, 0.44, mats.shadowTex));
    g.add(boxMesh);

    // Dignified woodcut symbolic cat plaque rising on telescoping brass stem when open.
    const catTokenGroup = new THREE.Group();
    catTokenGroup.position.copy(CAT_BOX_LOCAL);
    const catRiserStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.013, 1.0, 10)), brassMat);
    catRiserStem.visible = false;
    catTokenGroup.add(catRiserStem);
    const cFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.165, 0.165, 0.018)), brassMat);
    cFrame.position.y = 0.098;
    catTokenGroup.add(cFrame);
    const catPlateMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: catTexSealed,
        roughness: 0.72,
        metalness: 0.02,
      }),
    );
    const cFront = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.148, 0.148)), catPlateMat);
    cFront.position.set(0, 0.098, 0.011);
    catTokenGroup.add(cFront);
    const cBack = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.148, 0.148)), catPlateMat);
    cBack.rotation.y = Math.PI;
    cBack.position.set(0, 0.098, -0.011);
    catTokenGroup.add(cBack);
    g.add(catTokenGroup);

    // 6. Isolated Open Branch Ledger on desk (reads ONLY ALIVE in A, ONLY DECAYED in B).
    const ledgerMesh = new THREE.Group();
    ledgerMesh.position.set(0.86, 0.78, -0.78);
    ledgerMesh.rotation.y = -0.28;
    const cover = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.24, 0.022, 0.30)),
      trackMat(new THREE.MeshStandardMaterial({ color: isAlive ? '#3d4f3c' : '#4a2926', roughness: 0.74 })),
    );
    cover.position.y = 0.011;
    ledgerMesh.add(cover);
    const ledgerPage = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.22, 0.28)),
      trackMat(new THREE.MeshStandardMaterial({ map: mats.ledgerTex, roughness: 0.96, metalness: 0.0 })),
    );
    ledgerPage.rotation.x = -Math.PI / 2;
    ledgerPage.position.y = 0.024;
    ledgerMesh.add(ledgerPage);
    g.add(ledgerMesh);

    const inkwell = buildInkwellAndQuill(mats.brass);
    inkwell.position.set(0.98, 0.78, -0.44);
    g.add(inkwell);

    const papers = buildPaperStack(mats.paperTex, 3, isAlive ? 201 : 202);
    papers.position.set(-0.84, 0.78, -0.44);
    papers.rotation.y = 0.16;
    g.add(papers);

    return {
      branchId,
      outcome,
      group: g,
      innerWall,
      clock,
      lidPivot,
      latchPivot,
      catTokenGroup,
      catRiserStem,
      catPlateMat,
      atomCoreMat,
      atomShells,
      outcomeLampMat,
      outcomeFlagPivot,
      detectorNeedlePivot,
      boxInnerLight,
      lampLight,
      windowFill,
      portalMesh,
      ledgerMesh,
      chalkboardMesh,
      chalkFaceMat,
      boxMesh,
      rainLines,
      rainSpeeds,
      lidAngle: 0,
      lidTarget: 0,
      latchAngle: 0,
      latchTarget: 0,
      catRevealRise: 0,
    };
  };

  // ── Central Sculptural Glass Divider + Branching Tree (No Neon Clutter!) ──
  const buildDividerAndTree = (
    brass: PbrTextureSet,
    dustTex: THREE.Texture,
    wAlive: number,
    wDead: number,
  ): void => {
    if (!root) return;
    const brassMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: brass.map,
        roughness: 0.28,
        metalness: 0.88,
      }),
    );

    // 1. Etched architectural frosted glass threshold divider at x = 0 (NO doorway!)
    dividerGroup = new THREE.Group();
    dividerGroup.name = 'ch2-threshold-divider';

    const glassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#d4dce2',
        transparent: true,
        opacity: 0.22,
        roughness: 0.24,
        metalness: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const pane = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, ROOM_H - 0.12, ROOM_D - 0.2)), glassMat);
    pane.position.set(0, ROOM_H / 2, 0);
    dividerGroup.add(pane);

    // Vertical brass threshold pilasters framing front and back edges.
    for (const pz of [-ROOM_D / 2 + 0.08, ROOM_D / 2 - 0.08]) {
      const pilaster = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, ROOM_H, 0.16)), brassMat);
      pilaster.position.set(0, ROOM_H / 2, pz);
      dividerGroup.add(pilaster);
    }

    // Overhead engraved disclaimer plaque across central threshold lintel.
    const lintelTex = createCh2ThresholdSignTexture(
      'EDUCATIONAL GAMEPLAY VISUALIZATION',
      'Branches Cannot Communicate or Travel',
      'neutral',
    );
    standaloneTextures.push(lintelTex);
    const lintelBack = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.38, 0.42, 0.06)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#26211c', roughness: 0.6 })),
    );
    lintelBack.position.set(0, 2.94, ROOM_D / 2 - 0.02);
    dividerGroup.add(lintelBack);
    const lintelFace = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.28, 0.36)),
      trackMat(new THREE.MeshStandardMaterial({ map: lintelTex, roughness: 0.46 })),
    );
    lintelFace.position.set(0, 2.94, ROOM_D / 2 + 0.015);
    dividerGroup.add(lintelFace);

    dividerGroup.visible = false;
    root.add(dividerGroup);

    // 2. Graceful brass & translucent glass 3D branching tree over the central threshold.
    branchTreeGroup = new THREE.Group();
    branchTreeGroup.name = 'ch2-branch-tree';
    branchTreeGroup.position.set(0, 0, 0.62);

    // Grounded museum pedestal base & slender brass column supporting |Ψ₀⟩ root node.
    const pedBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.08, 24)), brassMat);
    pedBase.position.set(0, 0.04, 0);
    pedBase.receiveShadow = true;
    branchTreeGroup.add(pedBase);
    const pedCollar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.14, 0.07, 20)), brassMat);
    pedCollar.position.set(0, 0.11, 0);
    branchTreeGroup.add(pedCollar);
    const pedStem = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.016, 0.026, 0.90, 14)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#3b2e22', roughness: 0.42, metalness: 0.62 })),
    );
    pedStem.position.set(0, 0.58, 0);
    branchTreeGroup.add(pedStem);

    treeStemMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#b8924d',
        emissive: '#9b7432',
        emissiveIntensity: 0.14,
        roughness: 0.32,
        metalness: 0.8,
      }),
    );
    treeBranchMatA = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#cf9548',
        emissive: '#b87624',
        emissiveIntensity: 0.25,
        roughness: 0.26,
        metalness: 0.55,
      }),
    );
    treeBranchMatB = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#6b94b3',
        emissive: '#3e6d92',
        emissiveIntensity: 0.25,
        roughness: 0.26,
        metalness: 0.55,
      }),
    );

    // Born-scaled tube radii (0.018m min to 0.052m max).
    const rA = 0.018 + Math.max(0.04, wAlive) * 0.036;
    const rB = 0.018 + Math.max(0.04, wDead) * 0.036;

    // Trunk spline |Ψ₀⟩ rising into entanglement split node.
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.05, 0),
      new THREE.Vector3(0, 1.48, 0),
      new THREE.Vector3(0, 1.78, 0),
    ]);
    branchTreeGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(trunkCurve, 16, 0.028, 12, false)), treeStemMat));

    const rootOrb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.068, 18, 14)), treeStemMat);
    rootOrb.position.set(0, 1.05, 0);
    branchTreeGroup.add(rootOrb);

    const splitOrb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.074, 18, 14)), brassMat);
    splitOrb.position.set(0, 1.78, 0);
    branchTreeGroup.add(splitOrb);

    // Concentric brass entanglement rings at junction (Stage 2 highlight).
    treeEntangleRings = [];
    for (let i = 0; i < 2; i += 1) {
      const rMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#d4ab66',
          emissive: '#b5883a',
          emissiveIntensity: 0.16,
          roughness: 0.28,
          metalness: 0.85,
        }),
      );
      const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.145 + i * 0.05, 0.008, 10, 32)), rMat);
      ring.position.set(0, 1.78, 0);
      ring.rotation.set(i === 0 ? Math.PI / 3 : -Math.PI / 3, 0.4, 0);
      branchTreeGroup.add(ring);
      treeEntangleRings.push(ring);
    }

    // Left graceful arc -> Branch A (Alive, warm morning amber)
    const curveA = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.78, 0),
      new THREE.Vector3(-0.62, 1.98, 0),
      new THREE.Vector3(-1.35, 2.26, 0),
      new THREE.Vector3(-2.05, 2.38, 0),
    ]);
    branchTreeGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curveA, 28, rA, 12, false)), treeBranchMatA));

    // Right graceful arc -> Branch B (Dead, cool overcast slate)
    const curveB = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.78, 0),
      new THREE.Vector3(0.62, 1.98, 0),
      new THREE.Vector3(1.35, 2.26, 0),
      new THREE.Vector3(2.05, 2.38, 0),
    ]);
    branchTreeGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curveB, 28, rB, 12, false)), treeBranchMatB));

    // Faint off-diagonal interference bridge arcs (present only before decoherence, Stage 0–1).
    treeInterferenceArcs = [];
    for (let i = 0; i < 3; i += 1) {
      const spanX = 0.65 + i * 0.36;
      const baseY = 1.98 + i * 0.14;
      const bridge = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-spanX, baseY, 0),
        new THREE.Vector3(0, baseY + 0.16, 0.04),
        new THREE.Vector3(spanX, baseY, 0),
      ]);
      const mesh = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(bridge, 20, 0.006, 6, false)),
        trackMat(
          new THREE.MeshBasicMaterial({
            color: '#d9c598',
            transparent: true,
            opacity: 0.32,
          }),
        ),
      );
      branchTreeGroup.add(mesh);
      treeInterferenceArcs.push(mesh);
    }

    // Observer relative-state nodes (Stage 4 highlight).
    treeObserverNodeA = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.068, 0)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: '#e5b064',
          emissive: '#c4832c',
          emissiveIntensity: 0.25,
          roughness: 0.24,
          metalness: 0.45,
        }),
      ),
    );
    treeObserverNodeA.position.set(-1.35, 2.26, 0);
    branchTreeGroup.add(treeObserverNodeA);

    treeObserverNodeB = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.068, 0)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: '#7da8c9',
          emissive: '#416f94',
          emissiveIntensity: 0.25,
          roughness: 0.24,
          metalness: 0.45,
        }),
      ),
    );
    treeObserverNodeB.position.set(1.35, 2.26, 0);
    branchTreeGroup.add(treeObserverNodeB);

    // Born-weight counterweight orbs at endpoints (radius scaled proportionally to |α|² and |β|²).
    const orbRadA = 0.08 + Math.sqrt(Math.max(0.02, wAlive)) * 0.10;
    const orbRadB = 0.08 + Math.sqrt(Math.max(0.02, wDead)) * 0.10;
    treeWeightOrbA = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(orbRadA, 20, 16)), treeBranchMatA);
    treeWeightOrbA.position.set(-2.05, 2.38, 0);
    branchTreeGroup.add(treeWeightOrbA);

    treeWeightOrbB = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(orbRadB, 20, 16)), treeBranchMatB);
    treeWeightOrbB.position.set(2.05, 2.38, 0);
    branchTreeGroup.add(treeWeightOrbB);

    treeWeightRingA = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(orbRadA + 0.05, 0.008, 8, 28)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#f2cf94', emissive: '#c48d3a', emissiveIntensity: 0.45 })),
    );
    treeWeightRingA.position.set(-2.05, 2.38, 0);
    treeWeightRingA.visible = false;
    branchTreeGroup.add(treeWeightRingA);

    treeWeightRingB = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(orbRadB + 0.05, 0.008, 8, 28)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#b4d2ea', emissive: '#4c7ea4', emissiveIntensity: 0.45 })),
    );
    treeWeightRingB.position.set(2.05, 2.38, 0);
    treeWeightRingB.visible = false;
    branchTreeGroup.add(treeWeightRingB);

    // Decoherence environmental veil particles drifting along x = 0 plane (Stage >= 2).
    const count = 64;
    const arr = new Float32Array(count * 3);
    let seed = 19573;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < count; i += 1) {
      arr[i * 3] = (rnd() - 0.5) * 0.28;
      arr[i * 3 + 1] = 1.05 + rnd() * 1.9;
      arr[i * 3 + 2] = (rnd() - 0.5) * 2.2 - 0.4;
    }
    treeDecohereBase = arr.slice();
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    treeDecoherePoints = new THREE.Points(
      dGeo,
      trackMat(
        new THREE.PointsMaterial({
          map: dustTex,
          color: '#c9d5de',
          size: 0.065,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        }),
      ),
    );
    treeDecoherePoints.visible = false;
    branchTreeGroup.add(treeDecoherePoints);

    branchTreeGroup.visible = false;
    root.add(branchTreeGroup);
  };

  return {
    id: 'ch2',

    mount(context: ChapterContext): void {
      ctx = context;
      root = new THREE.Group();
      root.name = 'ch2-many-worlds-root';
      textureSets = [];
      standaloneTextures = [];
      sharedGeometries = [];
      sharedMaterials = [];
      interactables = [];
      treeEntangleRings = [];
      treeInterferenceArcs = [];
      lastStationSynced = null;

      // Resolve exact immutable Ch 01 sealed box (or deterministically commit fallback for direct entry).
      const saved = ctx.resultsDb.getState();
      if (saved.ch1.activeSealedBox) {
        sourceBox = saved.ch1.activeSealedBox;
        initializedDirectly = false;
      } else {
        const seeded = commitSealedBox({
          seed: FALLBACK_CH1_SEED,
          durationSec: T_HALF_DEFAULT,
          halfLifeSec: T_HALF_DEFAULT,
          prediction: 'undecided',
          boxId: FALLBACK_CH1_BOX_ID,
        });
        const committed = ctx.resultsDb.recordCh1BoxOpen({
          boxId: seeded.boxId,
          seed: seeded.seed,
          halfLifeSec: seeded.halfLifeSec,
          durationSec: seeded.durationSec,
          decayProbability: seeded.decayProbability,
          prediction: seeded.prediction,
          decayed: seeded.decayed,
          outcome: seeded.outcome,
          sealedAtIso: seeded.sealedAtIso,
          openedAtIso: seeded.openedAtIso,
        });
        sourceBox = committed.record;
        initializedDirectly = true;
        ctx.saveStore.save();
      }

      presentation = buildManyWorldsPresentation(sourceBox);
      const [bA, bB] = presentation.branches;

      // Restore prior Ch 02 progress ONLY if it belongs to this exact sourceBoxId.
      const prevCh2 = saved.ch2;
      if (prevCh2.sourceBoxId === sourceBox.boxId) {
        branchRevealed = prevCh2.branchRevealed;
        viewedBranches = [...prevCh2.viewedBranches];
        completedReflection = prevCh2.completedReflection;
        boxOpened = branchRevealed;
        activePerspective = branchRevealed ? prevCh2.activePerspective : 'hub';
        revealProgress = branchRevealed ? 1 : 0;
        revealTarget = branchRevealed ? 1 : 0;
        vizStage = 0;
      } else {
        boxOpened = false;
        branchRevealed = false;
        viewedBranches = [];
        completedReflection = false;
        activePerspective = 'hub';
        revealProgress = 0;
        revealTarget = 0;
        vizStage = 0;
        persistCh2();
      }

      const q = ctx.getEffectiveQuality();
      ctx.scene.background = new THREE.Color('#191715');
      ctx.scene.fog = new THREE.FogExp2('#1c1917', 0.032);

      // Shared PBR & procedural Ch 02 textures.
      const parquet = createParquetTextureSet([3, 3]);
      const walnut = createWalnutTextureSet(512, 512, [2, 2], 1935);
      const plaster = createPlasterWallTextureSet('#685949', [2, 1]);
      const brass = createBrushedBrassTextureSet();
      textureSets.push(parquet, walnut, plaster, brass);

      const morningGlass = createCh2MorningGlassTexture();
      const slateDuskGlass = createCh2SlateDuskGlassTexture();
      chalkTexHub = createCh2ChalkboardTexture('hub');
      chalkTexA = createCh2ChalkboardTexture('A');
      chalkTexB = createCh2ChalkboardTexture('B');
      const clockDialTex = createClockDialTexture();
      const paperTex = createParchmentTexture(256);
      const geigerTex = createGeigerScaleTexture();
      const swTex = createStopwatchDialTexture();
      const durDialTex = createCh1DurationDialTexture();
      const shadowTex = createContactShadowTexture();
      const dustTex = createDustMoteTexture();
      const folioTex = createCh2FolioTexture();
      const ledgerTexA = createCh2BranchLedgerTexture('alive', sourceBox.boxId, sourceBox.durationSec, sourceBox.halfLifeSec, `|α|² ${fmtPct(bA.weight)}`);
      const ledgerTexB = createCh2BranchLedgerTexture('dead', sourceBox.boxId, sourceBox.durationSec, sourceBox.halfLifeSec, `|β|² ${fmtPct(bB.weight)}`);
      const signTexA = createCh2ThresholdSignTexture('BRANCH A · ALIVE', `|α|² = ${fmtPct(bA.weight)} · Click to Replay`, 'a');
      const signTexB = createCh2ThresholdSignTexture('BRANCH B · DECAYED', `|β|² = ${fmtPct(bB.weight)} · Click to Replay`, 'b');

      catTexSealed = createWoodcutCatPlateTexture('sealed');
      catTexAlive = createWoodcutCatPlateTexture('alive');
      catTexDead = createWoodcutCatPlateTexture('dead');

      standaloneTextures.push(
        morningGlass,
        slateDuskGlass,
        chalkTexHub,
        chalkTexA,
        chalkTexB,
        clockDialTex,
        paperTex,
        geigerTex,
        swTex,
        durDialTex,
        shadowTex,
        dustTex,
        folioTex,
        ledgerTexA,
        ledgerTexB,
        signTexA,
        signTexB,
        catTexSealed,
        catTexAlive,
        catTexDead,
      );

      // Single scene-wide shadow-casting light + balanced hemisphere fill (1 shadow map total!).
      hemiLight = new THREE.HemisphereLight('#d4d8dc', '#4c3e30', 0.86);
      root.add(hemiLight);

      overheadShadowLight = new THREE.DirectionalLight('#f4e6d0', 0.96);
      overheadShadowLight.position.set(1.2, 5.2, 4.4);
      overheadShadowLight.castShadow = q !== 'low';
      overheadShadowLight.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
      overheadShadowLight.shadow.camera.near = 1;
      overheadShadowLight.shadow.camera.far = 16;
      overheadShadowLight.shadow.camera.left = -6;
      overheadShadowLight.shadow.camera.right = 6;
      overheadShadowLight.shadow.camera.top = 5;
      overheadShadowLight.shadow.camera.bottom = -4;
      overheadShadowLight.shadow.bias = -0.0008;
      root.add(overheadShadowLight);

      // Build paired architecturally consistent studies.
      roomA = buildBranchStudy(
        'A',
        'alive',
        {
          parquet,
          walnut,
          plaster,
          brass,
          windowTex: morningGlass,
          chalkTex: chalkTexA,
          clockDialTex,
          paperTex,
          geigerTex,
          swTex,
          durDialTex,
          ledgerTex: ledgerTexA,
          shadowTex,
          signTex: signTexA,
        },
        false,
      );
      root.add(roomA.group);

      roomB = buildBranchStudy(
        'B',
        'dead',
        {
          parquet,
          walnut,
          plaster,
          brass,
          windowTex: slateDuskGlass,
          chalkTex: chalkTexB,
          clockDialTex,
          paperTex,
          geigerTex,
          swTex,
          durDialTex,
          ledgerTex: ledgerTexB,
          shadowTex,
          signTex: signTexB,
        },
        q !== 'low',
      );
      root.add(roomB.group);

      // Pre-reveal desk folio prompting "Inspect Quantum State".
      folioInteractGroup = new THREE.Group();
      folioInteractGroup.position.set(-0.84, 0.794, -0.44);
      folioInteractGroup.rotation.y = 0.16;
      const folioSheet = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(0.24, 0.30)),
        trackMat(new THREE.MeshStandardMaterial({ map: folioTex, roughness: 0.84 })),
      );
      folioSheet.rotation.x = -Math.PI / 2;
      folioInteractGroup.add(folioSheet);
      root.add(folioInteractGroup);

      // Build central threshold divider & 3D branching tree.
      buildDividerAndTree(brass, dustTex, bA.weight, bB.weight);

      // Atmospheric floating dust motes across dual studio space.
      dustHandle = createDustMotes(
        140,
        {
          min: new THREE.Vector3(-4.2, 0.8, -1.8),
          max: new THREE.Vector3(4.2, 2.8, 1.8),
        },
        dustTex,
        '#e8d9c0',
      );
      root.add(dustHandle.points);

      ctx.scene.add(root);

      // Initialize mechanical angles cleanly so restored views never pop.
      const initOpen = boxOpened ? -1.82 : 0;
      const initLatch = boxOpened ? -0.68 : 0.02;
      const initRise = boxOpened ? 0.245 : 0;
      roomA.lidAngle = roomA.lidTarget = initOpen;
      roomA.latchAngle = roomA.latchTarget = initLatch;
      roomA.catRevealRise = initRise;
      roomA.lidPivot.rotation.x = initOpen;
      roomA.latchPivot.rotation.x = initLatch;
      roomB.lidAngle = roomB.lidTarget = initOpen;
      roomB.latchAngle = roomB.latchTarget = initLatch;
      roomB.catRevealRise = initRise;
      roomB.lidPivot.rotation.x = initOpen;
      roomB.latchPivot.rotation.x = initLatch;

      applyRoomVisibilityAndLayout();
      applyVizStageVisuals(0);

      // Register disjoint obj-* interactable targets (UX spec §D.9).
      // Keep obj-ch2-box-a/b BEFORE obj-ch2-box-latch so latchPivot (child of boxMesh) resolves to obj-ch2-box-latch.
      const playerRoom = getPlayerBranch() === 'A' ? roomA : roomB;
      interactables = [
        {
          id: 'obj-ch2-box-a',
          mesh: roomA.boxMesh,
          label: 'Branch A Chamber (ALIVE)',
          actionHint: 'Verify immutable Branch A outcome',
          enabled: true,
          onInteract: () => {
            if (!boxOpened) {
              handleOpenBox();
              return;
            }
            ctx?.showToast(`Branch A (${sourceBox?.boxId}): undecayed atom · ALIVE plate.`, 'info');
          },
        },
        {
          id: 'obj-ch2-box-b',
          mesh: roomB.boxMesh,
          label: 'Branch B Chamber (DECAYED)',
          actionHint: 'Verify immutable Branch B outcome',
          enabled: true,
          onInteract: () => {
            if (!boxOpened) {
              handleOpenBox();
              return;
            }
            ctx?.showToast(`Branch B (${sourceBox?.boxId}): decayed atom · DECAYED plate.`, 'warm');
          },
        },
        {
          id: 'obj-ch2-box-latch',
          mesh: playerRoom.latchPivot,
          label: 'Sealed Box Latch',
          actionHint: 'Unlatch box to witness your recorded moment',
          enabled: !boxOpened,
          stationId: 'ch2-box',
          onInteract: () => handleOpenBox(),
        },
        {
          id: 'obj-ch2-quantum-folio',
          mesh: folioInteractGroup,
          label: 'Inspect Quantum State Folio',
          actionHint: 'Reveal Everett relative-state dual-branch comparison',
          enabled: boxOpened && !branchRevealed,
          stationId: 'ch2-study',
          onInteract: () => handleRevealBranches(),
        },
        {
          id: 'obj-ch2-branch-tree',
          mesh: branchTreeGroup!,
          label: 'Branching Tree · 1. Branching',
          actionHint: 'Advance to next visualization stage (1–6)',
          enabled: branchRevealed && activePerspective === 'hub',
          stationId: 'ch2-tree',
          onInteract: () => setVizStage((vizStage + 1) % 6),
        },
        {
          id: 'obj-ch2-portal-a',
          mesh: roomA.portalMesh,
          label: 'Branch A Educational Replay (Alive)',
          actionHint: 'Step into Branch A — remembers only ALIVE',
          enabled: branchRevealed,
          stationId: 'ch2-branch-a',
          onInteract: () => enterPerspective('A'),
        },
        {
          id: 'obj-ch2-portal-b',
          mesh: roomB.portalMesh,
          label: 'Branch B Educational Replay (Dead)',
          actionHint: 'Step into Branch B — remembers only DECAYED',
          enabled: branchRevealed,
          stationId: 'ch2-branch-b',
          onInteract: () => enterPerspective('B'),
        },
        {
          id: 'obj-ch2-notebook-a',
          mesh: roomA.ledgerMesh,
          label: 'Branch A Ledger (ALIVE)',
          actionHint: 'Inspect isolated Branch A observation record',
          enabled: true,
          stationId: 'ch2-branch-a',
          onInteract: () => {
            ctx?.showToast('Branch A Ledger reads ONLY: ALIVE — no memory of any other outcome.', 'info');
          },
        },
        {
          id: 'obj-ch2-notebook-b',
          mesh: roomB.ledgerMesh,
          label: 'Branch B Ledger (DECAYED)',
          actionHint: 'Inspect isolated Branch B observation record',
          enabled: true,
          stationId: 'ch2-branch-b',
          onInteract: () => {
            ctx?.showToast('Branch B Ledger reads ONLY: DECAYED — no memory of any other outcome.', 'warm');
          },
        },
        {
          id: 'obj-ch2-chalkboard-a',
          mesh: roomA.chalkboardMesh,
          label: 'Everett Relative-State Board',
          actionHint: 'Read relative-state equation',
          enabled: true,
          onInteract: () => {
            ctx?.showToast('iℏ ∂/∂t |Ψ⟩ = Ĥ |Ψ⟩ · Interpretation — not experimentally confirmed.', 'warm');
          },
        },
        {
          id: 'obj-ch2-chalkboard-b',
          mesh: roomB.chalkboardMesh,
          label: 'Everett Relative-State Board',
          actionHint: 'Read relative-state equation',
          enabled: true,
          onInteract: () => {
            ctx?.showToast('⟨E_A | E_B⟩ ≈ 0 · Decoherence suppresses interference between branches.', 'info');
          },
        },
      ];

      syncInteractables();
      renderQuickControls();
      pushNotebook();

      // Set camera pose & bounds based on restored state.
      ctx.controller.setBounds(getRoomBoundsForPerspective());
      if (branchRevealed && activePerspective === 'A') {
        lastStationSynced = 'ch2-branch-a';
        ctx.controller.setCameraPose([-SPLIT_OFFSET_X - 0.16, 1.50, 1.24], { lookAt: [-SPLIT_OFFSET_X + 0.18, 0.96, -0.80] }, true);
      } else if (branchRevealed && activePerspective === 'B') {
        lastStationSynced = 'ch2-branch-b';
        ctx.controller.setCameraPose([SPLIT_OFFSET_X - 0.16, 1.50, 1.24], { lookAt: [SPLIT_OFFSET_X + 0.18, 0.96, -0.80] }, true);
      } else if (branchRevealed) {
        lastStationSynced = 'ch2-split';
        const splitCam = getSplitCameraPose();
        ctx.controller.setCameraPose(splitCam.pos, { lookAt: splitCam.look }, true);
      } else {
        lastStationSynced = 'ch2-study';
        ctx.controller.setCameraPose(STUDY_SPAWN_POS, { lookAt: STUDY_SPAWN_LOOK }, true);
      }

      ctx.audio.setAmbience('study-rain');
      ctx.audio.setClockRate(1.0);
      ctx.narration.trigger('ch2.enter');
      if (initializedDirectly) {
        ctx.narration.enqueue({
          id: 'ch2.enter_direct',
          chapterId: 'ch2',
          trigger: 'Mount Ch 02 directly before completing Ch 01',
          speaker: 'Observer (Everett Framing)',
          text: 'No earlier box was logged yet, so I have prepared a seeded sealed box for this exact moment. Unlatch it to record your outcome before examining the relative-state description.',
          priority: 'normal',
          dedupScope: 'chapter',
          epistemicTag: 'educational-visualization',
        });
        ctx.showToast(`Initialized deterministic seeded box (${sourceBox.boxId}) for direct entry.`, 'info');
      }
    },

    update(dt: number, elapsed: number): void {
      if (!ctx || !roomA || !roomB) return;
      const q = ctx.getEffectiveQuality();
      const reduced = ctx.getSettings().reducedMotion;

      // Sync Seated Mode station switching cleanly into perspective transitions.
      const stId = ctx.controller.getActiveStationId();
      if (stId && stId !== lastStationSynced) {
        lastStationSynced = stId;
        if (stId === 'ch2-branch-a' && branchRevealed && activePerspective !== 'A') {
          enterPerspective('A');
        } else if (stId === 'ch2-branch-b' && branchRevealed && activePerspective !== 'B') {
          enterPerspective('B');
        } else if ((stId === 'ch2-split' || stId === 'ch2-tree') && branchRevealed && activePerspective !== 'hub') {
          enterPerspective('hub');
        }
      }

      // Smooth architectural room parting animation (0 -> 1 over ~1.4s, instant if reduced motion).
      if (branchRevealed && activePerspective === 'hub' && Math.abs(revealProgress - revealTarget) > 0.001) {
        const rate = reduced ? 1 : Math.min(1, dt * 1.45);
        revealProgress = THREE.MathUtils.lerp(revealProgress, revealTarget, rate);
        if (Math.abs(revealProgress - revealTarget) < 0.004) revealProgress = revealTarget;
        roomA.group.position.x = -SPLIT_OFFSET_X * revealProgress;
        roomB.group.position.x = SPLIT_OFFSET_X * revealProgress;
        roomA.innerWall.visible = revealProgress < 0.08;
        roomB.innerWall.visible = revealProgress < 0.08;
        roomA.portalMesh.visible = revealProgress > 0.35;
        roomB.portalMesh.visible = revealProgress > 0.35;
        if (dividerGroup) {
          dividerGroup.visible = revealProgress > 0.08;
          dividerGroup.scale.setScalar(0.35 + 0.65 * revealProgress);
        }
        if (branchTreeGroup) {
          branchTreeGroup.visible = revealProgress > 0.25;
          branchTreeGroup.scale.setScalar(Math.max(0.01, (revealProgress - 0.25) / 0.75));
        }
      }

      // Update clocks, atoms, lids, latches, symbolic cat risers, and Branch B rain.
      const animRate = reduced ? 1 : Math.min(1, dt * 7.2);
      for (const r of [roomA, roomB]) {
        if (!r.group.visible) continue;
        r.clock.update(elapsed, 1.0);

        r.lidAngle = THREE.MathUtils.lerp(r.lidAngle, r.lidTarget, animRate);
        r.latchAngle = THREE.MathUtils.lerp(r.latchAngle, r.latchTarget, animRate);
        r.lidPivot.rotation.x = r.lidAngle;
        r.latchPivot.rotation.x = r.latchAngle;

        const targetRise = boxOpened && Math.abs(r.lidAngle) > 0.7 ? 0.245 : 0;
        r.catRevealRise = THREE.MathUtils.lerp(r.catRevealRise, targetRise, reduced ? 1 : Math.min(1, dt * 6.0));
        r.catTokenGroup.position.set(CAT_BOX_LOCAL.x, CAT_BOX_LOCAL.y + r.catRevealRise, CAT_BOX_LOCAL.z);
        const showStem = r.catRevealRise > 0.008;
        r.catRiserStem.visible = showStem;
        if (showStem) {
          r.catRiserStem.scale.y = Math.max(0.01, r.catRevealRise);
          r.catRiserStem.position.y = -r.catRevealRise / 2;
        }

        const speed = r.outcome === 'alive' ? 1.15 : 0.18;
        r.atomShells.forEach((ring, i) => {
          ring.rotation.x += dt * speed * (0.6 + i * 0.22);
          ring.rotation.y += dt * speed * (0.42 + i * 0.26);
        });
        r.atomCoreMat.emissiveIntensity =
          r.outcome === 'alive'
            ? 0.58 + (reduced ? 0 : Math.sin(elapsed * 2.6) * 0.14)
            : 0.10;

        const openFrac = Math.max(0, Math.min(1, Math.abs(r.lidAngle) / 1.82));
        r.boxInnerLight.intensity = 0.42 * openFrac;

        if (r.rainLines) {
          r.rainLines.visible = q !== 'low';
          if (q !== 'low') {
            const arr = r.rainLines.geometry.attributes.position.array as Float32Array;
            const halfH = 0.94;
            for (let i = 0; i < r.rainSpeeds.length; i += 1) {
              const o = i * 6;
              const dy = r.rainSpeeds[i] * dt;
              const len = arr[o + 1] - arr[o + 4];
              arr[o + 1] -= dy;
              arr[o + 4] -= dy;
              if (arr[o + 1] < -halfH) {
                const resetY = halfH + len * 0.35;
                arr[o + 1] = resetY;
                arr[o + 4] = resetY - len;
              }
            }
            r.rainLines.geometry.attributes.position.needsUpdate = true;
          }
        }
      }

      if (branchTreeGroup?.visible) {
        applyVizStageVisuals(elapsed);
      }
      dustHandle?.update(elapsed, ctx.graphics.getDustParticleScale());
    },

    getStations(): StationDefinition[] {
      return getStations();
    },

    getInteractiveObjects(): Interactable[] {
      return interactables;
    },

    getRoomBounds(): RoomBounds {
      return getRoomBoundsForPerspective();
    },

    getPhysicsSnapshot(): Record<string, unknown> {
      const [bA, bB] = presentation?.branches ?? [null, null];
      return {
        sourceBoxId: sourceBox?.boxId ?? null,
        initializedDirectly,
        outcome: sourceBox?.outcome ?? null,
        halfLifeSec: sourceBox?.halfLifeSec ?? null,
        durationSec: sourceBox?.durationSec ?? null,
        decayProbability: sourceBox?.decayProbability ?? null,
        weightAlive: bA?.weight ?? null,
        weightDead: bB?.weight ?? null,
        boxOpened,
        branchRevealed,
        revealProgress: Math.round(revealProgress * 1000) / 1000,
        vizStage,
        vizStageLabel: VIZ_STAGES[vizStage].title,
        activePerspective,
        viewedBranches: [...viewedBranches],
        completedReflection,
        crossBranchCommunicationAllowed: false,
        endingQuestion: CH2_ENDING_QUESTION,
      };
    },

    setDebugState(patch: Record<string, unknown>): void {
      if (patch.openBox === true && !boxOpened) {
        handleOpenBox();
      }
      if (patch.revealBranches === true) {
        handleRevealBranches(Boolean(patch.instant));
      }
      if (typeof patch.vizStage === 'number') {
        setVizStage(patch.vizStage);
      }
      if (patch.perspective === 'hub' || patch.perspective === 'A' || patch.perspective === 'B') {
        if (!branchRevealed) {
          handleRevealBranches(true);
        }
        enterPerspective(patch.perspective, true);
      }
      if (patch.triggerReflection === true) {
        triggerEndingReflection();
      }
    },

    dispose(): void {
      if (controlsRoot) {
        controlsRoot.textContent = '';
        controlsRoot = null;
      }
      if (root) {
        ctx?.scene.remove(root);
        disposeObjectTree(root);
        root = null;
      }
      for (const g of sharedGeometries) g.dispose();
      sharedGeometries = [];
      for (const m of sharedMaterials) m.dispose();
      sharedMaterials = [];
      for (const set of textureSets) set.dispose();
      textureSets = [];
      for (const tex of standaloneTextures) tex.dispose();
      standaloneTextures = [];

      roomA = null;
      roomB = null;
      dividerGroup = null;
      branchTreeGroup = null;
      treeEntangleRings = [];
      treeInterferenceArcs = [];
      treeObserverNodeA = null;
      treeObserverNodeB = null;
      treeWeightOrbA = null;
      treeWeightOrbB = null;
      treeBranchMatA = null;
      treeBranchMatB = null;
      treeStemMat = null;
      treeDecoherePoints = null;
      treeDecohereBase = null;
      treeWeightRingA = null;
      treeWeightRingB = null;
      folioInteractGroup = null;
      dustHandle = null;
      hemiLight = null;
      overheadShadowLight = null;
      catTexSealed = null;
      catTexAlive = null;
      catTexDead = null;
      chalkTexHub = null;
      chalkTexA = null;
      chalkTexB = null;
      interactables = [];
      sourceBox = null;
      presentation = null;
      ctx = null;
    },
  };
}
