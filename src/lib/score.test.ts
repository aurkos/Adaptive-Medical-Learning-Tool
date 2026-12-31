import { describe, expect, it } from "vitest";
import { scoreAttempt } from "./score";

describe("separate scoring", () => {
  it("scores observations, reasoning, and the final answer separately", () => {
    const score = scoreAttempt({
      answerCorrect: true,
      observations: "irregular rhythm with no p waves",
      reasoning: "The irregularly irregular rhythm and absent P waves support atrial fibrillation.",
      observationKeywords: ["irregular", "no p", "fibrillatory"],
      reasoningKeywords: ["irregular", "no p", "fibrillatory"],
      contradictions: [],
    });
    expect(score.answer.points).toBe(50);
    expect(score.observations.points).toBeGreaterThan(0);
    expect(score.reasoning.points).toBeGreaterThan(0);
    expect(score.total).toBe(score.observations.points + score.reasoning.points + score.answer.points);
  });

  it("gives no observation points when observations are blank", () => {
    const score = scoreAttempt({
      answerCorrect: false,
      observations: "",
      reasoning: "",
      observationKeywords: ["alpha", "posterior"],
      reasoningKeywords: ["alpha"],
      contradictions: [],
    });
    expect(score.observations.points).toBe(0);
    expect(score.reasoning.points).toBe(0);
    expect(score.answer.points).toBe(0);
  });
});
