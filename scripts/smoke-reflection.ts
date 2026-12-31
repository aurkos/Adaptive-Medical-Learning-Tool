import assert from "node:assert/strict";
import type { PGlite } from "@electric-sql/pglite";
import { emptyReflectionFlow, reflectionFlowReducer as reduce } from "../src/lib/reflection-flow";

async function run() {
  // Run against a fresh in-memory preview bank, never the learner's database.
  Object.assign(process.env, { NODE_ENV: "production", DATABASE_URL: "", CURSOR_APP_ID: "" });
  const { GET } = await import("../src/app/api/practice/next/route");
  const { POST } = await import("../src/app/api/practice/check/route");
  const { loadManifest } = await import("../src/lib/case-bank");
  const next = await GET(new Request("http://local/api/practice/next?modality=ekg&difficulty=beginner"));
  assert.equal(next.status, 200);
  const exercise = await next.json();
  assert.equal(exercise.empty, false);
  const entry = (await loadManifest()).cases.find((item) => item.id === exercise.caseId)!;
  const right = exercise.choices.find((choice: { id: string }) => choice.id === entry.patternId);
  const wrong = exercise.choices.find((choice: { id: string }) => choice.id !== entry.patternId);
  assert.ok(right && wrong);
  const final = { caseId: exercise.caseId, mode: "mcq", selected: right.id, diagnosis: right.name, observations: "", reasoning: "" };
  const check = async (body: unknown) => {
    const response = await POST(new Request("http://local/api/practice/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
    assert.equal(response.status, 200);
    return response.json();
  };
  let flow = reduce(emptyReflectionFlow(), { type: "edit", stage: "initial", patch: { selected: wrong.id } });
  flow = reduce(flow, { type: "edit", stage: "initial", patch: { confidence: 35 } });
  flow = reduce(flow, { type: "advance", mode: "mcq", capture: true });
  assert.equal(flow.draft.confidence, null);
  flow = reduce(flow, { type: "edit", stage: "final", patch: { selected: right.id } });
  flow = reduce(flow, { type: "edit", stage: "final", patch: { confidence: 90 } });
  const result = await check({ ...final, ...flow.draft, diagnosis: right.name, initialAnswer: flow.initialAnswer });
  assert.equal(result.correct, true);
  assert.equal(result.reflection.outcome, "self_corrected");
  assert.equal(result.reflection.initialConfidence, 35);
  assert.equal(result.reflection.finalConfidence, 90);
  const legacy = await check(final);
  assert.equal(legacy.correct, true);
  assert.equal(legacy.reflection, null);
  assert.deepEqual(legacy.feedback.scores, result.feedback.scores);
  const skipped = await check({ ...final, confidence: 0, initialAnswer: null });
  assert.equal(skipped.reflection.outcome, "not_captured");
  assert.equal(skipped.reflection.initialConfidence, null);
  assert.equal(skipped.reflection.finalConfidence, 0);
  const freeText = await check({ ...final, mode: "free", selected: null, confidence: null,
    initialAnswer: { mode: "free", diagnosis: wrong.name, selected: null, confidence: 25 },
  });
  assert.equal(freeText.correct, true);
  assert.equal(freeText.reflection.outcome, "self_corrected");
  assert.equal(freeText.reflection.initialConfidence, 25);
  assert.equal(freeText.reflection.finalConfidence, null);
  console.log("Direct practice API smoke test passed (MCQ revision, skip, free-text revision, legacy scoring):", result.reflection);
}
run()
  .finally(async () => {
    const cache = globalThis as unknown as { dbLocal?: Promise<PGlite> };
    const db = await cache.dbLocal;
    await db?.close();
  })
  .catch((error) => { console.error(error); process.exitCode = 1; });
