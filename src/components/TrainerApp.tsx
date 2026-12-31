"use client";

import { useEffect, useReducer, useState } from "react";
import { EcgStrip, type EcgDisplay } from "@/components/EcgStrip";
import { EegStrip, type EegDisplay } from "@/components/EegStrip";
import { FeedbackForm } from "@/components/FeedbackForm";
import { PhysicianExplanation } from "@/components/PhysicianExplanation";
import { SemanticFeedback } from "@/components/SemanticFeedback";
import { INPUT_LIMITS } from "@/lib/gemini";
import {
  itemKey,
  itemName,
  libraryFor,
  MODALITIES,
  poolSize,
  type CaseFeedback,
  type ModalityId,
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
import { reflectionMessage, summarizeReflections, type AttemptReflection } from "@/lib/reflection";
import { emptyReflectionFlow, hasDraftAnswer, reflectionFlowReducer, type AnswerDraft } from "@/lib/reflection-flow";

type View = "practice" | "progress" | "library" | "about";
type Mode = "free" | "mcq";
type EkgSeconds = 3 | 5 | 10;
type EegSeconds = 10 | 15 | 30;
type Sensitivity = 5 | 7 | 10 | 15;

interface Verification {
  approved: boolean;
  label: string;
}

interface ServedCase {
  caseId: string;
  modality: ModalityId;
  difficulty: Difficulty;
  verification: Verification;
  choices: Array<{ id: string; name: string }>;
  signal: EcgDisplay | EegDisplay;
}

interface CheckResult {
  answered: boolean;
  message: string;
  itemId?: string;
  modality?: ModalityId;
  feedback?: CaseFeedback;
  pitfall?: string;
  reflection?: AttemptReflection | null;
  teachingNote?: string;
  verification?: Verification;
  landmarks?: { pTimes: number[]; qrsTimes: number[] } | null;
  physicianExplanation?: {
    name: string | null;
    credentials: string | null;
    text: string | null;
    embedUrl: string | null;
    fileUrl: string | null;
  } | null;
}

interface LibraryCard {
  id: string;
  name: string;
  summary: string;
  features: string[];
  caseId: string | null;
  verification: Verification | null;
  signal: EcgDisplay | EegDisplay | null;
}

function ConfidenceRating({ stage, value, disabled, onChange }: {
  stage: "initial" | "final";
  value: number | null;
  disabled: boolean;
  onChange: (value: number | null) => void;
}) {
  const id = `${stage}-confidence-rating`;
  return (
    <div className="reflection-card">
      <label htmlFor={id}>
        <span className="confidence-label">
          {stage === "initial" ? "Initial confidence" : "Final confidence"} (optional)
          <output htmlFor={id}>{value === null ? "Not rated" : value + "%"}</output>
        </span>
        <input
          id={id}
          className="confidence-slider"
          type="range"
          min={0}
          max={100}
          step={5}
          value={value ?? 50}
          aria-valuetext={value === null ? "Not rated" : value + " percent"}
          onChange={(event) => onChange(Number(event.target.value))}
          onPointerUp={(event) => onChange(Number(event.currentTarget.value))}
          disabled={disabled}
        />
        <span className="confidence-scale"><span>0% - guessing</span><span>100% - certain</span></span>
      </label>
      {!disabled ? (
        value === null
          ? <button type="button" className="reflection-button" onClick={() => onChange(50)}>Record 50%</button>
          : <button type="button" className="reflection-button" onClick={() => onChange(null)}>Clear rating</button>
      ) : null}
    </div>
  );
}

export function TrainerApp() {
  const [view, setView] = useState<View>("practice");
  const [modality, setModality] = useState<ModalityId>("ekg");
  const [difficulty, setDifficulty] = useState<Difficulty>("beginner");
  const [mode, setMode] = useState<Mode>("mcq");
  const [ekgSeconds, setEkgSeconds] = useState<EkgSeconds>(5);
  const [eegSeconds, setEegSeconds] = useState<EegSeconds>(10);
  const [sensitivity, setSensitivity] = useState<Sensitivity>(7);
  const [practice, setPractice] = useState<ServedCase | null>(null);
  const [emptyMessage, setEmptyMessage] = useState<string | null>(null);
  const [flow, dispatchFlow] = useReducer(reflectionFlowReducer, undefined, emptyReflectionFlow);
  const { initialAnswer, stage, draft } = flow;
  const { diagnosis, selected, confidence } = draft;
  const [observations, setObservations] = useState("");
  const [reasoning, setReasoning] = useState("");
  const [feedback, setFeedback] = useState<CaseFeedback | null>(null);
  const [gradeMessage, setGradeMessage] = useState<string | null>(null);
  const [showLandmarks, setShowLandmarks] = useState(false);
  const [calipers, setCalipers] = useState(false);
  const [progress, setProgress] = useState<ProgressState>(emptyProgress);
  const [reviewMode, setReviewMode] = useState(false);
  const [checking, setChecking] = useState(false);
  const [libraryModality, setLibraryModality] = useState<ModalityId>("ekg");
  const [libraryCards, setLibraryCards] = useState<LibraryCard[]>([]);
  const [previewBanner, setPreviewBanner] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [landmarks, setLandmarks] = useState<{ pTimes: number[]; qrsTimes: number[] } | null>(null);

  useEffect(() => {
    setProgress(loadProgress());
    void loadCase("ekg", null, "beginner");
    void refreshStatus();
    // Load the first bank case once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (view !== "library") return;
    void fetch(`/api/practice/library?modality=${libraryModality}`)
      .then((response) => response.json())
      .then((data: { entries: LibraryCard[] }) => setLibraryCards(data.entries ?? []))
      .catch(() => setLibraryCards([]));
  }, [view, libraryModality]);

  const due = dueReview(progress);
  const reflectionStats = summarizeReflections(progress.history);
  const hasAnswer = hasDraftAnswer(draft, mode);
  const answerLocked = !practice || Boolean(feedback) || checking;

  function editDraft(patch: Partial<AnswerDraft>) {
    if (answerLocked) return;
    dispatchFlow({ type: "edit", stage, patch });
  }

  function changeMode(next: Mode) {
    if (stage !== "initial" || checking || feedback || mode === next) return;
    setMode(next);
    dispatchFlow({ type: "reset" });
  }

  function persist(next: ProgressState) {
    setProgress(next);
    saveProgress(next);
  }

  async function refreshStatus() {
    try {
      const response = await fetch("/api/practice/status");
      if (!response.ok) return;
      const data = (await response.json()) as { showPreviewBanner: boolean };
      setPreviewBanner(data.showPreviewBanner);
    } catch {
      setPreviewBanner(true);
    }
  }

  function resetAnswer() {
    dispatchFlow({ type: "reset" });
    setObservations("");
    setReasoning("");
    setFeedback(null);
    setGradeMessage(null);
    setShowLandmarks(false);
    setResult(null);
    setLandmarks(null);
  }

  async function loadCase(nextModality = modality, preferred?: string | null, nextDifficulty = difficulty) {
    resetAnswer();
    setPractice(null);
    setEmptyMessage(null);
    const params = new URLSearchParams({
      modality: nextModality,
      difficulty: nextDifficulty,
    });
    if (preferred) params.set("pattern", preferred);
    if (practice?.caseId) params.set("exclude", practice.caseId);
    const response = await fetch(`/api/practice/next?${params.toString()}`);
    const data = (await response.json()) as ServedCase & { empty?: boolean; message?: string; approvedCount?: number };
    if (!response.ok || data.empty) {
      setEmptyMessage(data.message ?? "No cases are available for this selection.");
      return;
    }
    setPractice(data);
    void refreshStatus();
  }

  function startReview() {
    const item = due[0] ?? progress.review[0];
    if (!item) return;
    const parsed = parseItemKey(item.key);
    if (!parsed) return;
    setReviewMode(true);
    setModality(parsed.modality);
    setView("practice");
    void loadCase(parsed.modality, parsed.itemId);
  }

  function continueToReasoning(capture: boolean) {
    if (answerLocked) return;
    dispatchFlow({ type: "advance", mode, capture });
  }

  async function checkAnswer() {
    if (!practice || feedback || checking || stage !== "final" || !hasAnswer) return;
    setChecking(true);
    try {
      const response = await fetch("/api/practice/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId: practice.caseId,
          mode,
          selected,
          diagnosis: mode === "mcq" && selected ? practice.choices.find((choice) => choice.id === selected)?.name ?? "" : diagnosis,
          observations,
          reasoning,
          initialAnswer,
          confidence,
        }),
      });
      const data = (await response.json()) as CheckResult & { error?: string };
      if (!response.ok) {
        setGradeMessage(data.error ?? "The answer could not be checked.");
        return;
      }
      if (!data.answered || !data.feedback || !data.itemId || !data.modality) {
        setGradeMessage(data.message);
        return;
      }
      setGradeMessage(data.message);
      setFeedback(data.feedback);
      setResult(data);
      setLandmarks(data.landmarks ?? null);
      persist(recordAttempt(progress, itemKey(data.modality, data.itemId), data.feedback.verdict === "correct", mode, data.feedback.scores.total, Date.now(), data.reflection));

      try {
        const explain = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId: practice.caseId,
          mode,
          selected,
          diagnosis: mode === "mcq" && selected ? practice.choices.find((choice) => choice.id === selected)?.name ?? "" : diagnosis,
          observations,
          reasoning,
        }),
        });
        if (explain.ok) {
          const explained = (await explain.json()) as CaseFeedback;
          if (explained.verdict === data.feedback.verdict && explained.itemName === data.feedback.itemName) {
            setFeedback(explained);
            return;
          }
        }
        setFeedback({ ...data.feedback, semanticAvailability: "unavailable" });
      } catch {
        setFeedback({ ...data.feedback, semanticAvailability: "unavailable" });
      }
    } catch {
      setGradeMessage("The answer could not be checked.");
    } finally {
      setChecking(false);
    }
  }

  const ekgSignal =
    practice?.modality === "ekg"
      ? ({
          ...(practice.signal as EcgDisplay),
          pTimes: landmarks?.pTimes,
          qrsTimes: landmarks?.qrsTimes,
        } satisfies EcgDisplay)
      : null;

  function interpretationInput() {
    const label = stage === "initial" ? "Initial interpretation" : "Final interpretation";
    return mode === "mcq" ? (
      <div className="choice-list" role="radiogroup" aria-label={label}>
        {(practice?.choices ?? []).map((choice) => (
          <button
            key={choice.id}
            type="button"
            role="radio"
            aria-checked={selected === choice.id}
            className={selected === choice.id ? "choice active" : "choice"}
            disabled={answerLocked}
            onClick={() => editDraft({ selected: choice.id })}
          >
            {choice.name}
          </button>
        ))}
      </div>
    ) : (
      <label>
        {label}
        <input
          value={diagnosis}
          onChange={(event) => editDraft({ diagnosis: event.target.value })}
          placeholder={modality === "ekg" ? "e.g. atrial fibrillation, AVNRT, CHB" : "e.g. 3 Hz spike-and-wave, eye blinks"}
          maxLength={INPUT_LIMITS.diagnosis}
          disabled={answerLocked}
        />
      </label>
    );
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

      {previewBanner ? (
        <p className="notice preview-banner" role="status">
          Preview: cases not yet clinician-verified. Unreviewed cases are labeled until a physician approves them.
        </p>
      ) : null}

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
                      disabled={checking}
                      onClick={() => {
                        setModality(entry.id);
                        setReviewMode(false);
                        void loadCase(entry.id);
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
                      disabled={checking}
                      onClick={() => {
                        setDifficulty(level);
                        setReviewMode(false);
                        if (level === "beginner") setMode("mcq");
                        void loadCase(modality, null, level);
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
                  <button type="button" className={mode === "mcq" ? "active" : ""} disabled={stage !== "initial" || Boolean(feedback) || checking} onClick={() => changeMode("mcq")}>
                    Multiple choice
                  </button>
                  <button type="button" className={mode === "free" ? "active" : ""} disabled={stage !== "initial" || Boolean(feedback) || checking} onClick={() => changeMode("free")}>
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
                {practice ? (
                  <span className={practice.verification.approved ? "verify-badge" : "unverified-badge"}>
                    {practice.verification.label}
                  </span>
                ) : null}
              </div>
              <div className="strip-actions">
                <button type="button" className={calipers ? "secondary active-toggle" : "secondary"} onClick={() => setCalipers((value) => !value)}>
                  {calipers ? "Hide calipers" : "Show calipers"}
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={checking}
                  onClick={() => {
                    setReviewMode(false);
                    void loadCase();
                  }}
                >
                  {modality === "ekg" ? "Next EKG case" : "Next EEG case"}
                </button>
                <button type="button" className="secondary" onClick={startReview} disabled={checking || progress.review.length === 0}>
                  Review missed ({due.length} due)
                </button>
              </div>
            </div>

            {ekgSignal ? <EcgStrip strip={ekgSignal} seconds={ekgSeconds} showLandmarks={showLandmarks} calipers={calipers} /> : null}
            {practice?.modality === "eeg" ? (
              <EegStrip record={practice.signal as EegDisplay} seconds={eegSeconds} sensitivity={sensitivity} calipers={calipers} />
            ) : null}
            {!practice && !emptyMessage ? <p>Preparing a case…</p> : null}
            {emptyMessage ? <p className="form-status">{emptyMessage}</p> : null}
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
            <h2>1. Initial interpretation</h2>
            {stage === "initial" ? (
              <>
                <p className="hint">Record your first impression before writing your reasoning. This step is optional and gives no grading feedback.</p>
                {interpretationInput()}
                <ConfidenceRating stage="initial" value={confidence} disabled={answerLocked} onChange={(value) => editDraft({ confidence: value })} />
                <div className="answer-actions">
                  <button type="button" onClick={() => continueToReasoning(true)} disabled={answerLocked || !hasAnswer}>Save initial interpretation &amp; continue</button>
                  <button type="button" className="secondary" onClick={() => continueToReasoning(false)} disabled={answerLocked}>Skip initial interpretation</button>
                </div>
              </>
            ) : (
              <>
                <div className="reflection-card" role="status">
                  {initialAnswer ? (
                    <>
                      <p><strong>{initialAnswer.mode === "mcq" ? practice?.choices.find((choice) => choice.id === initialAnswer.selected)?.name ?? initialAnswer.selected : initialAnswer.diagnosis}</strong></p>
                      <p>Initial confidence: <strong>{initialAnswer.confidence === null ? "Not rated" : initialAnswer.confidence + "%"}</strong></p>
                      <p className="hint">First impression saved. You can revise your final interpretation below.</p>
                    </>
                  ) : <p>First impression skipped.</p>}
                </div>
                <h2>2. Observations and reasoning</h2>
                <label>
                  Observations
                  <textarea
                    value={observations}
                    onChange={(event) => setObservations(event.target.value)}
                    placeholder={
                      modality === "ekg"
                        ? "Rate, regularity, P waves, PR interval, QRS width."
                        : "Background, symmetry, where activity is maximal, spikes, slowing, artifact."
                    }
                    rows={3}
                    maxLength={INPUT_LIMITS.observations}
                    disabled={answerLocked}
                  />
                </label>
                <label>
                  Reasoning
                  <textarea
                    value={reasoning}
                    onChange={(event) => setReasoning(event.target.value)}
                    placeholder="How those observations support the interpretation."
                    rows={3}
                    maxLength={INPUT_LIMITS.reasoning}
                    disabled={answerLocked}
                  />
                </label>
                <h2>3. Final interpretation</h2>
                <p className="hint">Keep or revise your answer based on what you observed. Rate your confidence again before checking, if you wish.</p>
                {interpretationInput()}
                <ConfidenceRating stage="final" value={confidence} disabled={answerLocked} onChange={(value) => editDraft({ confidence: value })} />
                <div className="answer-actions">
                  <button type="button" onClick={() => void checkAnswer()} disabled={answerLocked || !hasAnswer}>
                    {checking && !feedback ? "Checking..." : "Check your interpretation"}
                  </button>
                  {feedback ? (
                    <button
                      type="button"
                      className="secondary"
                      disabled={checking}
                      onClick={() => {
                        if (reviewMode) startReview();
                        else void loadCase();
                      }}
                    >
                      Next case
                    </button>
                  ) : null}
                </div>
              </>
            )}
            {gradeMessage && !feedback ? <p className="form-status">{gradeMessage}</p> : null}
          </section>

          {feedback && practice ? (
            <section className={`panel feedback-panel ${feedback.verdict}`} aria-live="polite">
              <p className="verdict">{feedback.verdict === "correct" ? "Correct" : "Not quite"}</p>
              <h2>{feedback.itemName}</h2>
              <p className={result?.verification?.approved ? "verify-badge" : "unverified-badge"}>
                {result?.verification?.label ?? practice.verification.label}
              </p>
              <p>{gradeMessage}</p>
              <h3>Built-in grade</h3>
              <p className="hint">The original rule-based score is kept separate from the provisional semantic assessment.</p>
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
              {result?.reflection ? (
                <div className="reflection-card">
                  <h3>Your reflection</h3>
                  <p>{reflectionMessage(result.reflection)}</p>
                  {result.reflection.initialConfidence !== null ? <p>Initial confidence: <strong>{result.reflection.initialConfidence}%</strong></p> : null}
                  {result.reflection.finalConfidence !== null ? <p>Final confidence: <strong>{result.reflection.finalConfidence}%</strong></p> : null}
                  <p className="hint">Confidence and revision history do not affect your grade.</p>
                </div>
              ) : null}
              <SemanticFeedback feedback={feedback} pending={checking && !feedback.semanticAvailability} />
              <h3>Key features on this record</h3>
              <ul>
                {(result?.feedback?.features ?? feedback.features).map((feature) => (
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
              <p>{result?.teachingNote ?? feedback.teaching}</p>
              <p className="hint">{result?.pitfall}</p>
              <h3>Your reasoning</h3>
              <p>{feedback.reasoningComment}</p>
              <PhysicianExplanation explanation={result?.physicianExplanation ?? null} />
              <p className="source-note">
                {feedback.source === "ai"
                  ? "The provisional skill assessment uses Google Gemini and the stored case reference. The interpretation and numerical score are decided by the built-in grader."
                  : "Explanation from EKGuide's built-in notes. Semantic grading needs a configured Gemini key and available quota."}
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
          <h3>Confidence and self-correction</h3>
          <p className="hint">Based on the most recent 40 attempts saved in this browser. Ratings are self-reported, not proof of clinical competency.</p>
          <div className="stat-row">
            <div><strong>{reflectionStats.meanConfidence === null ? "-" : reflectionStats.meanConfidence + "%"}</strong><span>Mean final confidence ({reflectionStats.rated} rated)</span></div>
            <div><strong>{reflectionStats.highConfidenceErrors}</strong><span>Incorrect with confidence at least 80%</span></div>
            <div><strong>{reflectionStats.selfCorrected}/{reflectionStats.assessedInitial}</strong><span>Incorrect to correct before feedback</span></div>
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
                      disabled={checking}
                      onClick={() => {
                        if (!parsed) return;
                        setReviewMode(true);
                        setModality(parsed.modality);
                        setView("practice");
                        void loadCase(parsed.modality, parsed.itemId);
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
            {(libraryCards.length > 0 ? libraryCards : libraryFor(libraryModality).map((item) => ({ ...item, caseId: null, verification: null, signal: null }))).map((item) => (
              <article key={item.id} className="panel">
                <h2>{item.name}</h2>
                <p>{item.summary}</p>
                {item.verification ? (
                  <p className={item.verification.approved ? "verify-badge" : "unverified-badge"}>{item.verification.label}</p>
                ) : (
                  <p className="hint">No learner-visible case for this pattern yet.</p>
                )}
                {item.signal && libraryModality === "ekg" ? (
                  <EcgStrip strip={item.signal as EcgDisplay} seconds={5} showLandmarks={false} />
                ) : null}
                {item.signal && libraryModality === "eeg" ? (
                  <EegStrip record={item.signal as EegDisplay} seconds={10} sensitivity={7} />
                ) : null}
                <ul>
                  {item.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
              </article>
            ))}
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
          <h3>How cases are verified</h3>
          <p>
            Practice cases come from a fixed case bank. Each case stores the tracing, answer key, key findings, and
            teaching note so the same record can be reviewed. Learners see a case only after the required physician
            approval. An approved case shows a badge such as “Verified by Dr. X, MD”.
          </p>
          <p>
            Until cases are approved, EKGuide can run in preview mode. Preview cases are labeled unverified and are not
            presented as clinician-approved teaching material. A physician explanation, when one has been added, appears
            after the learner answers.
          </p>
          <h3>AI feedback</h3>
          <p>
            Optional semantic skill assessments use Google Gemini to compare written observations and reasoning against the
            stored synthetic case findings. AI feedback is provisional; the final interpretation and numerical score are
            still decided by EKGuide&apos;s built-in grader. If the Gemini key is missing, the daily limit is reached, or a result
            cannot be validated, EKGuide shows its built-in explanation instead.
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
