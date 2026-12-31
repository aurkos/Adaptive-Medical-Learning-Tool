import type { ModalityId } from "./modalities";
import type { AttemptReflection } from "./reflection";

const STORAGE_KEY = "ekguide.progress.v2";
const LEGACY_KEY = "ekguide.progress.v1";

export interface ItemStats {
  seen: number;
  correct: number;
}

export interface ReviewItem {
  key: string;
  dueAt: number;
  step: number;
  misses: number;
}

export interface AttemptRecord {
  at: number;
  key: string;
  correct: boolean;
  mode: "free" | "mcq";
  score: number;
  reflection?: AttemptReflection;
}

export interface ProgressState {
  attempts: number;
  correct: number;
  streak: number;
  bestStreak: number;
  byItem: Record<string, ItemStats>;
  review: ReviewItem[];
  history: AttemptRecord[];
}

export function emptyProgress(): ProgressState {
  return {
    attempts: 0,
    correct: 0,
    streak: 0,
    bestStreak: 0,
    byItem: {},
    review: [],
    history: [],
  };
}

function migrateLegacy(raw: string): ProgressState {
  const parsed = JSON.parse(raw) as {
    attempts?: number;
    correct?: number;
    streak?: number;
    bestStreak?: number;
    byRhythm?: Record<string, ItemStats>;
    review?: Array<{ rhythm?: string; dueAt?: number; step?: number; misses?: number }>;
    history?: Array<{ at?: number; rhythm?: string; correct?: boolean; mode?: "free" | "mcq" }>;
  };
  const byItem: Record<string, ItemStats> = {};
  for (const [rhythm, stats] of Object.entries(parsed.byRhythm ?? {})) {
    byItem[`ekg:${rhythm}`] = stats;
  }
  return {
    attempts: parsed.attempts ?? 0,
    correct: parsed.correct ?? 0,
    streak: parsed.streak ?? 0,
    bestStreak: parsed.bestStreak ?? 0,
    byItem,
    review: (parsed.review ?? [])
      .filter((item) => item.rhythm)
      .map((item) => ({
        key: `ekg:${item.rhythm}`,
        dueAt: item.dueAt ?? 0,
        step: item.step ?? 0,
        misses: item.misses ?? 0,
      })),
    history: (parsed.history ?? [])
      .filter((item) => item.rhythm)
      .map((item) => ({
        at: item.at ?? 0,
        key: `ekg:${item.rhythm}`,
        correct: Boolean(item.correct),
        mode: item.mode === "free" ? "free" : "mcq",
        score: item.correct ? 50 : 0,
      })),
  };
}

export function loadProgress(): ProgressState {
  if (typeof window === "undefined") return emptyProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProgressState;
      return {
        ...emptyProgress(),
        ...parsed,
        byItem: parsed.byItem ?? {},
        review: Array.isArray(parsed.review) ? parsed.review : [],
        history: Array.isArray(parsed.history) ? parsed.history : [],
      };
    }
    const legacy = window.localStorage.getItem(LEGACY_KEY);
    if (!legacy) return emptyProgress();
    const migrated = migrateLegacy(legacy);
    saveProgress(migrated);
    return migrated;
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(state: ProgressState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

const REVIEW_GAPS_MS = [0, 10 * 60 * 1000, 24 * 60 * 60 * 1000, 3 * 24 * 60 * 60 * 1000];

export function recordAttempt(
  state: ProgressState,
  key: string,
  correct: boolean,
  mode: "free" | "mcq",
  score: number,
  now = Date.now(),
  reflection?: AttemptReflection | null,
): ProgressState {
  const previous = state.byItem[key] ?? { seen: 0, correct: 0 };
  const streak = correct ? state.streak + 1 : 0;
  const review = state.review.filter((item) => item.key !== key);
  const existing = state.review.find((item) => item.key === key);

  if (!correct) {
    review.push({
      key,
      dueAt: now,
      step: 0,
      misses: (existing?.misses ?? 0) + 1,
    });
  } else if (existing) {
    const step = existing.step + 1;
    if (step < REVIEW_GAPS_MS.length) {
      review.push({
        key,
        dueAt: now + REVIEW_GAPS_MS[step],
        step,
        misses: existing.misses,
      });
    }
  }

  return {
    attempts: state.attempts + 1,
    correct: state.correct + (correct ? 1 : 0),
    streak,
    bestStreak: Math.max(state.bestStreak, streak),
    byItem: {
      ...state.byItem,
      [key]: { seen: previous.seen + 1, correct: previous.correct + (correct ? 1 : 0) },
    },
    review: review.sort((a, b) => a.dueAt - b.dueAt),
    history: [{ at: now, key, correct, mode, score, ...(reflection ? { reflection } : {}) }, ...state.history].slice(0, 40),
  };
}

export function dueReview(state: ProgressState, now = Date.now()): ReviewItem[] {
  return state.review.filter((item) => item.dueAt <= now);
}

export function accuracyLabel(stats: ItemStats | undefined): string {
  if (!stats || stats.seen === 0) return "—";
  return `${Math.round((stats.correct / stats.seen) * 100)}%`;
}

export function parseItemKey(key: string): { modality: ModalityId; itemId: string } | null {
  const [modality, itemId] = key.split(":");
  if ((modality === "ekg" || modality === "eeg") && itemId) return { modality, itemId };
  return null;
}
