"use client";

import { FormEvent, useState } from "react";

export function FeedbackForm({ context }: { context: string }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [role, setRole] = useState("student");
  const [comment, setComment] = useState("");
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setStatus(null);
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, role, comment, context, website }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setStatus(data.error ?? "Feedback could not be saved.");
      } else {
        setStatus("Thanks. Your feedback was saved for the EKGuide team.");
        setComment("");
      }
    } catch {
      setStatus("Feedback could not be saved. Try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <button type="button" className="text-button" onClick={() => setOpen(true)}>
        Send tester feedback
      </button>
      {open ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setOpen(false)}>
          <div
            className="modal"
            role="dialog"
            aria-labelledby="feedback-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="feedback-title">Tester feedback</h2>
            <p>Report a confusing strip, a grading miss, or a rating. Do not include patient information.</p>
            <form onSubmit={onSubmit}>
              <label>
                Rating
                <select value={rating} onChange={(event) => setRating(Number(event.target.value))}>
                  <option value={5}>5 — ready to use</option>
                  <option value={4}>4 — good, with small issues</option>
                  <option value={3}>3 — usable, needs work</option>
                  <option value={2}>2 — hard to use</option>
                  <option value={1}>1 — not usable yet</option>
                </select>
              </label>
              <label>
                I am a
                <select value={role} onChange={(event) => setRole(event.target.value)}>
                  <option value="student">Student</option>
                  <option value="instructor">Instructor</option>
                  <option value="clinician">Clinician</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label>
                Comment
                <textarea
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  rows={4}
                  required
                  minLength={8}
                  maxLength={2000}
                />
              </label>
              <label className="honeypot" aria-hidden="true">
                Website
                <input value={website} onChange={(event) => setWebsite(event.target.value)} tabIndex={-1} />
              </label>
              <div className="modal-actions">
                <button type="button" className="secondary" onClick={() => setOpen(false)}>
                  Close
                </button>
                <button type="submit" disabled={sending}>
                  {sending ? "Sending…" : "Submit feedback"}
                </button>
              </div>
              {status ? <p className="form-status">{status}</p> : null}
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
