// Anti-overlap, scoped-dedup NarrationManager with local Web Speech API TTS,
// reliable timed word-rate subtitle fallback when voices are absent, and a safety watchdog.

import type { ResultsDb } from '../physics/resultsDb';
import type {
  DialogueEvent,
  DialoguePriority,
  NarrationManagerApi,
  NarrationSnapshot,
} from './types';

const PRIORITY_RANK: Readonly<Record<DialoguePriority, number>> = {
  ambient: 0,
  normal: 1,
  outcome: 2,
  critical: 3,
};

interface QueuedItem {
  event: DialogueEvent;
  bypassDedup: boolean;
  remainingDelayMs: number;
  enqueuedOrder: number;
}

function clamp(v: number, min: number, max: number): number {
  if (Number.isNaN(v)) return Math.max(min, Math.min(max, 1.0));
  if (v === Number.POSITIVE_INFINITY) return max;
  if (v === Number.NEGATIVE_INFINITY) return min;
  return Math.max(min, Math.min(max, v));
}

function estimateDurationMs(text: string, rate: number, minDurationMs?: number): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  // Calm documentary scientist cadence: ~145 words per minute at 1.0x.
  const baseMs = (words / (145 / 60)) * 1000;
  const adjusted = baseMs / Math.max(0.75, Math.min(1.5, rate));
  const floor = minDurationMs ?? 2400;
  return Math.max(floor, adjusted + 450);
}

function pickPreferredEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  const english = voices.filter((v) => /^en(-|_)/i.test(v.lang));
  const pool = english.length > 0 ? english : voices;
  // Prefer calm natural local voices over novelty voices.
  const preferredHints = ['natural', 'neural', 'daniel', 'arthur', 'oliver', 'libby', 'aria', 'samantha', 'karen', 'moira', 'google uk english male', 'google uk english female'];
  for (const hint of preferredHints) {
    const match = pool.find((v) => v.name.toLowerCase().includes(hint));
    if (match) return match;
  }
  const enGb = pool.find((v) => /^en-GB/i.test(v.lang));
  if (enGb) return enGb;
  const localVoice = pool.find((v) => v.localService);
  return localVoice ?? pool[0];
}

export interface NarrationManagerOptions {
  resultsDb?: ResultsDb;
  onGlobalPlayed?: (dialogueId: string) => void;
  initialMuted?: boolean;
  initialRate?: number;
  initialVolume?: number;
  initialVoiceUri?: string | null;
  initialSubtitlesEnabled?: boolean;
}

export function createNarrationManager(options: NarrationManagerOptions = {}): NarrationManagerApi {
  const synth: SpeechSynthesis | null =
    typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis
      ? window.speechSynthesis
      : null;

  const bank = new Map<string, DialogueEvent>();
  const listeners = new Set<(snapshot: NarrationSnapshot) => void>();

  // Scoped deduplication sets.
  const globalPlayed = new Set<string>(options.resultsDb?.getState().globalPlayedDialogueIds ?? []);
  const chapterPlayed = new Set<string>();
  const trialPlayed = new Set<string>();
  const lastPlayedAtMs = new Map<string, number>();

  const queue: QueuedItem[] = [];
  let orderCounter = 0;

  let status: NarrationSnapshot['status'] = 'idle';
  let mode: NarrationSnapshot['mode'] = 'timed-fallback';
  let activeEvent: DialogueEvent | null = null;
  let lastEvent: DialogueEvent | null = null;
  let activeElapsedMs = 0;
  let activeExpectedMs = 0;
  let activeWatchdogMs = 0;
  let activeUtterance: SpeechSynthesisUtterance | null = null;
  let pendingDelayMs = 0;
  let nowClockMs = 0;

  let muted = options.initialMuted ?? false;
  let rate = clamp(options.initialRate ?? 1.0, 0.75, 1.5);
  let volume = clamp(options.initialVolume ?? 0.9, 0, 1);
  let voiceUri: string | null = options.initialVoiceUri ?? null;
  let subtitlesEnabled = options.initialSubtitlesEnabled ?? true;

  let availableVoices: SpeechSynthesisVoice[] = [];
  const refreshVoices = (): void => {
    if (!synth) {
      availableVoices = [];
      return;
    }
    try {
      availableVoices = synth.getVoices();
    } catch {
      availableVoices = [];
    }
  };
  refreshVoices();

  const handleVoicesChanged = (): void => {
    refreshVoices();
    emit();
  };
  if (synth && typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', handleVoicesChanged);
  }

  const getPlayedCount = (): number => globalPlayed.size + chapterPlayed.size + trialPlayed.size;

  const getState = (): NarrationSnapshot => {
    const progress =
      activeEvent && activeExpectedMs > 0
        ? Math.max(0, Math.min(1, activeElapsedMs / activeExpectedMs))
        : 0;
    return {
      status,
      mode,
      activeEvent,
      lastEvent,
      progress,
      queueLength: queue.length,
      muted,
      rate,
      volume,
      voiceUri,
      voiceCount: availableVoices.length,
      subtitlesEnabled,
      playedIdsCount: getPlayedCount(),
    };
  };

  const emit = (): void => {
    const snap = getState();
    for (const listener of listeners) {
      listener(snap);
    }
  };

  const isDedupBlocked = (event: DialogueEvent): boolean => {
    if (event.cooldownMs && event.cooldownMs > 0) {
      const prev = lastPlayedAtMs.get(event.id);
      if (prev !== undefined && nowClockMs - prev < event.cooldownMs) {
        return true;
      }
    }
    if (event.dedupScope === 'never') return false;
    if (event.dedupScope === 'global') return globalPlayed.has(event.id);
    if (event.dedupScope === 'chapter') return chapterPlayed.has(event.id);
    return trialPlayed.has(event.id);
  };

  const markPlayed = (event: DialogueEvent): void => {
    lastPlayedAtMs.set(event.id, nowClockMs);
    if (event.dedupScope === 'global') {
      globalPlayed.add(event.id);
      options.resultsDb?.markGlobalDialoguePlayed(event.id);
      options.onGlobalPlayed?.(event.id);
    } else if (event.dedupScope === 'chapter') {
      chapterPlayed.add(event.id);
    } else if (event.dedupScope === 'trial') {
      trialPlayed.add(event.id);
    }
  };

  const cancelSpeechEngine = (): void => {
    if (activeUtterance) {
      activeUtterance.onend = null;
      activeUtterance.onerror = null;
      activeUtterance.onstart = null;
      activeUtterance = null;
    }
    if (synth) {
      try {
        synth.cancel();
      } catch {
        // Ignore browser cancel errors when idle.
      }
    }
  };

  const finishActiveEvent = (startNext = true): void => {
    const finished = activeEvent;
    cancelSpeechEngine();
    activeEvent = null;
    activeElapsedMs = 0;
    activeExpectedMs = 0;
    activeWatchdogMs = 0;
    pendingDelayMs = 0;
    status = 'idle';
    if (finished) {
      finished.onEnd?.();
    }
    if (startNext) {
      startNextIfReady();
    }
    emit();
  };

  const startEventNow = (event: DialogueEvent): void => {
    activeEvent = event;
    lastEvent = event;
    activeElapsedMs = 0;
    activeExpectedMs = estimateDurationMs(event.text, rate, event.minDurationMs);
    activeWatchdogMs = activeExpectedMs * 1.45 + 2500;
    pendingDelayMs = 0;

    markPlayed(event);
    event.onStart?.();

    const canUseWebSpeech =
      !muted &&
      volume > 0.001 &&
      synth !== null &&
      typeof SpeechSynthesisUtterance !== 'undefined' &&
      availableVoices.length > 0;

    if (canUseWebSpeech && synth) {
      mode = 'web-speech';
      status = 'speaking';
      try {
        // Always cancel any residual engine utterance to guarantee zero overlap.
        synth.cancel();
        const utterance = new SpeechSynthesisUtterance(event.text);
        utterance.rate = rate;
        utterance.volume = volume;
        const chosenVoice = voiceUri
          ? (availableVoices.find((v) => v.voiceURI === voiceUri) ?? pickPreferredEnglishVoice(availableVoices))
          : pickPreferredEnglishVoice(availableVoices);
        if (chosenVoice) {
          utterance.voice = chosenVoice;
          utterance.lang = chosenVoice.lang;
        } else {
          utterance.lang = 'en-GB';
        }
        utterance.onend = () => {
          if (activeUtterance === utterance) {
            finishActiveEvent();
          }
        };
        utterance.onerror = () => {
          // Fall back gracefully to timed subtitle pacing on synthesis error.
          if (activeUtterance === utterance) {
            activeUtterance = null;
            mode = 'timed-fallback';
            status = muted ? 'muted-subtitle' : 'speaking';
            emit();
          }
        };
        activeUtterance = utterance;
        synth.speak(utterance);
        emit();
        return;
      } catch {
        activeUtterance = null;
      }
    }

    // Headless Linux / missing voices / muted: reliable timed word-rate subtitle fallback.
    mode = 'timed-fallback';
    status = muted ? 'muted-subtitle' : 'speaking';
    emit();
  };

  const sortQueue = (): void => {
    queue.sort((a, b) => {
      const rankDiff = PRIORITY_RANK[b.event.priority] - PRIORITY_RANK[a.event.priority];
      if (rankDiff !== 0) return rankDiff;
      return a.enqueuedOrder - b.enqueuedOrder;
    });
  };

  const startNextIfReady = (): boolean => {
    if (status === 'paused' || queue.length === 0) return false;
    sortQueue();

    if (activeEvent !== null) {
      // Only preempt an active ambient line once a higher-priority/preempting item is actually ready.
      if (activeEvent.priority !== 'ambient') return false;
      const preemptIdx = queue.findIndex(
        (item) =>
          item.remainingDelayMs <= 0 &&
          (item.event.preemptAmbient || PRIORITY_RANK[item.event.priority] >= PRIORITY_RANK.outcome),
      );
      if (preemptIdx < 0) return false;
      const [next] = queue.splice(preemptIdx, 1);
      const preempted = activeEvent;
      cancelSpeechEngine();
      activeEvent = null;
      activeElapsedMs = 0;
      activeExpectedMs = 0;
      activeWatchdogMs = 0;
      pendingDelayMs = 0;
      status = 'idle';
      preempted.onEnd?.();
      startEventNow(next.event);
      return true;
    }

    // Pick the highest-priority item whose delay has elapsed (or wait for shortest delay).
    const readyIdx = queue.findIndex((item) => item.remainingDelayMs <= 0);
    if (readyIdx < 0) {
      pendingDelayMs = Math.min(...queue.map((item) => item.remainingDelayMs));
      return false;
    }
    const [next] = queue.splice(readyIdx, 1);
    startEventNow(next.event);
    return true;
  };

  const enqueue = (event: DialogueEvent, opts?: { bypassDedup?: boolean }): boolean => {
    const bypassDedup = opts?.bypassDedup ?? false;
    if (!bypassDedup && isDedupBlocked(event)) {
      return false;
    }
    // Prevent duplicate pending entries of the same ID in queue — except expedite when re-triggered with a shorter delay.
    if (!bypassDedup && activeEvent?.id === event.id) {
      return false;
    }
    const requestedDelayMs = Math.max(0, event.delayMs ?? 0);
    if (!bypassDedup) {
      const existing = queue.find((q) => q.event.id === event.id);
      if (existing) {
        if (requestedDelayMs < existing.remainingDelayMs) {
          existing.remainingDelayMs = requestedDelayMs;
          existing.event = event;
          sortQueue();
          startNextIfReady();
          emit();
          return true;
        }
        return false;
      }
    }

    queue.push({
      event,
      bypassDedup,
      remainingDelayMs: requestedDelayMs,
      enqueuedOrder: ++orderCounter,
    });
    sortQueue();
    startNextIfReady();
    emit();
    return true;
  };

  return {
    registerBank(events: DialogueEvent[]): void {
      for (const ev of events) {
        bank.set(ev.id, ev);
      }
    },

    enqueue,

    trigger(
      dialogueId: string,
      opts?: { bypassDedup?: boolean; delayMs?: number; overrideText?: string },
    ): boolean {
      const base = bank.get(dialogueId);
      if (!base) return false;
      const event: DialogueEvent =
        opts?.delayMs !== undefined || opts?.overrideText !== undefined
          ? {
              ...base,
              delayMs: opts.delayMs ?? base.delayMs,
              text: opts.overrideText ?? base.text,
            }
          : base;
      return enqueue(event, { bypassDedup: opts?.bypassDedup });
    },

    pause(): void {
      if (status === 'idle' || status === 'paused') return;
      status = 'paused';
      if (synth && mode === 'web-speech') {
        try {
          synth.pause();
        } catch {
          // Ignore unsupported pause in specific engines.
        }
      }
      emit();
    },

    resume(): void {
      if (status !== 'paused') return;
      status = muted ? 'muted-subtitle' : 'speaking';
      if (synth && mode === 'web-speech') {
        try {
          synth.resume();
        } catch {
          // Ignore unsupported resume.
        }
      }
      emit();
    },

    togglePause(): void {
      if (status === 'paused') {
        this.resume();
      } else if (status === 'speaking' || status === 'muted-subtitle') {
        this.pause();
      }
    },

    replayLast(): boolean {
      const target = activeEvent ?? lastEvent;
      if (!target) return false;
      const previous = activeEvent;
      cancelSpeechEngine();
      activeEvent = null;
      status = 'idle';
      if (previous) {
        previous.onEnd?.();
      }
      startEventNow(target);
      return true;
    },

    skipCurrent(): void {
      const wasPaused = status === 'paused';
      if (activeEvent) {
        finishActiveEvent(!wasPaused);
      } else if (queue.length > 0) {
        const [dropped] = queue.splice(0, 1);
        void dropped;
        if (!wasPaused) {
          startNextIfReady();
        }
        emit();
      }
    },

    clearQueue(stopActive = true): void {
      queue.length = 0;
      pendingDelayMs = 0;
      if (stopActive) {
        cancelSpeechEngine();
        activeEvent = null;
        activeElapsedMs = 0;
        activeExpectedMs = 0;
        activeWatchdogMs = 0;
        status = 'idle';
      }
      emit();
    },

    resetDedup(scope: 'global' | 'chapter' | 'trial' | 'all', key?: string): void {
      if (scope === 'global' || scope === 'all') {
        if (key && scope === 'global') {
          for (const id of [...globalPlayed]) {
            if (id.startsWith(`${key}.`)) globalPlayed.delete(id);
          }
        } else {
          globalPlayed.clear();
        }
      }
      if (scope === 'chapter' || scope === 'all') {
        if (key && scope === 'chapter') {
          for (const id of [...chapterPlayed]) {
            if (id.startsWith(`${key}.`)) chapterPlayed.delete(id);
          }
        } else {
          chapterPlayed.clear();
        }
      }
      if (scope === 'trial' || scope === 'all') {
        if (key && scope === 'trial') {
          for (const id of [...trialPlayed]) {
            if (id.startsWith(`${key}.`)) trialPlayed.delete(id);
          }
        } else {
          trialPlayed.clear();
        }
      }
      if (scope === 'all') {
        lastPlayedAtMs.clear();
        lastEvent = null;
      }
      emit();
    },

    setMuted(nextMuted: boolean): void {
      muted = nextMuted;
      if (muted) {
        if (activeUtterance) {
          cancelSpeechEngine();
          mode = 'timed-fallback';
        }
        if (activeEvent && status !== 'paused') {
          status = 'muted-subtitle';
        }
      } else if (activeEvent && status === 'muted-subtitle') {
        status = 'speaking';
      }
      emit();
    },

    setRate(nextRate: number): void {
      rate = clamp(nextRate, 0.75, 1.5);
      if (activeEvent) {
        activeExpectedMs = estimateDurationMs(activeEvent.text, rate, activeEvent.minDurationMs);
        activeWatchdogMs = activeExpectedMs * 1.45 + 2500;
      }
      emit();
    },

    setVolume(nextVolume: number): void {
      volume = clamp(nextVolume, 0, 1);
      emit();
    },

    setVoice(nextVoiceUri: string | null): void {
      voiceUri = nextVoiceUri && nextVoiceUri.length > 0 ? nextVoiceUri : null;
      emit();
    },

    setSubtitlesEnabled(enabled: boolean): void {
      subtitlesEnabled = enabled;
      emit();
    },

    getAvailableVoices(): SpeechSynthesisVoice[] {
      refreshVoices();
      return [...availableVoices];
    },

    getState,

    subscribe(listener: (snapshot: NarrationSnapshot) => void): () => void {
      listeners.add(listener);
      listener(getState());
      return () => {
        listeners.delete(listener);
      };
    },

    tick(dtMs: number): void {
      const clampedDt = Math.max(0, Math.min(250, dtMs));
      nowClockMs += clampedDt;

      // Advance queued delays.
      if (queue.length > 0 && status !== 'paused') {
        let anyReady = false;
        for (const item of queue) {
          if (item.remainingDelayMs > 0) {
            item.remainingDelayMs = Math.max(0, item.remainingDelayMs - clampedDt);
          }
          if (item.remainingDelayMs <= 0) anyReady = true;
        }
        if (anyReady && (!activeEvent || activeEvent.priority === 'ambient')) {
          if (startNextIfReady()) {
            return;
          }
        }
      }

      if (!activeEvent || status === 'paused') {
        return;
      }

      activeElapsedMs += clampedDt;
      if (mode === 'timed-fallback') {
        if (activeElapsedMs >= activeExpectedMs) {
          finishActiveEvent();
          return;
        }
      } else if (activeElapsedMs >= activeWatchdogMs) {
        // Watchdog recovery if browser Web Speech API silently drops `onend`.
        finishActiveEvent();
        return;
      }
      void pendingDelayMs;
      emit();
    },

    dispose(): void {
      queue.length = 0;
      cancelSpeechEngine();
      activeEvent = null;
      status = 'idle';
      if (synth && typeof synth.removeEventListener === 'function') {
        synth.removeEventListener('voiceschanged', handleVoicesChanged);
      }
      listeners.clear();
    },
  };
}
