// Smooth first-person controller with WASD/Arrows movement, AABB obstacle clamping,
// optional head-bob, Pointer Lock look + seamless click-and-drag fallback, Seated Mode
// station easing, and mobile virtual thumbstick / look-pad inputs.

import * as THREE from 'three';
import type { SettingsState } from '../physics/resultsDb';
import type {
  FirstPersonControllerApi,
  RoomBounds,
  StationDefinition,
  Vec3Tuple,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = normalizeAngle(b - a);
  return a + diff * t;
}

function lookAtToYawPitch(from: Vec3Tuple, target: Vec3Tuple): { yaw: number; pitch: number } {
  const dx = target[0] - from[0];
  const dy = target[1] - from[1];
  const dz = target[2] - from[2];
  const horiz = Math.sqrt(dx * dx + dz * dz);
  const yaw = Math.atan2(-dx, -dz);
  const pitch = clamp(Math.atan2(dy, Math.max(0.0001, horiz)), -1.25, 1.25);
  return { yaw, pitch };
}

export interface FirstPersonControllerOptions {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLCanvasElement;
  getSettings: () => SettingsState;
  onStationChange?: (station: StationDefinition | null) => void;
  onFirstInteractGesture?: () => void;
}

export function createFirstPersonController(
  options: FirstPersonControllerOptions,
): FirstPersonControllerApi & {
  setControlsLocked(locked: boolean): void;
  isPointerLocked(): boolean;
  wasLastGestureDrag(): boolean;
} {
  const { camera, domElement, getSettings } = options;
  camera.rotation.order = 'YXZ';

  let bounds: RoomBounds = {
    minX: -3.0,
    maxX: 3.0,
    minZ: -2.4,
    maxZ: 2.4,
    floorY: 0,
    eyeHeight: 1.56,
    obstacles: [],
  };

  let stations: StationDefinition[] = [];
  let activeStationIdx = -1;
  let seatedMode = getSettings().seatedMode;
  let controlsLocked = false;

  const basePos = new THREE.Vector3(0, 1.56, 2.0);
  let yaw = 0;
  let pitch = -0.14;
  let targetFov = camera.fov || 52;

  // Smooth camera transition (station easing or cinematic glide).
  let transitioning = false;
  const targetPos = new THREE.Vector3();
  let targetYaw = 0;
  let targetPitch = 0;

  // Movement & head-bob state.
  const keys = new Set<string>();
  let touchX = 0;
  let touchY = 0;
  let bobPhase = 0;
  const playerRadius = 0.28;

  // Pointer drag look fallback.
  let dragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let dragDistanceAccum = 0;
  let lastGestureWasDrag = false;

  const applyCamera = (bobOffset = 0): void => {
    camera.position.set(basePos.x, basePos.y + bobOffset, basePos.z);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  };

  const isTypingTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (target.closest('dialog[open]')) return true;
    return target.isContentEditable;
  };

  const handleKeyDown = (e: KeyboardEvent): void => {
    if (isTypingTarget(e.target)) return;
    keys.add(e.code);
  };

  const handleKeyUp = (e: KeyboardEvent): void => {
    keys.delete(e.code);
  };

  const handleBlur = (): void => {
    keys.clear();
    dragging = false;
  };

  const handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    options.onFirstInteractGesture?.();
    dragging = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    dragDistanceAccum = 0;
    lastGestureWasDrag = false;
  };

  const applyLookDelta = (dx: number, dy: number): void => {
    if (controlsLocked) return;
    const s = getSettings();
    const sens = 0.0024 * clamp(s.mouseSensitivity, 0.4, 2.0);
    const invert = s.invertLookY ? -1 : 1;
    yaw = normalizeAngle(yaw - dx * sens);
    pitch = clamp(pitch - dy * sens * invert, -1.25, 1.25);
    // Manual look cancels automatic station rotation easing.
    if (transitioning) {
      targetYaw = yaw;
      targetPitch = pitch;
    }
  };

  const handlePointerMove = (e: PointerEvent): void => {
    if (document.pointerLockElement === domElement) {
      applyLookDelta(e.movementX, e.movementY);
      return;
    }
    if (!dragging) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    dragDistanceAccum += Math.abs(dx) + Math.abs(dy);
    if (dragDistanceAccum > 6) {
      lastGestureWasDrag = true;
      applyLookDelta(dx, dy);
    }
  };

  const handlePointerUp = (): void => {
    dragging = false;
  };

  const handleWheel = (e: WheelEvent): void => {
    if (controlsLocked || seatedMode) return;
    const delta = clamp(e.deltaY * 0.015, -3, 3);
    targetFov = clamp(targetFov + delta, 38, 66);
  };

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('blur', handleBlur);
  domElement.addEventListener('pointerdown', handlePointerDown);
  window.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerUp);
  domElement.addEventListener('wheel', handleWheel, { passive: true });

  const clampToBounds = (pos: THREE.Vector3): void => {
    pos.x = clamp(pos.x, bounds.minX, bounds.maxX);
    pos.z = clamp(pos.z, bounds.minZ, bounds.maxZ);
    for (const box of bounds.obstacles) {
      const closestX = clamp(pos.x, box.min.x, box.max.x);
      const closestZ = clamp(pos.z, box.min.z, box.max.z);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < playerRadius * playerRadius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = playerRadius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Inside box center — push out along shallowest axis.
          const penLeft = Math.abs(pos.x - box.min.x);
          const penRight = Math.abs(box.max.x - pos.x);
          const penBack = Math.abs(pos.z - box.min.z);
          const penFront = Math.abs(box.max.z - pos.z);
          const minPen = Math.min(penLeft, penRight, penBack, penFront);
          if (minPen === penLeft) pos.x = box.min.x - playerRadius;
          else if (minPen === penRight) pos.x = box.max.x + playerRadius;
          else if (minPen === penBack) pos.z = box.min.z - playerRadius;
          else pos.z = box.max.z + playerRadius;
        }
      }
    }
    pos.x = clamp(pos.x, bounds.minX, bounds.maxX);
    pos.z = clamp(pos.z, bounds.minZ, bounds.maxZ);
  };

  const setPoseInternal = (
    pos: Vec3Tuple,
    target: { lookAt: Vec3Tuple } | { yaw: number; pitch: number },
    instant = false,
    fov?: number,
  ): void => {
    const resolved =
      'lookAt' in target ? lookAtToYawPitch(pos, target.lookAt) : { yaw: target.yaw, pitch: clamp(target.pitch, -1.25, 1.25) };
    if (fov !== undefined) {
      targetFov = clamp(fov, 35, 72);
    }
    if (instant || getSettings().reducedMotion) {
      basePos.set(pos[0], pos[1], pos[2]);
      yaw = resolved.yaw;
      pitch = resolved.pitch;
      if (fov !== undefined && Math.abs(camera.fov - targetFov) > 0.01) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
      transitioning = false;
      applyCamera(0);
    } else {
      targetPos.set(pos[0], pos[1], pos[2]);
      targetYaw = resolved.yaw;
      targetPitch = resolved.pitch;
      transitioning = true;
    }
  };

  const goToStation = (stationId: string, instant = false): boolean => {
    const idx = stations.findIndex((s) => s.id === stationId);
    if (idx < 0) return false;
    activeStationIdx = idx;
    const st = stations[idx];
    setPoseInternal(st.position, { lookAt: st.lookAt }, instant, st.fov);
    options.onStationChange?.(st);
    return true;
  };

  return {
    setBounds(nextBounds: RoomBounds): void {
      bounds = nextBounds;
      const minY = nextBounds.floorY + 0.3;
      const maxY = nextBounds.floorY + 3.0;
      if (!Number.isFinite(basePos.y) || basePos.y < minY || basePos.y > maxY) {
        basePos.y = nextBounds.floorY + nextBounds.eyeHeight;
      }
      clampToBounds(basePos);
      applyCamera(0);
    },

    setStations(nextStations: StationDefinition[]): void {
      stations = [...nextStations];
      activeStationIdx = stations.length > 0 ? 0 : -1;
      options.onStationChange?.(activeStationIdx >= 0 ? stations[activeStationIdx] : null);
    },

    goToStation,

    nextStation(): void {
      if (stations.length === 0) return;
      activeStationIdx = (activeStationIdx + 1) % stations.length;
      const st = stations[activeStationIdx];
      setPoseInternal(st.position, { lookAt: st.lookAt }, false, st.fov);
      options.onStationChange?.(st);
    },

    prevStation(): void {
      if (stations.length === 0) return;
      activeStationIdx = (activeStationIdx - 1 + stations.length) % stations.length;
      const st = stations[activeStationIdx];
      setPoseInternal(st.position, { lookAt: st.lookAt }, false, st.fov);
      options.onStationChange?.(st);
    },

    getActiveStationId(): string | null {
      return activeStationIdx >= 0 ? stations[activeStationIdx].id : null;
    },

    setCameraPose(
      pos: Vec3Tuple,
      target: { lookAt: Vec3Tuple } | { yaw: number; pitch: number },
      instant = false,
    ): void {
      setPoseInternal(pos, target, instant);
    },

    getCameraPose(): { position: Vec3Tuple; yaw: number; pitch: number; fov: number } {
      return {
        position: [
          Math.round(camera.position.x * 1000) / 1000,
          Math.round(camera.position.y * 1000) / 1000,
          Math.round(camera.position.z * 1000) / 1000,
        ],
        yaw: Math.round(yaw * 1000) / 1000,
        pitch: Math.round(pitch * 1000) / 1000,
        fov: Math.round(camera.fov * 10) / 10,
      };
    },

    setSeatedMode(seated: boolean): void {
      seatedMode = seated;
      if (seated && stations.length > 0) {
        const idx = activeStationIdx >= 0 ? activeStationIdx : 0;
        activeStationIdx = idx;
        const st = stations[idx];
        setPoseInternal(st.position, { lookAt: st.lookAt }, false, st.fov);
        options.onStationChange?.(st);
      }
    },

    setTouchMoveInput(x: number, y: number): void {
      touchX = clamp(x, -1, 1);
      touchY = clamp(y, -1, 1);
    },

    applyLookDelta,

    setControlsLocked(locked: boolean): void {
      controlsLocked = locked;
      if (locked) {
        keys.clear();
        dragging = false;
      }
    },

    isPointerLocked(): boolean {
      return document.pointerLockElement === domElement;
    },

    wasLastGestureDrag(): boolean {
      return lastGestureWasDrag;
    },

    update(dt: number): void {
      const clampedDt = Math.min(0.05, Math.max(0, dt));
      const s = getSettings();

      // Smooth FOV transitions.
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        const t = 1 - Math.exp(-7 * clampedDt);
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, t);
        camera.updateProjectionMatrix();
      }

      if (transitioning) {
        const speed = s.reducedMotion ? 60 : 5.2;
        const alpha = 1 - Math.exp(-speed * clampedDt);
        basePos.lerp(targetPos, alpha);
        yaw = lerpAngle(yaw, targetYaw, alpha);
        pitch = THREE.MathUtils.lerp(pitch, targetPitch, alpha);
        if (
          basePos.distanceToSquared(targetPos) < 0.0004 &&
          Math.abs(normalizeAngle(targetYaw - yaw)) < 0.004 &&
          Math.abs(targetPitch - pitch) < 0.004
        ) {
          basePos.copy(targetPos);
          yaw = targetYaw;
          pitch = targetPitch;
          transitioning = false;
        }
        applyCamera(0);
        return;
      }

      let bobOffset = 0;
      if (!controlsLocked && !seatedMode) {
        let forward = 0;
        let right = 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) right += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) right -= 1;

        forward -= touchY;
        right += touchX;

        const mag = Math.hypot(forward, right);
        if (mag > 0.01) {
          const norm = Math.min(1, mag);
          const fx = forward / mag;
          const rx = right / mag;
          const slow = keys.has('ShiftLeft') || keys.has('ShiftRight');
          const speed = (slow ? 1.15 : 2.35) * norm;

          const sinY = Math.sin(yaw);
          const cosY = Math.cos(yaw);
          // Forward vector in YXZ yaw frame: (-sinY, 0, -cosY); Right vector: (cosY, 0, -sinY)
          const moveX = (-sinY * fx + cosY * rx) * speed * clampedDt;
          const moveZ = (-cosY * fx - sinY * rx) * speed * clampedDt;

          basePos.x += moveX;
          basePos.z += moveZ;
          clampToBounds(basePos);

          if (s.headBobEnabled && !s.reducedMotion) {
            bobPhase += clampedDt * (slow ? 5.2 : 7.8) * norm;
            bobOffset = Math.sin(bobPhase) * 0.018 * norm;
          }
        }
      }

      applyCamera(bobOffset);
    },

    dispose(): void {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      domElement.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      domElement.removeEventListener('wheel', handleWheel);
    },
  };
}
