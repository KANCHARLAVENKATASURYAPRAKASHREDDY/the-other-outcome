// Lazy chapter registry and lifecycle manager with smooth fade-through-dark transitions,
// automatic timer cleanup, narration clearing, and clean Three.js resource disposal.

import type { ChapterId } from '../physics/resultsDb';
import type { ChapterContext, ChapterFactory, ChapterModule } from './types';

export const CHAPTER_TITLES: Readonly<Record<ChapterId, string>> = Object.freeze({
  intro: 'The Other Outcome',
  ch1: '01 — The Unopened Box',
  ch2: '02 — The Other Outcome',
  ch3: '03 — The Moment of Measurement',
  ch4: '04 — The Disappearing Pattern',
});

export interface ChapterManagerOptions {
  buildContext: (
    scheduleTimer: (fn: () => void, ms: number) => () => void,
    launchOptions?: { openComparison?: boolean; revisitCat?: boolean },
  ) => ChapterContext;
  onBeforeMount?: (id: ChapterId, module: ChapterModule) => void;
  onChapterMounted: (id: ChapterId, module: ChapterModule) => void;
  onBeforeUnmount: (id: ChapterId) => void;
  onUnregisteredChapter: (id: ChapterId, title: string) => void;
  setCurtainActive: (active: boolean) => void;
  isReducedMotion: () => boolean;
}

export interface ChapterManager {
  register(factory: ChapterFactory): void;
  has(id: ChapterId): boolean;
  getRegisteredIds(): ChapterId[];
  goTo(
    id: ChapterId,
    opts?: { instant?: boolean; openComparison?: boolean; revisitCat?: boolean },
  ): Promise<boolean>;
  getCurrentId(): ChapterId;
  getCurrentModule(): ChapterModule | null;
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

export function createChapterManager(options: ChapterManagerOptions): ChapterManager {
  const registry = new Map<ChapterId, ChapterFactory>();
  let currentId: ChapterId = 'intro';
  let currentModule: ChapterModule | null = null;
  let pendingTimers: Array<ReturnType<typeof setTimeout>> = [];
  let pendingSleepResolvers: Array<() => void> = [];
  let switching = false;
  let disposed = false;
  let elapsedChapter = 0;

  const clearTimers = (): void => {
    for (const tid of pendingTimers) {
      window.clearTimeout(tid);
    }
    pendingTimers = [];
    const resolvers = pendingSleepResolvers;
    pendingSleepResolvers = [];
    for (const resolve of resolvers) {
      resolve();
    }
  };

  const scheduleTimer = (fn: () => void, ms: number): (() => void) => {
    if (disposed) return () => {};
    const tid = window.setTimeout(() => {
      pendingTimers = pendingTimers.filter((t) => t !== tid);
      if (!disposed) fn();
    }, Math.max(0, ms));
    pendingTimers.push(tid);
    return () => {
      window.clearTimeout(tid);
      pendingTimers = pendingTimers.filter((t) => t !== tid);
    };
  };

  const sleepTracked = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      if (disposed) {
        resolve();
        return;
      }
      const finish = () => {
        pendingSleepResolvers = pendingSleepResolvers.filter((r) => r !== finish);
        resolve();
      };
      pendingSleepResolvers.push(finish);
      const tid = window.setTimeout(() => {
        pendingTimers = pendingTimers.filter((t) => t !== tid);
        finish();
      }, Math.max(0, ms));
      pendingTimers.push(tid);
    });

  const unmountCurrent = (): void => {
    clearTimers();
    if (currentModule) {
      options.onBeforeUnmount(currentId);
      try {
        currentModule.dispose();
      } catch (err) {
        console.error(`Error disposing chapter '${currentId}':`, err);
      }
      currentModule = null;
    }
  };

  return {
    register(factory: ChapterFactory): void {
      if (disposed) return;
      registry.set(factory.id, factory);
    },

    has(id: ChapterId): boolean {
      return registry.has(id);
    },

    getRegisteredIds(): ChapterId[] {
      return [...registry.keys()];
    },

    async goTo(
      id: ChapterId,
      opts: { instant?: boolean; openComparison?: boolean; revisitCat?: boolean } = {},
    ): Promise<boolean> {
      if (disposed) return false;
      const factory = registry.get(id);
      if (!factory) {
        options.onUnregisteredChapter(id, CHAPTER_TITLES[id]);
        return false;
      }
      if (switching) return false;
      switching = true;

      try {
        const useFade = !opts.instant && !options.isReducedMotion() && currentModule !== null;
        if (useFade) {
          options.setCurtainActive(true);
          await sleepTracked(340);
          if (disposed) return false;
        }

        unmountCurrent();

        const loaded = await factory.load();
        if (disposed) return false;

        const creator = 'default' in loaded ? loaded.default : loaded.createChapter;
        const mod = creator();
        if (disposed) {
          mod.dispose();
          return false;
        }

        currentId = id;
        currentModule = mod;
        elapsedChapter = 0;

        // Apply bounds & pre-mount configuration before chapter sets its spawn pose.
        options.onBeforeMount?.(id, mod);

        const launchOptions =
          opts.openComparison !== undefined || opts.revisitCat !== undefined
            ? { openComparison: opts.openComparison, revisitCat: opts.revisitCat }
            : undefined;
        const ctx = options.buildContext(scheduleTimer, launchOptions);
        await mod.mount(ctx);

        if (disposed) {
          try {
            mod.dispose();
          } catch (err) {
            console.error(`Error disposing chapter '${id}' after unmount:`, err);
          }
          currentModule = null;
          return false;
        }

        options.onChapterMounted(id, mod);

        if (opts.openComparison) {
          ctx.openComparisonModal('matrix');
        }

        if (useFade) {
          await sleepTracked(60);
          if (disposed) return false;
          options.setCurtainActive(false);
        } else {
          options.setCurtainActive(false);
        }
        return true;
      } catch (err) {
        if (!disposed) {
          options.setCurtainActive(false);
        }
        console.error(`Failed loading chapter '${id}':`, err);
        return false;
      } finally {
        switching = false;
      }
    },

    getCurrentId(): ChapterId {
      return currentId;
    },

    getCurrentModule(): ChapterModule | null {
      return currentModule;
    },

    update(dt: number, _globalElapsed: number): void {
      if (disposed) return;
      elapsedChapter += dt;
      if (currentModule) {
        currentModule.update(dt, elapsedChapter);
      }
    },

    dispose(): void {
      disposed = true;
      unmountCurrent();
      registry.clear();
    },
  };
}
