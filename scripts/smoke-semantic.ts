import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";

async function run() {
  // Test the actual route using an in-memory database and an intercepted AI
  // transport. Never read a real key, contact Google, or mutate the local bank.
  Object.assign(process.env, { NODE_ENV: "production", DATABASE_URL: "", CURSOR_APP_ID: "", GEMINI_API_KEY: "" });
  const { GET } = await import("../src/app/api/practice/next/route");
  const { POST } = await import("../src/app/api/explain/route");
  const exercise = await (await GET(new Request("http://local/api/practice/next?modality=ekg&difficulty=beginner&pattern=nsr"))).json();
  assert.equal(exercise.empty, false);
  const baseline = { caseId: exercise.caseId, mode: "mcq", selected: "nsr", diagnosis: "Normal sinus rhythm", observations: "The spacing stays even.", reasoning: "" };
  const explain = async (payload: unknown) => {
    const response = await POST(new Request("http://local/api/explain", { method: "POST", body: JSON.stringify(payload) }));
    assert.equal(response.status, 200);
    return response.json();
  };
  const noKey = await explain(baseline);
  assert.equal(noKey.semanticAvailability, "not_configured");
  assert.equal(noKey.source, "builtin");
  assert.equal((await explain({ ...baseline, observations: "" })).semanticAvailability, "no_written_response");

  process.env.GEMINI_API_KEY = "mock-only-not-a-real-key";
  const originalFetch = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = async (url, options) => {
      assert.match(String(url), /^https:\/\/generativelanguage\.googleapis\.com\//);
      calls++;
      const request = JSON.parse(String(options?.body));
      assert.equal(request.generationConfig.responseMimeType, "application/json");
      const context = JSON.parse(request.contents[0].parts[0].text);
      assert.equal(context.learner.observations, baseline.observations);
      assert.equal(context.verdict, "correct");
      assert.equal(context.scores, undefined);
      const regular = context.references.find((ref: { text: string }) => ref.text === "Regularity: regular");
      assert.ok(regular);
      const output = {
        verdict: context.verdict,
        skills: context.rubric.map((skill: { id: string }) => skill.id === "regularity" ? {
          id: skill.id, status: "correct", source: "observations", quote: calls === 1 ? "spacing stays even" : "fabricated quote", referenceId: regular.id,
        } : { id: skill.id, status: "not_addressed", source: "none", quote: "", referenceId: "none" }),
      };
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(output) }] } }] });
    };
    const assessed = await explain(baseline);
    assert.equal(assessed.semanticAvailability, "assessed");
    assert.equal(assessed.source, "ai");
    assert.equal(assessed.semanticAssessment.skills.find((skill: { id: string }) => skill.id === "regularity").status, "correct");
    assert.deepEqual(assessed.scores, noKey.scores);
    const rejected = await explain(baseline);
    assert.equal(rejected.semanticAvailability, "unavailable");
    assert.equal(rejected.source, "builtin");
    assert.equal(rejected.semanticAssessment, undefined);
    assert.equal(calls, 2);
    console.log("Semantic route smoke test passed (no key, no text, validated mock AI, rejected fabricated evidence; built-in scores preserved).");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

run().finally(async () => {
  const cache = globalThis as unknown as { dbLocal?: Promise<PGlite> };
  await (await cache.dbLocal)?.close();
}).catch((error) => { console.error(error); process.exitCode = 1; });
