"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { EcgStrip } from "@/components/EcgStrip";
import { EegStrip } from "@/components/EegStrip";
import { PhysicianExplanation } from "@/components/PhysicianExplanation";
import type { GeneratedStrip } from "@/lib/ecg/generate";
import type { GeneratedEeg } from "@/lib/eeg/generate";

interface CaseSummary {
  id: string;
  modality: "ekg" | "eeg";
  patternName: string;
  difficulty: string;
  status: string;
  version: number;
  approvals: number;
}

interface CaseDetail {
  case: {
    id: string;
    modality: "ekg" | "eeg";
    patternName: string;
    difficulty: string;
    status: string;
    version: number;
    answerName: string;
    keyFindings: string[];
    teachingNote: string;
    pitfall: string;
    physicianName: string | null;
    physicianCredentials: string | null;
    explanationText: string | null;
    explanationVideoUrl: string | null;
    hasExplanationFile: boolean;
  };
  signal: GeneratedStrip | GeneratedEeg;
  requiredApprovals: number;
  reviews: Array<{
    reviewer_name: string;
    reviewer_credentials: string;
    decision: string;
    comments: string;
    created_at: string;
    case_version: number;
  }>;
  embedUrl: string | null;
  reviewer: { role: string; name: string; credentials: string };
}

export function ReviewPortal() {
  const [signedIn, setSignedIn] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [requiredApprovals, setRequiredApprovals] = useState(1);
  const [filter, setFilter] = useState("all");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CaseDetail | null>(null);
  const [note, setNote] = useState("");
  const [comments, setComments] = useState("");
  const [explanation, setExplanation] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const invite = new URLSearchParams(window.location.search).get("invite");
    if (invite) setCode(invite);
    void fetch("/api/review/session")
      .then(async (response) => {
        if (!response.ok) return;
        setSignedIn(true);
        await loadCases();
      })
      .catch(() => undefined);
  }, []);

  async function loadCases() {
    const response = await fetch("/api/review/cases");
    if (!response.ok) {
      setSignedIn(false);
      return;
    }
    const data = (await response.json()) as { cases: CaseSummary[]; requiredApprovals: number };
    setCases(data.cases);
    setRequiredApprovals(data.requiredApprovals);
  }

  async function openCase(id: string) {
    setActiveId(id);
    setStatusMessage(null);
    const response = await fetch(`/api/review/cases/${id}`);
    if (!response.ok) {
      setError("That case could not be opened.");
      return;
    }
    const data = (await response.json()) as CaseDetail;
    setDetail(data);
    setNote(data.case.teachingNote);
    setComments("");
    setExplanation(data.case.explanationText ?? "");
    setVideoUrl(data.case.explanationVideoUrl ?? "");
    setFile(null);
    await loadCases();
  }

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const response = await fetch("/api/review/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "Sign-in failed.");
      return;
    }
    setSignedIn(true);
    await loadCases();
  }

  const visible = useMemo(
    () => cases.filter((entry) => filter === "all" || entry.status === filter || entry.modality === filter),
    [cases, filter],
  );

  if (!signedIn) {
    return (
      <main className="app-shell">
        <section className="panel">
          <p className="eyebrow">Reviewer portal</p>
          <h1>Case review</h1>
          <p>This page is for invited physician reviewers. Enter the access code from your invite.</p>
          <form onSubmit={(event) => void signIn(event)}>
            <label>
              Access code
              <input value={code} onChange={(event) => setCode(event.target.value)} autoComplete="off" />
            </label>
            <button type="submit">Open review portal</button>
          </form>
          {error ? <p className="form-status">{error}</p> : null}
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell review-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Reviewer portal</p>
          <h1>Case review</h1>
        </div>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            void fetch("/api/review/logout", { method: "POST" }).then(() => {
              setSignedIn(false);
              setDetail(null);
            });
          }}
        >
          Sign out
        </button>
      </header>
      <p className="notice">
        Review the stored tracing, answer key, findings, and teaching note. Approvals needed per case: {requiredApprovals}.
      </p>

      <div className="review-layout">
        <section className="panel">
          <div className="segmented">
            {["all", "ekg", "eeg", "draft", "in_review", "approved", "needs_changes"].map((value) => (
              <button key={value} type="button" className={filter === value ? "active" : ""} onClick={() => setFilter(value)}>
                {value.replace("_", " ")}
              </button>
            ))}
          </div>
          <ul className="review-list review-case-list">
            {visible.map((entry) => (
              <li key={entry.id}>
                <button type="button" className={activeId === entry.id ? "text-button active" : "text-button"} onClick={() => void openCase(entry.id)}>
                  {entry.id} · {entry.patternName}
                </button>
                <span>
                  {entry.status.replace("_", " ")} · {entry.approvals}/{requiredApprovals}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {detail ? (
          <section className="panel review-detail">
            <h2>
              {detail.case.id} · {detail.case.patternName}
            </h2>
            <p>
              Version {detail.case.version} · {detail.case.status.replace("_", " ")} · {detail.case.difficulty}
            </p>
            {detail.case.modality === "ekg" ? (
              <EcgStrip strip={detail.signal as GeneratedStrip} seconds={10} showLandmarks calipers />
            ) : (
              <EegStrip record={detail.signal as GeneratedEeg} seconds={30} sensitivity={7} calipers />
            )}
            <h3>Answer key</h3>
            <p>{detail.case.answerName}</p>
            <h3>Key findings</h3>
            <ul>
              {detail.case.keyFindings.map((finding) => (
                <li key={finding}>{finding}</li>
              ))}
            </ul>
            <p className="hint">{detail.case.pitfall}</p>
            <label>
              Teaching note
              <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={5} />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                void fetch(`/api/review/cases/${detail.case.id}/note`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ teachingNote: note }),
                }).then(async (response) => {
                  const data = (await response.json()) as { error?: string };
                  setStatusMessage(response.ok ? "Teaching note saved." : data.error ?? "Could not save the note.");
                });
              }}
            >
              Save teaching note
            </button>

            <h3>Physician explanation</h3>
            <label>
              Explanation text
              <textarea value={explanation} onChange={(event) => setExplanation(event.target.value)} rows={4} />
            </label>
            <label>
              YouTube or unlisted link
              <input value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder="https://youtu.be/..." />
            </label>
            <label>
              Or upload MP4/WebM, up to 8 MB
              <input type="file" accept="video/mp4,video/webm" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                const form = new FormData();
                form.set("text", explanation);
                form.set("videoUrl", videoUrl);
                if (file) form.set("file", file);
                void fetch(`/api/review/cases/${detail.case.id}/explanation`, { method: "POST", body: form }).then(async (response) => {
                  const data = (await response.json()) as { error?: string };
                  if (response.ok) {
                    await openCase(detail.case.id);
                    setStatusMessage("Physician explanation saved.");
                  } else {
                    setStatusMessage(data.error ?? "Could not save the explanation.");
                  }
                });
              }}
            >
              Save physician explanation
            </button>
            <PhysicianExplanation
              explanation={
                detail.case.explanationText || detail.embedUrl || detail.case.hasExplanationFile
                  ? {
                      name: detail.case.physicianName,
                      credentials: detail.case.physicianCredentials,
                      text: detail.case.explanationText,
                      embedUrl: detail.embedUrl,
                      fileUrl: detail.case.hasExplanationFile ? `/api/practice/media/${detail.case.id}` : null,
                    }
                  : null
              }
            />

            <label>
              Review comments
              <textarea value={comments} onChange={(event) => setComments(event.target.value)} rows={3} />
            </label>
            <div className="answer-actions">
              <button
                type="button"
                onClick={() => {
                  void fetch(`/api/review/cases/${detail.case.id}/decision`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ decision: "approve", comments }),
                  }).then(async (response) => {
                    const data = (await response.json()) as { error?: string; status?: string };
                    if (response.ok) {
                      await openCase(detail.case.id);
                      setStatusMessage(`Recorded approval. Status: ${data.status}.`);
                    } else {
                      setStatusMessage(data.error ?? "Could not approve.");
                    }
                  });
                }}
              >
                Approve case
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  void fetch(`/api/review/cases/${detail.case.id}/decision`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ decision: "request_changes", comments }),
                  }).then(async (response) => {
                    const data = (await response.json()) as { error?: string };
                    if (response.ok) {
                      await openCase(detail.case.id);
                      setStatusMessage("Changes requested.");
                    } else {
                      setStatusMessage(data.error ?? "Could not request changes.");
                    }
                  });
                }}
              >
                Request changes
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  const index = visible.findIndex((entry) => entry.id === detail.case.id);
                  const next = visible[index + 1] ?? visible[0];
                  if (next) void openCase(next.id);
                }}
              >
                Next case
              </button>
            </div>
            {statusMessage ? <p className="form-status">{statusMessage}</p> : null}
            <h3>Review history</h3>
            <ul>
              {detail.reviews.map((review) => (
                <li key={`${review.created_at}-${review.reviewer_name}-${review.decision}`}>
                  {review.reviewer_name}, {review.reviewer_credentials}: {review.decision.replace("_", " ")}
                  {review.comments ? ` — ${review.comments}` : ""}
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <section className="panel">
            <p>Choose a case to review the tracing at full length.</p>
          </section>
        )}
      </div>
    </main>
  );
}
