import { describe, expect, it } from "vitest";
import { buildReflection, parseConfidence, parseInitialAnswer, summarizeReflections } from "./reflection";
import { emptyProgress, recordAttempt } from "./progress";

describe("confidence and revision tracking", () => {
  it("does not confuse an unrated confidence with zero", () => {
    expect(parseConfidence(null)).toBeNull();
    expect(parseConfidence("80")).toBeNull();
    expect(parseConfidence(-1)).toBeNull();
    expect(parseConfidence(101)).toBeNull();
    expect(parseConfidence(0)).toBe(0);
    expect(parseConfidence(100)).toBe(100);
  });

  it("only accepts valid initial answers in the same mode", () => {
    const answer = { mode: "free", diagnosis: "example", selected: null, confidence: 40 };
    expect(parseInitialAnswer(answer, "free", 100)).toEqual(answer);
    expect(parseInitialAnswer(answer, "mcq", 100)).toBeNull();
    expect(parseInitialAnswer(answer, "free", 3)).toBeNull();
    expect(parseInitialAnswer({ ...answer, diagnosis: " " }, "free", 100)).toBeNull();
  });

  it("distinguishes self-correction, regression, and missing initial responses", () => {
    expect(buildReflection(true, 90, false, 40)?.outcome).toBe("self_corrected");
    expect(buildReflection(false, 90, true, 40)?.outcome).toBe("became_incorrect");
    expect(buildReflection(true, 80, true, 80)?.outcome).toBe("both_correct");
    expect(buildReflection(false, 30, false, 70)?.outcome).toBe("both_incorrect");
    expect(buildReflection(true, 0, null, null)?.outcome).toBe("not_captured");
    expect(buildReflection(true, null, null, null)).toBeNull();
  });

  it("preserves legacy attempts and stores no raw answer text", () => {
    const old = recordAttempt(emptyProgress(), "ekg:nsr", true, "free", 90, 1000);
    expect(old.history[0].reflection).toBeUndefined();
    const updated = recordAttempt(old, "ekg:nsr", true, "free", 80, 2000, buildReflection(true, 80, false, 20));
    expect(updated.history[0].reflection?.outcome).toBe("self_corrected");
    expect(updated.history[1].reflection).toBeUndefined();
    expect(updated.correct).toBe(2);
  });

  it("summarizes recent attempts, excluding unrated answers and honoring modality", () => {
    const history = [
      { key: "ekg:nsr", reflection: buildReflection(true, 80, false, 20)! },
      { key: "ekg:afib", reflection: buildReflection(false, 100, null, null)! },
      { key: "eeg:normal_awake", reflection: buildReflection(true, 20, false, null)! },
      { key: "ekg:nsr" },
    ];
    expect(summarizeReflections(history, "ekg")).toEqual({
      rated: 2, assessedInitial: 1, selfCorrected: 1, highConfidenceErrors: 1, meanConfidence: 90,
    });
  });
});
