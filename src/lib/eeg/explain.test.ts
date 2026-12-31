import { describe, expect, it } from "vitest";
import { generateEeg } from "./generate";
import { commentOnEegReasoning, eegContradictions } from "./explain";

describe("EEG reasoning comments", () => {
  it("does not treat a negated spike mention as a contradiction", () => {
    expect(eegContradictions("posterior alpha and no spikes", "normal_awake")).toEqual([]);
  });

  it("flags a claimed spike pattern on a normal awake record", () => {
    const notes = eegContradictions("there are spikes and a seizure", "normal_awake");
    expect(notes[0]).toContain("normal awake");
  });

  it("names the actual pattern when the answer is wrong", () => {
    const record = generateEeg("eye_blink", "beginner", 4);
    const comment = commentOnEegReasoning("slow waves everywhere", record, false);
    expect(comment).toContain("Eye-blink artifact");
  });
});
