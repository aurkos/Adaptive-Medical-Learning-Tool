import { describe, expect, it } from "vitest";
import { buildCaseFeedback, exampleCase } from "./modalities";
import { buildSemanticContext, semanticResponseSchema, validateSemanticAssessment } from "./semantic-assessment";

function fixture() {
  const practice = exampleCase("ekg", "nsr")!;
  const observations = "The spacing stays even, and the complexes are slim.";
  const reasoning = "I suspect a sinus pattern from the consistent timing.";
  const feedback = buildCaseFeedback(practice, true, observations, reasoning, "Correct");
  const context = buildSemanticContext({ practice, feedback, keyFindings: feedback.features, observations, reasoning, diagnosis: "Normal sinus rhythm" });
  const regularReference = context.references.find((ref) => ref.text.includes("Regularity:"))!;
  const response = {
    verdict: "correct",
    skills: context.rubric.map((skill) => skill.id === "regularity" ? {
      id: skill.id, status: "correct", source: "observations", quote: "spacing stays even", referenceId: regularReference.id,
    } : { id: skill.id, status: "not_addressed", source: "none", quote: "", referenceId: "none" }),
  };
  return { context, response };
}

describe("semantic grading contract", () => {
  it("uses fixed rubrics and case-specific reference facts, without keyword scores or signal samples", () => {
    const { context } = fixture();
    const request = JSON.stringify(context);
    expect(context.rubric.map((skill) => skill.id)).toContain("regularity");
    expect(semanticResponseSchema(context).properties.skills.minItems).toBe(6);
    expect(request).not.toContain('"scores"');
    expect(request).not.toContain('"samples"');
  });

  it("accepts a paraphrase assessment with literal student evidence and a real case reference", () => {
    const { context, response } = fixture();
    const assessment = validateSemanticAssessment(JSON.stringify(response), context)!;
    expect(assessment.skills.find((skill) => skill.id === "regularity")).toMatchObject({ status: "correct", evidence: { source: "observations", quote: "spacing stays even" }, reference: "Regularity: regular" });
    expect(assessment.skills.find((skill) => skill.id === "rate")).toMatchObject({ status: "not_addressed", evidence: null, reference: null });
  });

  it("rejects verdict changes, malformed JSON, missing or duplicate skill rows", () => {
    const { context, response } = fixture();
    expect(validateSemanticAssessment("not JSON", context)).toBeNull();
    expect(validateSemanticAssessment(JSON.stringify({ ...response, verdict: "incorrect" }), context)).toBeNull();
    expect(validateSemanticAssessment(JSON.stringify({ ...response, skills: response.skills.slice(1) }), context)).toBeNull();
    response.skills[0] = response.skills[1];
    expect(validateSemanticAssessment(JSON.stringify(response), context)).toBeNull();
  });

  it("rejects fabricated quotes, missing or made-up references, and unsupported wrong-skill claims", () => {
    const { context, response } = fixture();
    const index = response.skills.findIndex((skill) => skill.id === "regularity");
    const original = response.skills[index];
    for (const patch of [
      { quote: "not actually written" },
      { referenceId: "made-up" },
      { referenceId: "none" },
      { source: "reasoning" },
      { status: "not_addressed" },
    ]) {
      response.skills[index] = { ...original, ...patch };
      expect(validateSemanticAssessment(JSON.stringify(response), context)).toBeNull();
    }
    response.skills[index] = original;
    response.skills[0].status = "incorrect";
    expect(validateSemanticAssessment(JSON.stringify(response), context)).toBeNull();
  });

  it("supports partial and uncertain status without turning omissions into errors", () => {
    const { context, response } = fixture();
    const index = response.skills.findIndex((skill) => skill.id === "regularity");
    response.skills[index].status = "partial";
    response.skills[0].status = "uncertain";
    const assessment = validateSemanticAssessment(JSON.stringify(response), context)!;
    expect(assessment.skills[index].status).toBe("partial");
    expect(assessment.skills[0].status).toBe("uncertain");
  });

  it("provides a separate EEG rubric", () => {
    const practice = exampleCase("eeg", "normal_awake")!;
    const feedback = buildCaseFeedback(practice, false, "", "", "Incorrect");
    const context = buildSemanticContext({ practice, feedback, keyFindings: feedback.features, observations: "", reasoning: "", diagnosis: "" });
    expect(context.rubric.map((skill) => skill.id)).toContain("distribution");
    expect(context.rubric.map((skill) => skill.id)).not.toContain("qrs");
  });
});
