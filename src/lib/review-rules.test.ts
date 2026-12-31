import { describe, expect, it } from "vitest";
import { contentEditResetsReview, learnerMaySeeCase, statusAfterDecision } from "./review-rules";

describe("review rules", () => {
  it("approves only after the required number of independent approvals", () => {
    expect(statusAfterDecision("approve", 1, 1)).toBe("approved");
    expect(statusAfterDecision("approve", 1, 2)).toBe("in_review");
    expect(statusAfterDecision("approve", 2, 2)).toBe("approved");
    expect(statusAfterDecision("request_changes", 1, 1)).toBe("needs_changes");
  });

  it("resets review when the signal or answer key changes", () => {
    expect(
      contentEditResetsReview({
        previousSignalHash: "a",
        nextSignalHash: "b",
        previousAnswerKey: "nsr",
        nextAnswerKey: "nsr",
      }),
    ).toBe(true);
    expect(
      contentEditResetsReview({
        previousSignalHash: "a",
        nextSignalHash: "a",
        previousAnswerKey: "nsr",
        nextAnswerKey: "nsr",
      }),
    ).toBe(false);
  });

  it("hides unapproved cases unless preview mode is on", () => {
    expect(learnerMaySeeCase("draft", false)).toBe(false);
    expect(learnerMaySeeCase("approved", false)).toBe(true);
    expect(learnerMaySeeCase("draft", true)).toBe(true);
  });
});
