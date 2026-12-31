import { describe, expect, it } from "vitest";
import { gradeEegDiagnosis } from "./grade";

describe("EEG grading", () => {
  it("accepts common pattern names", () => {
    expect(gradeEegDiagnosis("3 Hz spike-and-wave", "spike_wave_3hz").correct).toBe(true);
    expect(gradeEegDiagnosis("eye blink artifact", "eye_blink").correct).toBe(true);
    expect(gradeEegDiagnosis("burst suppression", "burst_suppression").correct).toBe(true);
    expect(gradeEegDiagnosis("posterior dominant rhythm", "normal_awake").correct).toBe(true);
    expect(gradeEegDiagnosis("muscle artifact", "muscle_artifact").correct).toBe(true);
  });

  it("rejects a different named pattern", () => {
    const result = gradeEegDiagnosis("generalized slowing", "focal_slowing");
    expect(result.correct).toBe(false);
    expect(result.matched).toBe("generalized_slowing");
  });
});
