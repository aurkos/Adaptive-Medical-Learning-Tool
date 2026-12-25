import { describe, expect, it } from "vitest";
import { gradeDiagnosis, gradeMultipleChoice } from "./grade";

describe("diagnosis grading", () => {
  it("accepts common synonyms and abbreviations", () => {
    expect(gradeDiagnosis("AFib", "afib").correct).toBe(true);
    expect(gradeDiagnosis("a-fib", "afib").correct).toBe(true);
    expect(gradeDiagnosis("atrial fibrillation", "afib").correct).toBe(true);
    expect(gradeDiagnosis("CHB", "avb3").correct).toBe(true);
    expect(gradeDiagnosis("complete heart block", "avb3").correct).toBe(true);
    expect(gradeDiagnosis("Wenckebach", "mobitz1").correct).toBe(true);
    expect(gradeDiagnosis("Mobitz I", "mobitz1").correct).toBe(true);
    expect(gradeDiagnosis("Mobitz 2", "mobitz2").correct).toBe(true);
    expect(gradeDiagnosis("SVT", "avnrt").correct).toBe(true);
    expect(gradeDiagnosis("AVNRT", "avnrt").correct).toBe(true);
    expect(gradeDiagnosis("WPW", "avrt").correct).toBe(true);
    expect(gradeDiagnosis("AVRT", "avrt").correct).toBe(true);
    expect(gradeDiagnosis("VTach", "vt").correct).toBe(true);
    expect(gradeDiagnosis("VFib", "vf").correct).toBe(true);
    expect(gradeDiagnosis("NSR", "nsr").correct).toBe(true);
    expect(gradeDiagnosis("1st degree AV block", "avb1").correct).toBe(true);
    expect(gradeDiagnosis("sinus brady", "sinus_brady").correct).toBe(true);
  });

  it("rejects a different named rhythm", () => {
    const result = gradeDiagnosis("atrial fibrillation", "avnrt");
    expect(result.correct).toBe(false);
    expect(result.matchedRhythm).toBe("afib");
  });

  it("does not accept a bare second-degree label", () => {
    const result = gradeDiagnosis("second degree AV block", "mobitz1");
    expect(result.correct).toBe(false);
    expect(result.ambiguous).toBe(true);
  });

  it("grades multiple choice exactly", () => {
    expect(gradeMultipleChoice("vt", "vt").correct).toBe(true);
    expect(gradeMultipleChoice("vf", "vt").correct).toBe(false);
    expect(gradeMultipleChoice(null, "vt").correct).toBe(false);
  });
});
