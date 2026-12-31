import type { ModalityId } from "./modalities";

export type AnswerMode = "free" | "mcq";

export interface InitialAnswer {
  mode: AnswerMode;
  diagnosis: string;
  selected: string | null;
  confidence: number | null;
}

export interface AttemptReflection {
  initialCorrect: boolean | null;
  finalCorrect: boolean;
  initialConfidence: number | null;
  finalConfidence: number | null;
  outcome: "self_corrected" | "became_incorrect" | "both_correct" | "both_incorrect" | "not_captured";
}

// A confidence rating is optional; an explicit 0 is a valid rating.
export function parseConfidence(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100
    ? value
    : null;
}

export function parseInitialAnswer(
  value: unknown,
  mode: AnswerMode,
  maxDiagnosis: number,
): InitialAnswer | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  if (input.mode !== mode) return null;
  const diagnosis = typeof input.diagnosis === "string" ? input.diagnosis.trim() : "";
  const selected = typeof input.selected === "string" ? input.selected : null;
  if (diagnosis.length > maxDiagnosis || (selected !== null && selected.length > 100)) return null;
  if (mode === "free" ? !diagnosis : !selected) return null;
  return { mode, diagnosis, selected, confidence: parseConfidence(input.confidence) };
}

export function buildReflection(
  finalCorrect: boolean,
  finalConfidence: number | null,
  initialCorrect: boolean | null,
  initialConfidence: number | null,
): AttemptReflection | null {
  if (initialCorrect === null && finalConfidence === null) return null;
  const outcome = initialCorrect === null
    ? "not_captured"
    : initialCorrect
      ? finalCorrect ? "both_correct" : "became_incorrect"
      : finalCorrect ? "self_corrected" : "both_incorrect";
  return {
    initialCorrect,
    finalCorrect,
    initialConfidence: initialCorrect === null ? null : initialConfidence,
    finalConfidence,
    outcome,
  };
}

export function reflectionMessage(reflection: AttemptReflection): string {
  switch (reflection.outcome) {
    case "self_corrected": return "You revised an initially incorrect interpretation into a correct one before feedback.";
    case "became_incorrect": return "Your initial interpretation matched the reference, but your final answer did not. Review what changed your mind.";
    case "both_correct": return "Both your initial and final interpretations matched the reference.";
    case "both_incorrect": return "Neither interpretation matched the reference. Revisit the observations and reasoning.";
    default: return "Your final confidence was recorded alongside the result.";
  }
}

export function summarizeReflections(history: Array<{ key: string; reflection?: AttemptReflection }>, modality?: ModalityId) {
  const items = history
    .filter((attempt) => !modality || attempt.key.startsWith(modality + ":"))
    .flatMap((attempt) => attempt.reflection ? [attempt.reflection] : []);
  const rated = items.filter((item) => parseConfidence(item.finalConfidence) !== null);
  const initial = items.filter((item) => typeof item.initialCorrect === "boolean");
  return {
    rated: rated.length,
    assessedInitial: initial.length,
    selfCorrected: initial.filter((item) => item.outcome === "self_corrected").length,
    highConfidenceErrors: rated.filter((item) => !item.finalCorrect && item.finalConfidence! >= 80).length,
    meanConfidence: rated.length
      ? Math.round(rated.reduce((total, item) => total + item.finalConfidence!, 0) / rated.length)
      : null,
  };
}
