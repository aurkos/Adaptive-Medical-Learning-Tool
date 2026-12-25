import type { RhythmId } from "./rhythms";
import { RHYTHMS } from "./rhythms";

const STORAGE_KEY = "ekguide.progress.v1";

export interface RhythmStats {
  seen: number;
  correct: number;
}

export interface ReviewItem {
  rhythm: RhythmId;
  dueAt: number;
  step: number;
  misses: number;
}

export interface AttemptRecord {
  at: number;
  rhythm: RhythmId;
  correct: boolean;
  mode: "free" | "mcq";
}

export interface ProgressState {
  attempts: number;
  correct: number;
  streak: number;
  bestStreak: number;
  byRhythm: Partial<Record<RhythmId, RhythmStats>>;
  review: ReviewItem[];
  history: AttemptRecord[];
}

export function emptyProgress(): ProgressState {
  return {
    attempts: 0,
    correct: 0,
    streak: 0,
    bestStreak: 0,
    byRhythm: {},
    review: [],
    history: [],
  };
}

export function loadProgress(): ProgressState {
  if (typeof window === "undefined") return emptyProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw) as ProgressState;
    return {
      ...emptyProgress(),
      ...parsed,
      byRhythm: parsed.byRhythm ?? {},
      review: Array.isArray(parsed.review) ? parsed.review : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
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
  rhythm: RhythmId,
  correct: boolean,
  mode: "free" | "mcq",
  now = Date.now(),
): ProgressState {
  const previous = state.byRhythm[rhythm] ?? { seen: 0, correct: 0 };
  const streak = correct ? state.streak + 1 : 0;
  const review = state.review.filter((item) => item.rhythm !== rhythm);
  const existing = state.review.find((item) => item.rhythm === rhythm);

  if (!correct) {
    review.push({
      rhythm,
      dueAt: now,
      step: 0,
      misses: (existing?.misses ?? 0) + 1,
    });
  } else if (existing) {
    const step = existing.step + 1;
    if (step < REVIEW_GAPS_MS.length) {
      review.push({
        rhythm,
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
    byRhythm: {
      ...state.byRhythm,
      [rhythm]: { seen: previous.seen + 1, correct: previous.correct + (correct ? 1 : 0) },
    },
    review: review.sort((a, b) => a.dueAt - b.dueAt),
    history: [{ at: now, rhythm, correct, mode }, ...state.history].slice(0, 40),
  };
}

export function dueReview(state: ProgressState, now = Date.now()): ReviewItem[] {
  return state.review.filter((item) => item.dueAt <= now);
}

export function accuracyLabel(stats: RhythmStats | undefined): string {
  if (!stats || stats.seen === 0) return "—";
  return `${Math.round((stats.correct / stats.seen) * 100)}%`;
}

export function allRhythmIds(): RhythmId[] {
  return RHYTHMS.map((rhythm) => rhythm.id);
}
