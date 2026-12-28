import { describe, it, expect, vi } from 'vitest';
import { commitSealedBox } from '../../src/physics/decay';
import { ensureCh1SealedBox } from '../../src/physics/resultsDb';
import { createSaveStore, type StorageLike } from '../../src/core/saveStore';
import { createNarrationManager } from '../../src/core/narrationManager';
import type { DialogueEvent } from '../../src/core/types';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('saveStore.ts & narrationManager.ts regression checks', () => {
  it('prevents saveStore.save(nextState) from overwriting or erasing committed Ch 01 records', () => {
    const storage = createMemoryStorage();
    const store = createSaveStore({ storage });
    const db = store.getDb();

    const committed = commitSealedBox({
      seed: 1935,
      durationSec: 60,
      halfLifeSec: 60,
      prediction: 'alive',
    });
    db.recordCh1BoxOpen({
      boxId: committed.boxId,
      seed: committed.seed,
      halfLifeSec: committed.halfLifeSec,
      durationSec: committed.durationSec,
      decayProbability: committed.decayProbability,
      prediction: committed.prediction,
      decayed: committed.decayed,
      outcome: committed.outcome,
      sealedAtIso: committed.sealedAtIso,
      openedAtIso: committed.openedAtIso,
    });
    store.save();

    // Attempt to bypass immutability via save(nextState) with flipped outcome & seed.
    const tampered = db.getState();
    tampered.ch1.activeSealedBox = {
      ...tampered.ch1.activeSealedBox!,
      outcome: 'dead',
      decayed: true,
      seed: 99999,
    };
    tampered.ch1.trials = [
      {
        ...tampered.ch1.trials[0],
        outcome: 'dead',
        decayed: true,
        seed: 99999,
      },
    ];
    store.save(tampered);

    expect(db.getState().ch1.activeSealedBox?.outcome).toBe(committed.outcome);
    expect(db.getState().ch1.activeSealedBox?.decayed).toBe(committed.decayed);
    expect(db.getState().ch1.activeSealedBox?.seed).toBe(1935);
    expect(db.getState().ch1.trials[0].outcome).toBe(committed.outcome);

    // Attempt to erase committed active box and trials via save(nextState).
    const wiped = db.getState();
    wiped.ch1.activeSealedBox = null;
    wiped.ch1.trials = [];
    store.save(wiped);
    expect(db.getState().ch1.activeSealedBox?.boxId).toBe(committed.boxId);
    expect(db.getState().ch1.trials.length).toBe(1);

    // Explicit clear() still resets committed boxes while preserving settings.
    store.clear(true);
    expect(db.getState().ch1.activeSealedBox).toBeNull();
    expect(db.getState().ch1.trials.length).toBe(0);
  });

  it('preserves live in-memory state when storage.getItem throws transiently on load()', () => {
    let shouldThrow = false;
    const map = new Map<string, string>();
    const flakyStorage: StorageLike = {
      getItem: (k) => {
        if (shouldThrow) throw new Error('SecurityError');
        return map.get(k) ?? null;
      },
      setItem: (k, v) => {
        map.set(k, v);
      },
      removeItem: (k) => {
        map.delete(k);
      },
    };

    const store = createSaveStore({ storage: flakyStorage });
    const box = ensureCh1SealedBox(store.getDb()).box;
    store.save();
    expect(store.isMemoryOnly()).toBe(false);

    shouldThrow = true;
    const loaded = store.load();
    expect(store.isMemoryOnly()).toBe(true);
    expect(loaded.ch1.activeSealedBox?.boxId).toBe(box.boxId);
    expect(loaded.ch1.activeSealedBox?.outcome).toBe(box.outcome);
  });

  it('defers ambient preemption until ready, invokes onEnd, honors pause, and supports global/all resetDedup and proper rate clamping', () => {
    const narration = createNarrationManager();
    const ambOnEnd = vi.fn();

    const ambient: DialogueEvent = {
      id: 'test.amb',
      chapterId: 'intro',
      trigger: 't',
      speaker: 'Narrator',
      text: 'Ambient line playing peacefully in the study.',
      priority: 'ambient',
      dedupScope: 'never',
      minDurationMs: 4000,
      onEnd: ambOnEnd,
    };
    const delayedCrit: DialogueEvent = {
      id: 'test.crit',
      chapterId: 'intro',
      trigger: 't',
      speaker: 'Narrator',
      text: 'Critical opening question.',
      priority: 'critical',
      dedupScope: 'global',
      delayMs: 800,
      minDurationMs: 2500,
    };

    narration.registerBank([ambient, delayedCrit]);

    // 1. Clamp edge semantics: NaN -> 1.0, +Infinity -> 1.5, -Infinity -> 0.75.
    narration.setRate(Number.NaN);
    expect(narration.getState().rate).toBe(1.0);
    narration.setRate(Number.POSITIVE_INFINITY);
    expect(narration.getState().rate).toBe(1.5);
    narration.setRate(Number.NEGATIVE_INFINITY);
    expect(narration.getState().rate).toBe(0.75);
    narration.setRate(1.0);

    // 2. Delayed critical enqueued during ambient does NOT kill ambient at t=0.
    narration.enqueue(ambient);
    expect(narration.getState().activeEvent?.id).toBe('test.amb');
    narration.enqueue(delayedCrit);
    expect(narration.getState().activeEvent?.id).toBe('test.amb');
    expect(ambOnEnd).not.toHaveBeenCalled();

    // Advance 700ms: critical still delayed by 100ms, ambient still running.
    narration.tick(250);
    narration.tick(250);
    narration.tick(200);
    expect(narration.getState().activeEvent?.id).toBe('test.amb');
    expect(ambOnEnd).not.toHaveBeenCalled();

    // Advance 150ms: critical delay expires -> preempts ambient & calls ambient.onEnd().
    narration.tick(150);
    expect(ambOnEnd).toHaveBeenCalledTimes(1);
    expect(narration.getState().activeEvent?.id).toBe('test.crit');

    // 3. Pause blocks skipCurrent from auto-starting the next queued line.
    const nextLine: DialogueEvent = {
      id: 'test.next',
      chapterId: 'intro',
      trigger: 't',
      speaker: 'Narrator',
      text: 'Queued follow-up line.',
      priority: 'normal',
      dedupScope: 'chapter',
      minDurationMs: 2500,
    };
    narration.enqueue(nextLine);
    narration.pause();
    expect(narration.getState().status).toBe('paused');

    // Enqueueing another critical event while paused must NOT break paused state.
    const crit2: DialogueEvent = {
      ...delayedCrit,
      id: 'test.crit2',
      delayMs: 0,
    };
    narration.enqueue(crit2);
    expect(narration.getState().status).toBe('paused');

    // skipCurrent while paused finishes activeEvent without starting queued lines.
    narration.skipCurrent();
    expect(narration.getState().activeEvent).toBeNull();
    expect(narration.getState().status).toBe('idle');
    expect(narration.getState().lastEvent?.id).toBe('test.crit');

    // 4. Clear queued crit2, then verify global dedup blocks replay until resetDedup('global') / resetDedup('all').
    expect(narration.getState().queueLength).toBe(2);
    narration.clearQueue(true);
    expect(narration.trigger('test.crit', { delayMs: 0 })).toBe(false);
    narration.resetDedup('global');
    expect(narration.trigger('test.crit', { delayMs: 0 })).toBe(true);
    expect(narration.getState().activeEvent?.id).toBe('test.crit');

    narration.resetDedup('all');
    expect(narration.getState().lastEvent).toBeNull();
    narration.dispose();
  });

  it('disposes THREE.Light instances and ShaderMaterial uniform textures in disposeObjectTree', async () => {
    const THREE = await import('three');
    const { disposeObjectTree } = await import('../../src/core/roomHelpers');

    const root = new THREE.Group();
    const spot = new THREE.SpotLight('#ffd08a', 4);
    const spotDisposeSpy = vi.spyOn(spot, 'dispose');
    root.add(spot);

    const uniformTex = new THREE.Texture();
    const texDisposeSpy = vi.spyOn(uniformTex, 'dispose');
    const shaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: uniformTex },
      },
    });
    const matDisposeSpy = vi.spyOn(shaderMat, 'dispose');
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const geoDisposeSpy = vi.spyOn(geo, 'dispose');
    const mesh = new THREE.Mesh(geo, shaderMat);
    root.add(mesh);

    disposeObjectTree(root);

    expect(spotDisposeSpy).toHaveBeenCalledTimes(1);
    expect(texDisposeSpy).toHaveBeenCalledTimes(1);
    expect(matDisposeSpy).toHaveBeenCalledTimes(1);
    expect(geoDisposeSpy).toHaveBeenCalledTimes(1);
  });

  it('expedites a queued delayed narration event when re-triggered with delayMs: 0 (skipCinematic mid-flicker race)', () => {
    const narration = createNarrationManager();
    const opening: DialogueEvent = {
      id: 'intro.opening',
      chapterId: 'intro',
      trigger: 'lamp flicker',
      speaker: 'Narrator',
      text: 'Have you ever wondered whether reality exists exactly as you perceive it?',
      priority: 'critical',
      dedupScope: 'global',
      delayMs: 800,
    };
    const arrive: DialogueEvent = {
      id: 'intro.notebook_arrive',
      chapterId: 'intro',
      trigger: 'notebook settle',
      speaker: 'Narrator',
      text: 'Four notebooks lie open before me.',
      priority: 'normal',
      dedupScope: 'chapter',
    };

    narration.registerBank([opening, arrive]);

    // Simulate t = 0.45s: opening queued with delayMs: 800.
    expect(narration.trigger('intro.opening')).toBe(true);
    expect(narration.getState().activeEvent).toBeNull();
    expect(narration.getState().queueLength).toBe(1);

    // Simulate t = 0.65s: skipCinematic() triggers opening with delayMs: 0 then notebook_arrive.
    narration.tick(200);
    expect(narration.getState().activeEvent).toBeNull();
    expect(narration.trigger('intro.opening', { delayMs: 0 })).toBe(true);
    expect(narration.trigger('intro.notebook_arrive')).toBe(true);

    expect(narration.getState().activeEvent?.id).toBe('intro.opening');
    expect(narration.getState().queueLength).toBe(1);

    narration.skipCurrent();
    expect(narration.getState().activeEvent?.id).toBe('intro.notebook_arrive');
    expect(narration.getState().queueLength).toBe(0);

    // Verify same-priority expedite also preserves FIFO ordering ahead of a newer 0ms item.
    const d1: DialogueEvent = {
      id: 'same.first',
      chapterId: 'ch1',
      trigger: 't1',
      speaker: 'Narrator',
      text: 'First delayed line.',
      priority: 'normal',
      dedupScope: 'trial',
      delayMs: 600,
    };
    const d2: DialogueEvent = {
      id: 'same.second',
      chapterId: 'ch1',
      trigger: 't2',
      speaker: 'Narrator',
      text: 'Second immediate line.',
      priority: 'normal',
      dedupScope: 'trial',
    };
    narration.clearQueue(true);
    narration.registerBank([d1, d2]);
    expect(narration.trigger('same.first')).toBe(true);
    expect(narration.trigger('same.first', { delayMs: 0 })).toBe(true);
    expect(narration.trigger('same.second')).toBe(true);
    expect(narration.getState().activeEvent?.id).toBe('same.first');
    narration.skipCurrent();
    expect(narration.getState().activeEvent?.id).toBe('same.second');

    narration.dispose();
  });
});
