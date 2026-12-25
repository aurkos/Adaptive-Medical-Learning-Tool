"use client";

import { useEffect, useMemo, useState } from "react";
import { EcgStrip } from "@/components/EcgStrip";
import { FeedbackForm } from "@/components/FeedbackForm";
import { chooseRhythm, generateStrip, randomSeed, type GeneratedStrip } from "@/lib/ecg/generate";
import { buildBuiltinFeedback, type FeedbackBundle } from "@/lib/explain";
import { gradeDiagnosis, gradeMultipleChoice } from "@/lib/grade";
import {
  accuracyLabel,
  dueReview,
  emptyProgress,
  loadProgress,
  recordAttempt,
  saveProgress,
  type ProgressState,
} from "@/lib/progress";
import {
  DIFFICULTY_POOL,
  MCQ_DISTRACTORS,
  RHYTHM_BY_ID,
  RHYTHMS,
  type Difficulty,
  type RhythmId,
} from "@/lib/rhythms";
import { shuffle, mulberry32 } from "@/lib/ecg/rng";

type View = "practice" | "progress" | "library";
type Mode = "free" | "mcq";
type Seconds = 3 | 5 | 10;

function makeStrip(difficulty: Difficulty, preferred?: RhythmId | null): GeneratedStrip {
  const seed = randomSeed();
  const rhythm = chooseRhythm(difficulty, seed, preferred);
  return generateStrip(rhythm, difficulty, seed ^ 0x9e3779b9);
}

function choicesFor(strip: GeneratedStrip): RhythmId[] {
  const rand = mulberry32(strip.seed ^ 0x51f2);
  return shuffle(rand, [strip.rhythm, ...MCQ_DISTRACTORS[strip.rhythm]]);
}

export function TrainerApp() {
  const [view, setView] = useState<View>("practice");
  const [difficulty, setDifficulty] = useState<Difficulty>("beginner");
  const [mode, setMode] = useState<Mode>("mcq");
  const [seconds, setSeconds] = useState<Seconds>(5);
  const [strip, setStrip] = useState<GeneratedStrip | null>(null);
  const [diagnosis, setDiagnosis] = useState("");
  const [reasoning, setReasoning] = useState("");
  const [selected, setSelected] = useState<RhythmId | null>(null);
  const [feedback, setFeedback] = useState<FeedbackBundle | null>(null);
  const [gradeMessage, setGradeMessage] = useState<string | null>(null);
  const [showLandmarks, setShowLandmarks] = useState(false);
  const [progress, setProgress] = useState<ProgressState>(emptyProgress);
  const [reviewMode, setReviewMode] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    setProgress(loadProgress());
    setStrip(makeStrip("beginner"));
  }, []);

  const choices = useMemo(() => (strip ? choicesFor(strip) : []), [strip]);
  const due = dueReview(progress);

  function persist(next: ProgressState) {
    setProgress(next);
    saveProgress(next);
  }

  function nextStrip(preferred?: RhythmId | null, nextDifficulty = difficulty) {
    setStrip(makeStrip(nextDifficulty, preferred));
    setDiagnosis("");
    setReasoning("");
    setSelected(null);
    setFeedback(null);
    setGradeMessage(null);
    setShowLandmarks(false);
  }

  function startReview() {
    const item = due[0] ?? progress.review[0];
    if (!item) return;
    setReviewMode(true);
    setView("practice");
    nextStrip(item.rhythm);
  }

  async function checkAnswer() {
    if (!strip || feedback) return;
    const graded =
      mode === "mcq" ? gradeMultipleChoice(selected, strip.rhythm) : gradeDiagnosis(diagnosis, strip.rhythm);
    if (!graded.normalized && mode === "free") {
      setGradeMessage(graded.message);
      return;
    }
    if (mode === "mcq" && !selected) {
      setGradeMessage(graded.message);
      return;
    }

    setChecking(true);
    setGradeMessage(graded.message);
    const builtin = buildBuiltinFeedback(strip, graded.correct, reasoning);
    setFeedback(builtin);
    persist(recordAttempt(progress, strip.rhythm, graded.correct, mode));

    try {
      const response = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rhythm: strip.rhythm,
          difficulty: strip.difficulty,
          seed: strip.seed,
          correct: graded.correct,
          diagnosis: mode === "mcq" && selected ? RHYTHM_BY_ID[selected].name : diagnosis,
          reasoning,
        }),
      });
      if (response.ok) {
        const data = (await response.json()) as FeedbackBundle;
        if (data.verdict === builtin.verdict && data.rhythmName === builtin.rhythmName) {
          setFeedback(data);
        }
      }
    } catch {
      // Built-in feedback is already on screen.
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">EKG rhythm trainer</p>
          <h1>EKGuide</h1>
        </div>
        <nav aria-label="Primary">
          {(
            [
              ["practice", "Practice"],
              ["progress", "Progress"],
              ["library", "Library"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={view === id ? "nav-button active" : "nav-button"}
              onClick={() => setView(id)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      <p className="notice" role="note">
        For education only, not for clinical diagnosis. These strips are synthetic practice rhythms, not patient recordings.
      </p>

      {view === "practice" ? (
        <main className="practice-layout">
          <section className="panel">
            <div className="toolbar">
              <fieldset>
                <legend>Difficulty</legend>
                <div className="segmented">
                  {(["beginner", "intermediate", "advanced"] as const).map((level) => (
                    <button
                      key={level}
                      type="button"
                      className={difficulty === level ? "active" : ""}
                      onClick={() => {
                        setDifficulty(level);
                        setReviewMode(false);
                        if (level === "beginner") setMode("mcq");
                        nextStrip(null, level);
                      }}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend>Answer mode</legend>
                <div className="segmented">
                  <button type="button" className={mode === "mcq" ? "active" : ""} onClick={() => setMode("mcq")}>
                    Multiple choice
                  </button>
                  <button type="button" className={mode === "free" ? "active" : ""} onClick={() => setMode("free")}>
                    Free text
                  </button>
                </div>
              </fieldset>
              <fieldset>
                <legend>Time scale</legend>
                <div className="segmented">
                  {([3, 5, 10] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={seconds === value ? "active" : ""}
                      onClick={() => setSeconds(value)}
                    >
                      {value}s
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="strip-meta">
              <div>
                <strong>Lead II</strong>
                <span>25 mm/s · 10 mm/mV · {seconds} seconds shown</span>
              </div>
              <div className="strip-actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setReviewMode(false);
                    nextStrip();
                  }}
                >
                  Generate new EKG
                </button>
                <button type="button" className="secondary" onClick={startReview} disabled={progress.review.length === 0}>
                  Review missed ({due.length} due)
                </button>
              </div>
            </div>

            {strip ? <EcgStrip strip={strip} seconds={seconds} showLandmarks={showLandmarks} /> : <p>Preparing a strip…</p>}
            <p className="hint">
              {reviewMode
                ? "Review strip from your missed-rhythm queue."
                : `${difficulty[0].toUpperCase()}${difficulty.slice(1)} pool: ${DIFFICULTY_POOL[difficulty].length} rhythms.`}{" "}
              Standard paper speed is 25 mm/s. Scroll sideways if the strip is wider than the screen.
            </p>
          </section>

          <section className="panel answer-panel">
            <h2>Your read</h2>
            {mode === "mcq" ? (
              <div className="choice-list" role="radiogroup" aria-label="Diagnosis choices">
                {choices.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={selected === id}
                    className={selected === id ? "choice active" : "choice"}
                    disabled={Boolean(feedback)}
                    onClick={() => setSelected(id)}
                  >
                    {RHYTHM_BY_ID[id].name}
                  </button>
                ))}
              </div>
            ) : (
              <label>
                Diagnosis
                <input
                  value={diagnosis}
                  onChange={(event) => setDiagnosis(event.target.value)}
                  placeholder="e.g. atrial fibrillation, AVNRT, CHB"
                  disabled={Boolean(feedback)}
                />
              </label>
            )}
            <label>
              Reasoning
              <textarea
                value={reasoning}
                onChange={(event) => setReasoning(event.target.value)}
                placeholder="Rate, regularity, P waves, PR interval, QRS width…"
                rows={4}
                disabled={Boolean(feedback)}
              />
            </label>
            <div className="answer-actions">
              <button
                type="button"
                onClick={checkAnswer}
                disabled={
                  !strip ||
                  Boolean(feedback) ||
                  checking ||
                  (mode === "mcq" ? !selected : diagnosis.trim().length === 0)
                }
              >
                Check your diagnosis
              </button>
              {feedback ? (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    if (reviewMode) startReview();
                    else nextStrip();
                  }}
                >
                  Next strip
                </button>
              ) : null}
            </div>
            {gradeMessage && !feedback ? <p className="form-status">{gradeMessage}</p> : null}
          </section>

          {feedback ? (
            <section className={`panel feedback-panel ${feedback.verdict}`} aria-live="polite">
              <p className="verdict">{feedback.verdict === "correct" ? "Correct" : "Not quite"}</p>
              <h2>{feedback.rhythmName}</h2>
              <p>{gradeMessage}</p>
              <h3>Key features on this strip</h3>
              <ul>
                {feedback.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              <h3>Measurements</h3>
              <ul>
                {feedback.measurements.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <h3>Teaching note</h3>
              <p>{feedback.teaching}</p>
              <h3>Your reasoning</h3>
              <p>{feedback.reasoningComment}</p>
              <p className="source-note">
                {feedback.source === "ai"
                  ? "Reasoning comment written with AI assistance. The correct rhythm was decided by the rule-based grader."
                  : "Explanation from EKGuide’s built-in rhythm notes. No AI key is required."}
              </p>
              <label className="landmark-toggle">
                <input
                  type="checkbox"
                  checked={showLandmarks}
                  onChange={(event) => setShowLandmarks(event.target.checked)}
                />
                Show P and R landmarks
              </label>
            </section>
          ) : null}
        </main>
      ) : null}

      {view === "progress" ? (
        <main className="panel">
          <h2>Your progress</h2>
          <p>Saved in this browser only. No account is required.</p>
          <div className="stat-row">
            <div>
              <strong>{progress.attempts}</strong>
              <span>Strips checked</span>
            </div>
            <div>
              <strong>{progress.attempts ? Math.round((progress.correct / progress.attempts) * 100) : 0}%</strong>
              <span>Accuracy</span>
            </div>
            <div>
              <strong>{progress.streak}</strong>
              <span>Current streak</span>
            </div>
            <div>
              <strong>{progress.bestStreak}</strong>
              <span>Best streak</span>
            </div>
          </div>
          <h3>Accuracy by rhythm</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Rhythm</th>
                  <th>Seen</th>
                  <th>Correct</th>
                  <th>Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {RHYTHMS.map((rhythm) => {
                  const stats = progress.byRhythm[rhythm.id];
                  return (
                    <tr key={rhythm.id}>
                      <td>{rhythm.name}</td>
                      <td>{stats?.seen ?? 0}</td>
                      <td>{stats?.correct ?? 0}</td>
                      <td>{accuracyLabel(stats)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <h3>Spaced-repetition queue</h3>
          {progress.review.length === 0 ? (
            <p>Missed rhythms will appear here for review.</p>
          ) : (
            <ul className="review-list">
              {progress.review.map((item) => (
                <li key={item.rhythm}>
                  <span>{RHYTHM_BY_ID[item.rhythm].name}</span>
                  <span>{item.dueAt <= Date.now() ? "Due now" : "Scheduled"}</span>
                  <button type="button" className="secondary" onClick={() => {
                    setReviewMode(true);
                    setView("practice");
                    nextStrip(item.rhythm);
                  }}>
                    Practice
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="secondary"
            onClick={() => {
              persist(emptyProgress());
            }}
          >
            Reset progress on this browser
          </button>
        </main>
      ) : null}

      {view === "library" ? (
        <main className="library-grid">
          {RHYTHMS.map((rhythm) => {
            const example = generateStrip(rhythm.id, "beginner", 42);
            return (
              <article key={rhythm.id} className="panel">
                <h2>{rhythm.name}</h2>
                <p>{rhythm.summary}</p>
                <EcgStrip strip={example} seconds={5} showLandmarks={false} />
                <ul>
                  {rhythm.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
              </article>
            );
          })}
        </main>
      ) : null}

      <footer className="footer">
        <p>EKGuide is a practice tool for medical, nursing, PA, and EMS learners.</p>
        <FeedbackForm context={`view=${view}; difficulty=${difficulty}; mode=${mode}`} />
      </footer>
    </div>
  );
}
