// Center-reticle AND pointer/tap raycasting interaction manager with tasteful warm
// specular hover highlight (zero neon outlines) and lightweight animation scheduler.

import * as THREE from 'three';
import type { InteractPayload, Interactable, InteractionManagerApi } from './types';

interface SavedEmissive {
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  emissive: THREE.Color;
  emissiveIntensity: number;
}

interface ActiveTween {
  elapsed: number;
  duration: number;
  onUpdate: (eased: number) => void;
  onComplete?: () => void;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export interface InteractionManagerOptions {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLCanvasElement;
  isSeatedMode: () => boolean;
  isPointerLocked: () => boolean;
  wasLastGestureDrag: () => boolean;
  onHoverChange?: (interactable: Interactable | null) => void;
  onDisabledInteract?: (interactable: Interactable) => void;
  onFirstInteractGesture?: () => void;
}

export function createInteractionManager(
  options: InteractionManagerOptions,
): InteractionManagerApi & {
  animate(durationSec: number, onUpdate: (eased: number) => void, onComplete?: () => void): void;
  clearHover(): void;
} {
  const { camera, domElement } = options;
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2(0, 0);
  const hasPointerPos = { value: false };

  let interactables: Interactable[] = [];
  let hovered: Interactable | null = null;
  let savedHighlights: SavedEmissive[] = [];
  const tweens: ActiveTween[] = [];
  const tmpVec = new THREE.Vector3();

  const restoreHighlights = (): void => {
    for (const saved of savedHighlights) {
      saved.material.emissive.copy(saved.emissive);
      saved.material.emissiveIntensity = saved.emissiveIntensity;
    }
    savedHighlights = [];
  };

  const applyWarmHighlight = (item: Interactable): void => {
    restoreHighlights();
    const targets = item.highlightTarget
      ? Array.isArray(item.highlightTarget)
        ? item.highlightTarget
        : [item.highlightTarget]
      : [item.mesh];

    const seen = new Set<THREE.Material>();
    for (const target of targets) {
      target.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of mats) {
          if (seen.has(mat)) continue;
          if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
            seen.add(mat);
            savedHighlights.push({
              material: mat,
              emissive: mat.emissive.clone(),
              emissiveIntensity: mat.emissiveIntensity,
            });
            // Subtle warm tungsten specular kiss — never neon or garish.
            mat.emissive.lerp(new THREE.Color('#c89c52'), 0.48);
            mat.emissiveIntensity = Math.min(0.42, Math.max(0.14, mat.emissiveIntensity + 0.14));
          }
        }
      });
    }
  };

  const setHovered = (next: Interactable | null): void => {
    if (hovered?.id === next?.id) return;
    hovered = next;
    if (hovered && hovered.enabled) {
      applyWarmHighlight(hovered);
      domElement.classList.add('is-hovering');
    } else {
      restoreHighlights();
      domElement.classList.remove('is-hovering');
    }
    options.onHoverChange?.(hovered);
  };

  const pickAtNdc = (ndcX: number, ndcY: number): { item: Interactable; point: THREE.Vector3 } | null => {
    if (interactables.length === 0) return null;
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);

    const meshToItem = new Map<THREE.Object3D, Interactable>();
    const roots: THREE.Object3D[] = [];
    for (const item of interactables) {
      roots.push(item.mesh);
      item.mesh.traverse((child) => {
        meshToItem.set(child, item);
      });
    }

    const hits = raycaster.intersectObjects(roots, true);
    const seated = options.isSeatedMode();

    for (const hit of hits) {
      const item = meshToItem.get(hit.object);
      if (!item) continue;
      const maxDist = seated ? 9.5 : (item.maxDistance ?? 4.6);
      const dist = hit.point.distanceTo(camera.getWorldPosition(tmpVec));
      if (dist <= maxDist) {
        return { item, point: hit.point };
      }
    }
    return null;
  };

  const updatePointerNdc = (clientX: number, clientY: number): void => {
    const rect = domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    hasPointerPos.value = true;
  };

  const handlePointerMove = (e: PointerEvent): void => {
    if (options.isPointerLocked()) return;
    updatePointerNdc(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    options.onFirstInteractGesture?.();
    if (options.wasLastGestureDrag()) return;

    const locked = options.isPointerLocked();
    if (!locked) {
      updatePointerNdc(e.clientX, e.clientY);
    }
    const pick = locked ? pickAtNdc(0, 0) : pickAtNdc(pointerNdc.x, pointerNdc.y);
    if (!pick) return;
    if (!pick.item.enabled) {
      options.onDisabledInteract?.(pick.item);
      return;
    }
    pick.item.onInteract({
      source: e.pointerType === 'touch' ? 'touch' : locked ? 'reticle' : 'pointer',
      worldPoint: pick.point,
    });
  };

  const handleKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLElement) {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.target.closest('dialog[open]')) return;
    }
    if (e.code === 'KeyE') {
      if (hovered) {
        e.preventDefault();
        if (hovered.enabled) {
          hovered.onInteract({ source: 'keyboard' });
        } else {
          options.onDisabledInteract?.(hovered);
        }
      }
    }
  };

  domElement.addEventListener('pointermove', handlePointerMove);
  domElement.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('keydown', handleKeyDown);

  return {
    setInteractables(items: Interactable[]): void {
      restoreHighlights();
      hovered = null;
      interactables = [...items];
      domElement.classList.remove('is-hovering');
      options.onHoverChange?.(null);
    },

    getHovered(): Interactable | null {
      return hovered;
    },

    triggerHovered(): boolean {
      if (!hovered) return false;
      if (!hovered.enabled) {
        options.onDisabledInteract?.(hovered);
        return false;
      }
      hovered.onInteract({ source: 'reticle' });
      return true;
    },

    triggerById(id: string, source: InteractPayload['source'] = 'debug'): { ok: boolean; reason?: string } {
      const item = interactables.find((it) => it.id === id);
      if (!item) return { ok: false, reason: `Interactable '${id}' not found` };
      if (!item.enabled) {
        return { ok: false, reason: item.disabledHint ?? `Interactable '${id}' is currently disabled` };
      }
      item.onInteract({ source });
      return { ok: true };
    },

    list(): Interactable[] {
      return [...interactables];
    },

    animate(durationSec: number, onUpdate: (eased: number) => void, onComplete?: () => void): void {
      if (durationSec <= 0.001) {
        onUpdate(1);
        onComplete?.();
        return;
      }
      tweens.push({ elapsed: 0, duration: durationSec, onUpdate, onComplete });
    },

    clearHover(): void {
      setHovered(null);
    },

    update(dt: number): void {
      const clampedDt = Math.min(0.05, Math.max(0, dt));

      // Step active spring/cubic animations.
      for (let i = tweens.length - 1; i >= 0; i -= 1) {
        const tw = tweens[i];
        tw.elapsed += clampedDt;
        const rawT = Math.min(1, tw.elapsed / tw.duration);
        tw.onUpdate(easeOutCubic(rawT));
        if (rawT >= 1) {
          tweens.splice(i, 1);
          tw.onComplete?.();
        }
      }

      if (interactables.length === 0) {
        setHovered(null);
        return;
      }

      const pick = options.isPointerLocked()
        ? pickAtNdc(0, 0)
        : hasPointerPos.value
          ? pickAtNdc(pointerNdc.x, pointerNdc.y)
          : null;

      setHovered(pick ? pick.item : null);
    },

    dispose(): void {
      restoreHighlights();
      tweens.length = 0;
      interactables = [];
      domElement.removeEventListener('pointermove', handlePointerMove);
      domElement.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('keydown', handleKeyDown);
      domElement.classList.remove('is-hovering');
    },
  };
}
