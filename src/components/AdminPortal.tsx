"use client";

import { FormEvent, useEffect, useState } from "react";

interface Overview {
  previewMode: boolean;
  requiredApprovals: number;
  approvedCount: number;
  totalCases: number;
  coverage: Array<{
    modality: string;
    patternName: string;
    total: number;
    draft: number;
    in_review: number;
    approved: number;
    needs_changes: number;
  }>;
  reviewers: Array<{
    id: string;
    reviewer_name: string;
    reviewer_credentials: string;
    revoked_at: string | null;
    last_used_at: string | null;
  }>;
  activity: Array<{ reviewer_name: string; reviews: string; approvals: string; last_review: string | null }>;
}

export function AdminPortal() {
  const [signedIn, setSignedIn] = useState(false);
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [name, setName] = useState("");
  const [credentials, setCredentials] = useState("MD");
  const [invite, setInvite] = useState<{ code: string; link: string; name: string } | null>(null);

  async function load() {
    const response = await fetch("/api/admin/overview");
    if (!response.ok) {
      setSignedIn(false);
      return;
    }
    setOverview((await response.json()) as Overview);
    setSignedIn(true);
  }

  useEffect(() => {
    void load();
  }, []);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "Sign-in failed.");
      return;
    }
    setKey("");
    await load();
  }

  if (!signedIn) {
    return (
      <main className="app-shell">
        <section className="panel">
          <p className="eyebrow">Admin</p>
          <h1>Review administration</h1>
          <p>Enter the review admin key. This page is not public.</p>
          <form onSubmit={(event) => void signIn(event)}>
            <label>
              Admin key
              <input type="password" value={key} onChange={(event) => setKey(event.target.value)} autoComplete="off" />
            </label>
            <button type="submit">Open admin view</button>
          </form>
          {error ? <p className="form-status">{error}</p> : null}
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Admin</p>
          <h1>Review administration</h1>
        </div>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            void fetch("/api/review/logout", { method: "POST" }).then(() => setSignedIn(false));
          }}
        >
          Sign out
        </button>
      </header>

      {overview ? (
        <>
          <section className="panel">
            <p>
              {overview.approvedCount} of {overview.totalCases} cases approved.
            </p>
            <label className="landmark-toggle">
              <input
                type="checkbox"
                checked={overview.previewMode}
                onChange={(event) => {
                  void fetch("/api/admin/settings", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ previewMode: event.target.checked }),
                  }).then(() => load());
                }}
              />
              Preview mode: serve unreviewed cases labeled as unverified
            </label>
            <label>
              Required independent approvals
              <select
                value={overview.requiredApprovals}
                onChange={(event) => {
                  void fetch("/api/admin/settings", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ requiredApprovals: Number(event.target.value) }),
                  }).then(() => load());
                }}
              >
                <option value={1}>1</option>
                <option value={2}>2</option>
              </select>
            </label>
            <a className="secondary button-link" href="/api/admin/export">
              Export review log CSV
            </a>
          </section>

          <section className="panel">
            <h2>Invite a reviewer</h2>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void fetch("/api/admin/invites", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name, credentials }),
                }).then(async (response) => {
                  const data = (await response.json()) as { error?: string; code: string; link: string; name: string };
                  if (!response.ok) {
                    setError(data.error ?? "Could not issue the invite.");
                    return;
                  }
                  setInvite(data);
                  setName("");
                  await load();
                });
              }}
            >
              <label>
                Physician name
                <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Dr. Jane Smith" />
              </label>
              <label>
                Credentials
                <input value={credentials} onChange={(event) => setCredentials(event.target.value)} placeholder="MD" />
              </label>
              <button type="submit">Issue invite</button>
            </form>
            {invite ? (
              <p className="form-status">
                Invite for {invite.name}: code <strong>{invite.code}</strong>. Link: {invite.link}. Copy this now; the
                code is not stored in readable form.
              </p>
            ) : null}
            {error ? <p className="form-status">{error}</p> : null}
          </section>

          <section className="panel">
            <h2>Coverage by pattern</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Pattern</th>
                    <th>Total</th>
                    <th>Draft</th>
                    <th>In review</th>
                    <th>Approved</th>
                    <th>Needs changes</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.coverage.map((row) => (
                    <tr key={`${row.modality}-${row.patternName}`}>
                      <td>
                        {row.modality.toUpperCase()} · {row.patternName}
                      </td>
                      <td>{row.total}</td>
                      <td>{row.draft}</td>
                      <td>{row.in_review}</td>
                      <td>{row.approved}</td>
                      <td>{row.needs_changes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <h2>Reviewer activity</h2>
            <ul className="review-list">
              {overview.reviewers.map((reviewer) => (
                <li key={reviewer.id}>
                  <span>
                    {reviewer.reviewer_name}, {reviewer.reviewer_credentials}
                    {reviewer.revoked_at ? " · revoked" : ""}
                  </span>
                  <span>{reviewer.last_used_at ? "Signed in" : "Not used yet"}</span>
                  {!reviewer.revoked_at ? (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => {
                        void fetch(`/api/admin/invites/${reviewer.id}/revoke`, { method: "POST" }).then(() => load());
                      }}
                    >
                      Revoke
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
            <h3>Decisions</h3>
            <ul>
              {overview.activity.map((row) => (
                <li key={row.reviewer_name}>
                  {row.reviewer_name}: {row.reviews} reviews, {row.approvals} approvals
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </main>
  );
}
