import { describe, expect, it } from "vitest";
import { emptyReflectionFlow, reflectionFlowReducer as reduce, hasDraftAnswer } from "./reflection-flow";

describe("two-stage reflection flow", () => {
  it("captures an immutable initial interpretation and independently rated final draft", () => {
    let state = reduce(emptyReflectionFlow(), { type: "edit", stage: "initial", patch: { selected: "afib" } });
    state = reduce(state, { type: "edit", stage: "initial", patch: { confidence: 0 } });
    state = reduce(state, { type: "advance", mode: "mcq", capture: true });
    expect(state.stage).toBe("final");
    expect(state.initialAnswer).toEqual({ mode: "mcq", diagnosis: "", selected: "afib", confidence: 0 });
    expect(state.draft).toEqual({ diagnosis: "", selected: "afib", confidence: null });
    state = reduce(state, { type: "edit", stage: "final", patch: { selected: "nsr" } });
    state = reduce(state, { type: "edit", stage: "final", patch: { confidence: 90 } });
    expect(state.initialAnswer?.selected).toBe("afib");
    expect(state.initialAnswer?.confidence).toBe(0);
    expect(state.draft).toEqual({ diagnosis: "", selected: "nsr", confidence: 90 });
  });

  it("supports free text and does not require an initial rating", () => {
    let state = reduce(emptyReflectionFlow(), { type: "edit", stage: "initial", patch: { diagnosis: " first read " } });
    expect(hasDraftAnswer(state.draft, "free")).toBe(true);
    state = reduce(state, { type: "advance", mode: "free", capture: true });
    state = reduce(state, { type: "edit", stage: "final", patch: { diagnosis: "revised interpretation" } });
    expect(state.initialAnswer?.diagnosis).toBe(" first read ");
    expect(state.initialAnswer?.confidence).toBeNull();
    expect(state.draft.diagnosis).toBe("revised interpretation");
  });

  it("allows skipping the first impression without inventing a reflection rating", () => {
    const state = reduce(emptyReflectionFlow(), { type: "advance", mode: "free", capture: false });
    expect(state.stage).toBe("final");
    expect(state.initialAnswer).toBeNull();
    expect(state.draft.confidence).toBeNull();
    expect(hasDraftAnswer(state.draft, "free")).toBe(false);
  });

  it("keeps final edits from retroactively capturing an initial answer", () => {
    let state = reduce(emptyReflectionFlow(), { type: "advance", mode: "mcq", capture: false });
    state = reduce(state, { type: "edit", stage: "final", patch: { selected: "nsr" } });
    expect(reduce(state, { type: "advance", mode: "mcq", capture: true })).toBe(state);
    expect(reduce(state, { type: "edit", stage: "initial", patch: { confidence: 90 } })).toBe(state);
  });

  it("requires a nonempty answer before capture and clears stale confidence when the answer changes", () => {
    const empty = emptyReflectionFlow();
    expect(reduce(empty, { type: "advance", mode: "free", capture: true })).toBe(empty);
    let state = reduce(empty, { type: "edit", stage: "initial", patch: { selected: "afib" } });
    state = reduce(state, { type: "edit", stage: "initial", patch: { confidence: 80 } });
    state = reduce(state, { type: "edit", stage: "initial", patch: { selected: "nsr" } });
    expect(state.draft.confidence).toBeNull();
    expect(reduce(state, { type: "reset" })).toEqual(empty);
  });
});
