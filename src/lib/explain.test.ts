import { describe, expect, it } from "vitest";
import { generateStrip } from "./ecg/generate";
import { commentOnReasoning } from "./explain";

describe("reasoning comments", () => {
  it("corrects a claim of irregularity on a regular strip", () => {
    const strip = generateStrip("avnrt", "beginner", 42);
    const comment = commentOnReasoning("irregular rhythm with no p waves", strip, false);
    expect(comment.toLowerCase()).toContain("regular");
  });

  it("does not reuse an unrelated pitfall when the reasoning is plausible but the rate is wrong", () => {
    const strip = generateStrip("sinus_brady", "beginner", 42);
    const comment = commentOnReasoning("Regular rhythm, P before every QRS, PR normal, narrow QRS", strip, false);
    expect(comment).toContain("Sinus bradycardia");
    expect(comment.toLowerCase()).not.toContain("complete heart block");
  });
});
