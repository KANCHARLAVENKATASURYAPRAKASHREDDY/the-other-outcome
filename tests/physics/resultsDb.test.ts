import { describe, it, expect } from 'vitest';
import {
  FALLBACK_CH1_BOX_ID,
  FALLBACK_CH1_SEED,
  SAVE_SCHEMA_VERSION,
  createDefaultSaveState,
  createResultsDb,
  ensureCh1SealedBox,
} from '../../src/physics/resultsDb';
import { commitSealedBox } from '../../src/physics/decay';
import {
  CH2_ENDING_QUESTION,
  COMPARISON_ROWS,
  EPISTEMIC_LABELS,
  buildManyWorldsPresentation,
} from '../../src/physics/interpretations';
import { getReferencesForChapter } from '../../src/physics/references';
import { createSaveStore, type StorageLike } from '../../src/core/saveStore';
import { DIALOGUE_EVENTS } from '../../src/core/dialogueSystem';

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

describe('resultsDb.ts, saveStore.ts, interpretations.ts, references.ts & dialogueSystem.ts', () => {
  it('initializes clean schema v1 defaults and handles corrupted JSON safely', () => {
    const defaults = createDefaultSaveState();
    expect(defaults.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(defaults.ch1.activeSealedBox).toBeNull();
    expect(defaults.ch1.trials).toEqual([]);
    expect(defaults.ch3.trials).toEqual([]);
    expect(defaults.ch4.completedScenarios).toEqual([]);
    expect(defaults.settings.graphicsPreset).toBe('auto');

    const db = createResultsDb();
    const migrated = db.importJson('{not valid json');
    expect(migrated.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(migrated.ch1.activeSealedBox).toBeNull();
  });

  it('enforces immutable Ch 01 sealed-box reopening determinism and records Ch 03/04 ledgers', () => {
    const db = createResultsDb();
    const committed = commitSealedBox({
      seed: 1935,
      durationSec: 60,
      halfLifeSec: 60,
      prediction: 'alive',
    });

    const first = db.recordCh1BoxOpen({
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
    expect(first.wasAlreadyOpen).toBe(false);
    expect(first.record.openedCount).toBe(1);

    // Attempt to overwrite the SAME boxId with a conflicting outcome — MUST remain unchanged.
    const conflicting = db.recordCh1BoxOpen({
      boxId: committed.boxId,
      seed: 999,
      halfLifeSec: 60,
      durationSec: 180,
      decayProbability: 0.875,
      prediction: 'dead',
      decayed: true,
      outcome: 'dead',
      sealedAtIso: committed.sealedAtIso,
      openedAtIso: committed.openedAtIso,
    });
    expect(conflicting.wasAlreadyOpen).toBe(true);
    expect(conflicting.record.outcome).toBe(committed.outcome);
    expect(conflicting.record.seed).toBe(1935);
    expect(conflicting.record.openedCount).toBe(2);

    const reopened = db.reopenCh1Box();
    expect(reopened!.outcome).toBe(committed.outcome);
    expect(reopened!.openedCount).toBe(3);

    // Ch 03 trial ledger & Ch 04 snapshot ledger.
    db.recordCh3Trial({
      trialId: 'c3-1',
      timestampIso: new Date().toISOString(),
      preparedThetaRad: Math.PI / 2,
      preparedPhiRad: 0,
      basis: 'Z',
      gammaRad: 0,
      probPlus: 0.5,
      probMinus: 0.5,
      outcomeIndex: 0,
      outcomeLabel: '0',
      isRepeatSameBasis: false,
      previousTrialId: null,
      seed: 1927,
    });
    db.saveCh4ScenarioSnapshot({
      scenarioId: 'D',
      slitLeftOpen: true,
      slitRightOpen: true,
      detectorConnected: true,
      monitorOn: false,
      distinguishabilityD: 1,
      visibilityV: 0,
      emissionRate: 50,
      totalHits: 120,
      leftSlitRecorded: 58,
      rightSlitRecorded: 62,
      binCounts: new Array<number>(256).fill(0),
      recordedWithoutWatchingConfirmed: true,
      watchingWithoutDetectionConfirmed: false,
      updatedAtIso: new Date().toISOString(),
    });

    const summary = db.getSummary();
    expect(summary.ch1Outcome).toBe(committed.outcome);
    expect(summary.ch1TrialsCount).toBe(1);
    expect(summary.ch3TrialsCount).toBe(1);
    expect(summary.ch4CompletedScenarios).toEqual(['D']);
    expect(summary.ch4TotalElectrons).toBe(120);
  });

  it('creates deterministic fallback Ch 01 box when entering Ch 02 or Ch 03 directly', () => {
    const db = createResultsDb();
    const first = ensureCh1SealedBox(db);
    expect(first.initializedFallback).toBe(true);
    expect(first.box.boxId).toBe(FALLBACK_CH1_BOX_ID);
    expect(first.box.seed).toBe(FALLBACK_CH1_SEED);

    const second = ensureCh1SealedBox(db);
    expect(second.initializedFallback).toBe(false);
    expect(second.box.boxId).toBe(first.box.boxId);
    expect(second.box.outcome).toBe(first.box.outcome);
  });

  it('roundtrips immutable state cleanly through SaveStore reload and preserves settings on reset', () => {
    const storage = createMemoryStorage();
    const storeA = createSaveStore({ storage });
    expect(storeA.isMemoryOnly()).toBe(false);

    const dbA = storeA.getDb();
    dbA.updateSettings({ narrationRate: 1.25, graphicsPreset: 'high' });
    const box = ensureCh1SealedBox(dbA).box;
    dbA.markCh2BranchViewed('A');
    storeA.save();

    // Simulate full browser reload with a brand-new SaveStore pointing at the same storage.
    const storeB = createSaveStore({ storage });
    const stateB = storeB.load();
    expect(stateB.ch1.activeSealedBox?.boxId).toBe(box.boxId);
    expect(stateB.ch1.activeSealedBox?.outcome).toBe(box.outcome);
    expect(stateB.ch2.viewedBranches).toEqual(['A']);
    expect(stateB.settings.narrationRate).toBe(1.25);
    expect(stateB.settings.graphicsPreset).toBe('high');

    const cleared = storeB.clear(true);
    expect(cleared.ch1.activeSealedBox).toBeNull();
    expect(cleared.settings.graphicsPreset).toBe('high');
  });

  it('falls back safely to memory-only mode when storage throws or is absent', () => {
    const brokenStorage: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const store = createSaveStore({ storage: brokenStorage });
    expect(store.isMemoryOnly()).toBe(true);
    store.getDb().markChapterVisited('ch1');
    expect(() => store.save()).not.toThrow();
    expect(store.getDb().getState().ui.visitedChapters).toEqual(['ch1']);
  });

  it('verifies epistemological labels, Ch 02 ending question, references (incl. Sy-Hwang Liou), and all 58 unique dialogue IDs', () => {
    expect(Object.values(EPISTEMIC_LABELS)).toEqual([
      'Experimentally Established Phenomenon',
      'Mathematical Prediction',
      'Thought Experiment',
      'Interpretation',
      'Educational Visualization',
      'Unresolved Scientific Question',
    ]);
    expect(COMPARISON_ROWS.length).toBe(7);
    expect(CH2_ENDING_QUESTION).toBe(
      'If every version of you remembers only one outcome, how could you ever know that another version exists?',
    );

    const db = createResultsDb();
    const mwi = buildManyWorldsPresentation(ensureCh1SealedBox(db).box);
    expect(mwi.crossBranchCommunicationAllowed).toBe(false);
    expect(mwi.isEducationalVisualization).toBe(true);
    expect(mwi.branches[0].weight + mwi.branches[1].weight).toBeCloseTo(1, 12);

    const ch4Refs = getReferencesForChapter('ch4');
    expect(ch4Refs.length).toBe(6);
    const bach = ch4Refs.find((r) => r.id === 'bach-2013');
    expect(bach?.authors).toContain('Liou, S.-H.');

    expect(DIALOGUE_EVENTS.length).toBe(58);
    const ids = new Set(DIALOGUE_EVENTS.map((d) => d.id));
    expect(ids.size).toBe(58);
  });

  it('syncs historical Ch 01 trials[idx].openedCount monotonically across box switches', () => {
    const db = createResultsDb();
    const b1 = commitSealedBox({ seed: 101, durationSec: 60, halfLifeSec: 60, prediction: 'alive' });
    const b2 = commitSealedBox({ seed: 202, durationSec: 60, halfLifeSec: 60, prediction: 'dead' });

    const strip = (b: typeof b1) => ({
      boxId: b.boxId,
      seed: b.seed,
      halfLifeSec: b.halfLifeSec,
      durationSec: b.durationSec,
      decayProbability: b.decayProbability,
      prediction: b.prediction,
      decayed: b.decayed,
      outcome: b.outcome,
      sealedAtIso: b.sealedAtIso,
      openedAtIso: b.openedAtIso,
    });

    db.recordCh1BoxOpen(strip(b1));
    db.reopenCh1Box(); // box1 openedCount = 2
    db.recordCh1BoxOpen(strip(b2)); // active = box2
    const r1a = db.recordCh1BoxOpen(strip(b1)); // reopen historical box1 -> 3
    expect(r1a.record.openedCount).toBe(3);
    expect(db.getState().ch1.trials[0].openedCount).toBe(3);

    db.recordCh1BoxOpen(strip(b2)); // switch away
    const r1b = db.recordCh1BoxOpen(strip(b1)); // reopen historical box1 again -> 4
    expect(r1b.record.openedCount).toBe(4);
    expect(db.getState().ch1.activeSealedBox?.openedCount).toBe(4);
    expect(db.getState().ch1.trials[0].openedCount).toBe(4);
  });

  it('sanitizes Ch 04 snapshots against NaN/negative values and preserves electrons on resetCh4Scenario', () => {
    const db = createResultsDb();
    const baseSnap = {
      scenarioId: 'B' as const,
      slitLeftOpen: true,
      slitRightOpen: true,
      detectorConnected: false,
      monitorOn: false,
      distinguishabilityD: 0,
      visibilityV: 1,
      emissionRate: 10 as const,
      totalHits: 100,
      leftSlitRecorded: 0,
      rightSlitRecorded: 0,
      binCounts: new Array<number>(256).fill(0),
      recordedWithoutWatchingConfirmed: false,
      watchingWithoutDetectionConfirmed: false,
      updatedAtIso: new Date().toISOString(),
    };

    db.saveCh4ScenarioSnapshot(baseSnap);
    expect(db.getState().ch4.totalElectronsFired).toBe(100);

    // NaN / negative counts must never poison totalElectronsFired or store negatives.
    const afterBad = db.saveCh4ScenarioSnapshot({
      ...baseSnap,
      totalHits: Number.NaN,
      leftSlitRecorded: Number.NaN,
      rightSlitRecorded: -3,
    });
    expect(Number.isFinite(afterBad.totalElectronsFired)).toBe(true);
    expect(afterBad.totalElectronsFired).toBe(100);
    expect(afterBad.scenarios.B?.leftSlitRecorded).toBe(0);
    expect(afterBad.scenarios.B?.rightSlitRecorded).toBe(0);

    const afterNeg = db.saveCh4ScenarioSnapshot({ ...baseSnap, totalHits: -5 });
    expect(afterNeg.scenarios.B?.totalHits).toBe(100);
    expect(afterNeg.totalElectronsFired).toBe(100);
    const afterSame = db.saveCh4ScenarioSnapshot({ ...baseSnap, totalHits: 100 });
    expect(afterSame.totalElectronsFired).toBe(100);

    // Explicit reset preserves cumulative totalElectronsFired so subsequent 50 hits add cleanly.
    db.resetCh4Scenario('B');
    expect(db.getState().ch4.scenarios.B?.totalHits).toBe(0);
    expect(db.getState().ch4.totalElectronsFired).toBe(100);
    db.saveCh4ScenarioSnapshot({ ...baseSnap, totalHits: 50 });
    expect(db.getState().ch4.totalElectronsFired).toBe(150);
  });

  it('rejects contradictory Ch 01 boxes, deduplicates ch1.trials, rejects empty Ch 03 records, and validates updateSettings', () => {
    const db = createResultsDb();
    const valid = commitSealedBox({ seed: 1935, durationSec: 60, halfLifeSec: 60 });

    const migrated = db.migrate({
      ch1: {
        activeSealedBox: { ...valid, decayed: true, outcome: 'alive' },
        trials: [
          valid,
          { ...valid, decayed: true, outcome: 'dead', openedCount: 99 },
          { ...valid, openedCount: 4 },
        ],
      },
      ch3: {
        trials: [{}],
        basisComparisons: [{}],
      },
      ui: { visitedChapters: ['ch1', 'ch1', 'intro'], completedChapters: ['ch1', 'ch1'] },
      globalPlayedDialogueIds: ['intro.opening', 'intro.opening'],
    });
    expect(migrated.ch1.activeSealedBox).toBeNull();
    expect(migrated.ch1.trials.length).toBe(1);
    expect(migrated.ch1.trials[0].outcome).toBe(valid.outcome);
    expect(migrated.ch1.trials[0].openedCount).toBe(4);
    expect(migrated.ch3.trials).toEqual([]);
    expect(migrated.ch3.basisComparisons).toEqual([]);
    expect(migrated.ui.visitedChapters).toEqual(['ch1', 'intro']);
    expect(migrated.ui.completedChapters).toEqual(['ch1']);
    expect(migrated.globalPlayedDialogueIds).toEqual(['intro.opening']);

    expect(() =>
      db.recordCh1BoxOpen({
        boxId: '',
        seed: 0,
        halfLifeSec: -10,
        durationSec: 60,
        decayProbability: 99,
        prediction: 'alive',
        decayed: true,
        outcome: 'alive',
        sealedAtIso: valid.sealedAtIso,
        openedAtIso: valid.openedAtIso,
      }),
    ).toThrow(RangeError);

    expect(() =>
      db.recordCh1BoxOpen({
        boxId: 'box-contradictory',
        seed: 123,
        halfLifeSec: 60,
        durationSec: 60,
        decayProbability: 0.5,
        prediction: 'alive',
        decayed: true,
        outcome: 'alive',
        sealedAtIso: valid.sealedAtIso,
        openedAtIso: valid.openedAtIso,
      }),
    ).toThrow(RangeError);

    const before = db.getState().settings;
    const after = db.updateSettings({
      graphicsPreset: 'ultra' as unknown as typeof before.graphicsPreset,
      touchControlsMode: 'floating' as unknown as typeof before.touchControlsMode,
      seatedMode: 'yes' as unknown as boolean,
      narrationRate: 1.2,
    });
    expect(after.graphicsPreset).toBe(before.graphicsPreset);
    expect(after.touchControlsMode).toBe(before.touchControlsMode);
    expect(after.seatedMode).toBe(before.seatedMode);
    expect(after.narrationRate).toBe(1.2);
  });
});
