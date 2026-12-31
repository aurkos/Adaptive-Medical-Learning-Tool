"use client";

import { useEffect, useMemo, useState } from "react";
import { EcgStrip } from "@/components/EcgStrip";
import { EegStrip } from "@/components/EegStrip";
import { FeedbackForm } from "@/components/FeedbackForm";
import { INPUT_LIMITS } from "@/lib/gemini";
import {
  buildCaseFeedback,
  choicesFor,
  exampleCase,
  gradeCase,
  itemKey,
  itemName,
  libraryFor,
  makeCase,
  MODALITIES,
  poolSize,
  teachingPitfall,
  type CaseFeedback,
  type ModalityId,
  type PracticeCase,
} from "@/lib/modalities";
import {
  accuracyLabel,
  dueReview,
  emptyProgress,
  loadProgress,
  parseItemKey,
  recordAttempt,
  saveProgress,
  type ProgressState,
} from "@/lib/progress";
import type { Difficulty } from "@/lib/rhythms";

type View = "practice" | "progress" | "library" | "about";
type Mode = "free" | "mcq";
type EkgSeconds = 3 | 5 | 10;
type EegSeconds = 10 | 15 | 30;
type Sensitivity = 5 | 7 | 10 | 15;

export function TrainerApp() {
  const [view, setView] = useState<View>("practice");
  const [modality, setModality] = useState<ModalityId>("ekg");
  const [difficulty, setDifficulty] = useState<Difficulty>("beginner");
  const [mode, setMode] = useState<Mode>("mcq");
  const [ekgSeconds, setEkgSeconds] = useState<EkgSeconds>(5);
  const [eegSeconds, setEegSeconds] = useState<EegSeconds>(10);
  const [sensitivity, setSensitivity] = useState<Sensitivity>(7);
  const [practice, setPractice] = useState<PracticeCase | null>(null);
  const [diagnosis, setDiagnosis] = useState("");
  const [observations, setObservations] = useState("");
  const [reasoning, setReasoning] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<CaseFeedback | null>(null);
  const [gradeMessage, setGradeMessage] = useState<string | null>(null);
  const [showLandmarks, setShowLandmarks] = useState(false);
  const [progress, setProgress] = useState<ProgressState>(emptyProgress);
  const [reviewMode, setReviewMode] = useState(false);
  const [checking, setChecking] = useState(false);
  const [libraryModality, setLibraryModality] = useState<ModalityId>("ekg");

  useEffect(() => {
    setProgress(loadProgress());
    setPractice(makeCase("ekg", "beginner"));
  }, []);

  const choices = useMemo(() => (practice ? choicesFor(practice) : []), [practice]);
  const due = dueReview(progress);

  function persist(next: ProgressState) {
    setProgress(next);
    saveProgress(next);
  }

  function resetAnswer() {
    setDiagnosis("");
    setObservations("");
    setReasoning("");
    setSelected(null);
    setFeedback(null);
    setGradeMessage(null);
    setShowLandmarks(false);
  }

  function nextCase(nextModality = modality, preferred?: string | null, nextDifficulty = difficulty) {
    setPractice(makeCase(nextModality, nextDifficulty, preferred));
    resetAnswer();
  }

  function startReview() {
    const item = due[0] ?? progress.review[0];
    if (!item) return;
    const parsed = parseItemKey(item.key);
    if (!parsed) return;
    setReviewMode(true);
    setModality(parsed.modality);
    setView("practice");
    nextCase(parsed.modality, parsed.itemId);
  }

  async function checkAnswer() {
    if (!practice || feedback) return;
    const graded = gradeCase(practice, mode, diagnosis, selected);
    if (!graded.answered) {
      setGradeMessage(graded.message);
      return;
    }

    setChecking(true);
    setGradeMessage(graded.message);
    const builtin = buildCaseFeedback(practice, graded.correct, observations, reasoning, graded.message);
    setFeedback(builtin);
    persist(recordAttempt(progress, itemKey(practice.modality, practice.itemId), graded.correct, mode, builtin.scores.total));

    try {
      const response = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modality: practice.modality,
          itemId: practice.itemId,
          difficulty: practice.difficulty,
          seed: practice.seed,
          mode,
          selected,
          diagnosis: mode === "mcq" && selected ? itemName(practice.modality, selected) : diagnosis,
          observations,
          reasoning,
        }),
      });
      if (response.ok) {
        const data = (await response.json()) as CaseFeedback;
        if (data.verdict === builtin.verdict && data.itemName === builtin.itemName) {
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
          <p className="eyebrow">Clinical interpretation trainer</p>
          <h1>EKGuide</h1>
        </div>
        <nav aria-label="Primary">
          {(
            [
              ["practice", "Practice"],
              ["progress", "Progress"],
              ["library", "Library"],
              ["about", "About"],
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
        For education only, not for clinical diagnosis. These tracings are synthetic practice records, not patient
        recordings. Do not enter personal or patient information.
      </p>

      {view === "practice" ? (
        <main className="practice-layout">
          <section className="panel">
            <div className="toolbar">
              <fieldset>
                <legend>Modality</legend>
                <div className="segmented">
                  {MODALITIES.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      className={modality === entry.id ? "active" : ""}
                      onClick={() => {
                        setModality(entry.id);
                        setReviewMode(false);
                        nextCase(entry.id);
                      }}
                    >
                      {entry.label}
                    </button>
                  ))}
                </div>
              </fieldset>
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
                        nextCase(modality, null, level);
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
              {modality === "ekg" ? (
                <fieldset>
                  <legend>Time scale</legend>
                  <div className="segmented">
                    {([3, 5, 10] as const).map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={ekgSeconds === value ? "active" : ""}
                        onClick={() => setEkgSeconds(value)}
                      >
                        {value}s
                      </button>
                    ))}
                  </div>
                </fieldset>
              ) : (
                <>
                  <fieldset>
                    <legend>Time shown</legend>
                    <div className="segmented">
                      {([10, 15, 30] as const).map((value) => (
                        <button
                          key={value}
                          type="button"
                          className={eegSeconds === value ? "active" : ""}
                          onClick={() => setEegSeconds(value)}
                        >
                          {value}s
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend>Sensitivity</legend>
                    <div className="segmented">
                      {([5, 7, 10, 15] as const).map((value) => (
                        <button
                          key={value}
                          type="button"
                          className={sensitivity === value ? "active" : ""}
                          onClick={() => setSensitivity(value)}
                        >
                          {value} µV/mm
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </>
              )}
            </div>

            <div className="strip-meta">
              <div>
                <strong>{modality === "ekg" ? "Lead II" : "Longitudinal bipolar montage"}</strong>
                <span>
                  {modality === "ekg"
                    ? `25 mm/s · 10 mm/mV · ${ekgSeconds} seconds shown`
                    : `30 mm/s · ${sensitivity} µV/mm · ${eegSeconds} seconds shown`}
                </span>
              </div>
              <div className="strip-actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setReviewMode(false);
                    nextCase();
                  }}
                >
                  {modality === "ekg" ? "Generate new EKG" : "Generate new EEG"}
                </button>
                <button type="button" className="secondary" onClick={startReview} disabled={progress.review.length === 0}>
                  Review missed ({due.length} due)
                </button>
              </div>
            </div>

            {practice?.modality === "ekg" ? (
              <EcgStrip strip={practice.strip} seconds={ekgSeconds} showLandmarks={showLandmarks} />
            ) : null}
            {practice?.modality === "eeg" ? (
              <EegStrip record={practice.record} seconds={eegSeconds} sensitivity={sensitivity} />
            ) : null}
            {!practice ? <p>Preparing a case…</p> : null}
            <p className="hint">
              {reviewMode
                ? "Review case from your missed-item queue."
                : `${difficulty[0].toUpperCase()}${difficulty.slice(1)} pool: ${poolSize(modality, difficulty)} ${
                    modality === "ekg" ? "rhythms" : "EEG patterns"
                  }.`}{" "}
              Scroll sideways if the tracing is wider than the screen.
            </p>
          </section>

          <section className="panel answer-panel">
            <h2>Your read</h2>
            {mode === "mcq" ? (
              <div className="choice-list" role="radiogroup" aria-label="Interpretation choices">
                {choices.map((choice) => (
                  <button
                    key={choice.id}
                    type="button"
                    role="radio"
                    aria-checked={selected === choice.id}
                    className={selected === choice.id ? "choice active" : "choice"}
                    disabled={Boolean(feedback)}
                    onClick={() => setSelected(choice.id)}
                  >
                    {choice.name}
                  </button>
                ))}
              </div>
            ) : (
              <label>
                Interpretation
                <input
                  value={diagnosis}
                  onChange={(event) => setDiagnosis(event.target.value)}
                  placeholder={modality === "ekg" ? "e.g. atrial fibrillation, AVNRT, CHB" : "e.g. 3 Hz spike-and-wave, eye blinks"}
                  maxLength={INPUT_LIMITS.diagnosis}
                  disabled={Boolean(feedback)}
                />
              </label>
            )}
            <label>
              Observations
              <textarea
                value={observations}
                onChange={(event) => setObservations(event.target.value)}
                placeholder={
                  modality === "ekg"
                    ? "Rate, regularity, P waves, PR interval, QRS width…"
                    : "Background, symmetry, where activity is maximal, spikes, slowing, artifact…"
                }
                rows={3}
                maxLength={INPUT_LIMITS.observations}
                disabled={Boolean(feedback)}
              />
            </label>
            <label>
              Reasoning
              <textarea
                value={reasoning}
                onChange={(event) => setReasoning(event.target.value)}
                placeholder="How those observations support the interpretation…"
                rows={3}
                maxLength={INPUT_LIMITS.reasoning}
                disabled={Boolean(feedback)}
              />
            </label>
            <div className="answer-actions">
              <button
                type="button"
                onClick={checkAnswer}
                disabled={
                  !practice ||
                  Boolean(feedback) ||
                  checking ||
                  (mode === "mcq" ? !selected : diagnosis.trim().length === 0)
                }
              >
                Check your interpretation
              </button>
              {feedback ? (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    if (reviewMode) startReview();
                    else nextCase();
                  }}
                >
                  Next case
                </button>
              ) : null}
            </div>
            {gradeMessage && !feedback ? <p className="form-status">{gradeMessage}</p> : null}
          </section>

          {feedback && practice ? (
            <section className={`panel feedback-panel ${feedback.verdict}`} aria-live="polite">
              <p className="verdict">{feedback.verdict === "correct" ? "Correct" : "Not quite"}</p>
              <h2>{feedback.itemName}</h2>
              <p>{gradeMessage}</p>
              <div className="score-grid">
                <div>
                  <strong>
                    {feedback.scores.observations.points}/{feedback.scores.observations.max}
                  </strong>
                  <span>Observations</span>
                  <p>{feedback.scores.observations.note}</p>
                </div>
                <div>
                  <strong>
                    {feedback.scores.reasoning.points}/{feedback.scores.reasoning.max}
                  </strong>
                  <span>Reasoning</span>
                  <p>{feedback.scores.reasoning.note}</p>
                </div>
                <div>
                  <strong>
                    {feedback.scores.answer.points}/{feedback.scores.answer.max}
                  </strong>
                  <span>Final answer</span>
                  <p>{feedback.scores.answer.note}</p>
                </div>
              </div>
              <p className="score-total">
                Total {feedback.scores.total}/{feedback.scores.max}
              </p>
              <h3>Key features on this record</h3>
              <ul>
                {feedback.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              <h3>{practice.modality === "ekg" ? "Measurements" : "Display notes"}</h3>
              <ul>
                {feedback.measurements.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <h3>Teaching note</h3>
              <p>{feedback.teaching}</p>
              <p className="hint">{teachingPitfall(practice)}</p>
              <h3>Your reasoning</h3>
              <p>{feedback.reasoningComment}</p>
              <p className="source-note">
                {feedback.source === "ai"
                  ? "Reasoning comment generated by Google Gemini. The correct interpretation was decided by the rule-based grader."
                  : "Explanation from EKGuide’s built-in notes. Gemini comments appear only when a key is configured and the daily limit has not been reached."}
              </p>
              {practice.modality === "ekg" ? (
                <label className="landmark-toggle">
                  <input
                    type="checkbox"
                    checked={showLandmarks}
                    onChange={(event) => setShowLandmarks(event.target.checked)}
                  />
                  Show P and R landmarks
                </label>
              ) : null}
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
              <span>Cases checked</span>
            </div>
            <div>
              <strong>{progress.attempts ? Math.round((progress.correct / progress.attempts) * 100) : 0}%</strong>
              <span>Answer accuracy</span>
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
          {MODALITIES.map((entry) => (
            <section key={entry.id}>
              <h3>{entry.label} accuracy</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Seen</th>
                      <th>Correct</th>
                      <th>Accuracy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {libraryFor(entry.id).map((item) => {
                      const stats = progress.byItem[itemKey(entry.id, item.id)];
                      return (
                        <tr key={item.id}>
                          <td>{item.name}</td>
                          <td>{stats?.seen ?? 0}</td>
                          <td>{stats?.correct ?? 0}</td>
                          <td>{accuracyLabel(stats)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
          <h3>Spaced-repetition queue</h3>
          {progress.review.length === 0 ? (
            <p>Missed items will appear here for review.</p>
          ) : (
            <ul className="review-list">
              {progress.review.map((item) => {
                const parsed = parseItemKey(item.key);
                return (
                  <li key={item.key}>
                    <span>{parsed ? itemName(parsed.modality, parsed.itemId) : item.key}</span>
                    <span>{item.dueAt <= Date.now() ? "Due now" : "Scheduled"}</span>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => {
                        if (!parsed) return;
                        setReviewMode(true);
                        setModality(parsed.modality);
                        setView("practice");
                        nextCase(parsed.modality, parsed.itemId);
                      }}
                    >
                      Practice
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <button type="button" className="secondary" onClick={() => persist(emptyProgress())}>
            Reset progress on this browser
          </button>
        </main>
      ) : null}

      {view === "library" ? (
        <main>
          <div className="segmented library-switch">
            {MODALITIES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={libraryModality === entry.id ? "active" : ""}
                onClick={() => setLibraryModality(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <div className="library-grid">
            {libraryFor(libraryModality).map((item) => {
              const example = exampleCase(libraryModality, item.id);
              return (
                <article key={item.id} className="panel">
                  <h2>{item.name}</h2>
                  <p>{item.summary}</p>
                  {example?.modality === "ekg" ? <EcgStrip strip={example.strip} seconds={5} showLandmarks={false} /> : null}
                  {example?.modality === "eeg" ? <EegStrip record={example.record} seconds={10} sensitivity={7} /> : null}
                  <ul>
                    {item.features.map((feature) => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </main>
      ) : null}

      {view === "about" ? (
        <main className="panel about-panel">
          <h2>About EKGuide</h2>
          <p>
            EKGuide is an education-only trainer for clinical interpretation. It currently covers synthetic EKG rhythm
            strips and synthetic EEG teaching records. Later modules can add other scans and reports.
          </p>
          <p>
            <strong>For education only, not for clinical diagnosis.</strong> The tracings are generated for practice.
            They are not patient recordings and must not be used to make care decisions.
          </p>
          <h3>AI feedback</h3>
          <p>
            Optional reasoning comments are generated by Google Gemini. The correct interpretation is always decided by
            EKGuide’s rule-based grader, and Gemini is asked to agree with that result. If the Gemini key is missing, the
            daily limit is reached, or Gemini errors, EKGuide shows its built-in explanation instead.
          </p>
          <p>
            Do not enter personal or patient information in the interpretation, observations, reasoning, or feedback
            boxes. On Google’s free Gemini tier, prompts may be used to improve Google’s products.
          </p>
        </main>
      ) : null}

      <footer className="footer">
        <p>EKGuide is a practice tool for medical, nursing, PA, and EMS learners.</p>
        <FeedbackForm context={`view=${view}; modality=${modality}; difficulty=${difficulty}; mode=${mode}`} />
      </footer>
    </div>
  );
}
