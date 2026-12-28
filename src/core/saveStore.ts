// Versioned localStorage persistence wrapper around the pure ResultsDb ledger.
// Safely falls back to in-memory storage if localStorage is unavailable, blocked, or corrupted.

import {
  createResultsDb,
  migrateSaveState,
  type ResultsDb,
  type SaveState,
} from '../physics/resultsDb';
import type { SaveStoreApi } from './types';

export const SAVE_STORAGE_KEY = 'the_other_outcome_save_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveDefaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const probeKey = `${SAVE_STORAGE_KEY}_probe`;
    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);
    return window.localStorage;
  } catch {
    return null;
  }
}

export interface SaveStoreOptions {
  storage?: StorageLike | null;
  storageKey?: string;
}

export function createSaveStore(options: SaveStoreOptions = {}): SaveStoreApi {
  const storageKey = options.storageKey ?? SAVE_STORAGE_KEY;
  const storage: StorageLike | null =
    options.storage !== undefined ? options.storage : resolveDefaultStorage();
  let memoryOnly = storage === null;

  const db: ResultsDb = createResultsDb();
  const listeners = new Set<(state: SaveState) => void>();

  const notify = (snapshot: SaveState): void => {
    for (const listener of listeners) {
      listener(snapshot);
    }
  };

  const writeRaw = (state: SaveState): void => {
    if (!storage) {
      memoryOnly = true;
      return;
    }
    try {
      storage.setItem(storageKey, JSON.stringify(state));
      memoryOnly = false;
    } catch {
      // Quota exceeded or restricted storage mode — keep working cleanly in memory.
      memoryOnly = true;
    }
  };

  const load = (): SaveState => {
    if (!storage) {
      memoryOnly = true;
      return db.getState();
    }
    try {
      const raw = storage.getItem(storageKey);
      if (!raw) {
        return db.getState();
      }
      const migrated = db.importJson(raw);
      return migrated;
    } catch {
      // Preserve live in-memory state on transient storage read failures.
      memoryOnly = true;
      return db.getState();
    }
  };

  // Load persisted state immediately on initialization (preserving immutable Ch 01 boxes across reloads).
  load();

  return {
    load,

    save(nextState?: SaveState): void {
      if (nextState) {
        const existing = db.getState();
        const sanitized = migrateSaveState(nextState);

        // Protect already-committed immutable Ch 01 records; full wipes are reserved for clear()/resetAll().
        const committedById = new Map(existing.ch1.trials.map((t) => [t.boxId, t]));
        if (existing.ch1.activeSealedBox && !committedById.has(existing.ch1.activeSealedBox.boxId)) {
          const box = existing.ch1.activeSealedBox;
          committedById.set(box.boxId, {
            ...box,
            predictionMatched: box.prediction === 'undecided' ? null : box.prediction === box.outcome,
          });
        }

        if (committedById.size > 0) {
          const mergedTrials = sanitized.ch1.trials.map((t) => {
            const committed = committedById.get(t.boxId);
            if (!committed) return t;
            return {
              ...committed,
              openedCount: Math.max(committed.openedCount, t.openedCount),
            };
          });
          const mergedIds = new Set(mergedTrials.map((t) => t.boxId));
          for (const committed of existing.ch1.trials) {
            if (!mergedIds.has(committed.boxId)) {
              mergedTrials.push(committed);
              mergedIds.add(committed.boxId);
            }
          }
          sanitized.ch1.trials = mergedTrials;

          if (sanitized.ch1.activeSealedBox) {
            const committed = committedById.get(sanitized.ch1.activeSealedBox.boxId);
            if (committed) {
              const { predictionMatched: _ignored, ...boxOnly } = committed;
              void _ignored;
              sanitized.ch1.activeSealedBox = {
                ...boxOnly,
                openedCount: Math.max(committed.openedCount, sanitized.ch1.activeSealedBox.openedCount),
              };
            }
          } else if (existing.ch1.activeSealedBox) {
            sanitized.ch1.activeSealedBox = existing.ch1.activeSealedBox;
          }
        }

        db.importJson(JSON.stringify(sanitized));
      }
      const snapshot = db.getState();
      writeRaw(snapshot);
      notify(snapshot);
    },

    flush(): void {
      writeRaw(db.getState());
    },

    getDb(): ResultsDb {
      return db;
    },

    subscribe(listener: (state: SaveState) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    isMemoryOnly(): boolean {
      return memoryOnly;
    },

    clear(preserveSettings = true): SaveState {
      const reset = db.resetAll(preserveSettings);
      if (storage) {
        try {
          if (preserveSettings) {
            storage.setItem(storageKey, JSON.stringify(reset));
          } else {
            storage.removeItem(storageKey);
          }
          memoryOnly = false;
        } catch {
          memoryOnly = true;
        }
      }
      notify(reset);
      return reset;
    },
  };
}
