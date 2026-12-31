import type { AnswerMode, InitialAnswer } from "./reflection";

export interface AnswerDraft {
  diagnosis: string;
  selected: string | null;
  confidence: number | null;
}

export interface ReflectionFlow {
  stage: "initial" | "final";
  draft: AnswerDraft;
  initialAnswer: InitialAnswer | null;
}

type FlowAction =
  | { type: "reset" }
  | { type: "edit"; stage: ReflectionFlow["stage"]; patch: Partial<AnswerDraft> }
  | { type: "advance"; mode: AnswerMode; capture: boolean };

export function emptyReflectionFlow(): ReflectionFlow {
  return { stage: "initial", draft: { diagnosis: "", selected: null, confidence: null }, initialAnswer: null };
}

export function hasDraftAnswer(draft: AnswerDraft, mode: AnswerMode): boolean {
  return mode === "mcq" ? Boolean(draft.selected) : Boolean(draft.diagnosis.trim());
}

export function reflectionFlowReducer(state: ReflectionFlow, action: FlowAction): ReflectionFlow {
  switch (action.type) {
    case "reset":
      return emptyReflectionFlow();
    case "edit": {
      // Ignore late input events from a stage that is no longer active.
      if (action.stage !== state.stage) return state;
      const { patch } = action;
      const changedAnswer =
        (patch.diagnosis !== undefined && patch.diagnosis !== state.draft.diagnosis) ||
        (patch.selected !== undefined && patch.selected !== state.draft.selected);
      return {
        ...state,
        draft: { ...state.draft, ...patch, ...(changedAnswer ? { confidence: null } : {}) },
      };
    }
    case "advance": {
      if (state.stage !== "initial" || (action.capture && !hasDraftAnswer(state.draft, action.mode))) return state;
      return {
        stage: "final",
        initialAnswer: action.capture ? { ...state.draft, mode: action.mode } : null,
        // Pre-fill the final answer, but always request a fresh confidence rating.
        draft: { ...state.draft, confidence: null },
      };
    }
  }
}
