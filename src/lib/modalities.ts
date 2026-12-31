import { chooseRhythm, generateStrip, randomSeed, type GeneratedStrip } from "./ecg/generate";
import { buildBuiltinFeedback, commentOnReasoning, isRhythmId, measurementsFor } from "./explain";
import { gradeDiagnosis, gradeMultipleChoice } from "./grade";
import { chooseEegPattern, generateEeg, type GeneratedEeg } from "./eeg/generate";
import { commentOnEegReasoning, eegContradictions } from "./eeg/explain";
import { gradeEegDiagnosis } from "./eeg/grade";
import {
  EEG_BY_ID,
  EEG_DIFFICULTY_POOL,
  EEG_DISTRACTORS,
  EEG_PATTERNS,
  type EegPatternId,
} from "./eeg/patterns";
import { mulberry32, shuffle } from "./ecg/rng";
import {
  DIFFICULTY_POOL,
  MCQ_DISTRACTORS,
  RHYTHM_BY_ID,
  RHYTHMS,
  type Difficulty,
  type RhythmId,
} from "./rhythms";
import { scoreAttempt, type AttemptScore } from "./score";
import type { SemanticAssessment, SemanticAvailability } from "./semantic-assessment";

export type ModalityId = "ekg" | "eeg";

export interface LibraryEntry {
  id: string;
  name: string;
  summary: string;
  features: string[];
}

export interface CaseFeedback {
  verdict: "correct" | "incorrect";
  itemName: string;
  features: string[];
  teaching: string;
  reasoningComment: string;
  measurements: string[];
  source: "builtin" | "ai";
  scores: AttemptScore;
  gradeMessage: string;
  semanticAssessment?: SemanticAssessment;
  semanticAvailability?: SemanticAvailability;
}

export type PracticeCase =
  | { modality: "ekg"; itemId: RhythmId; seed: number; difficulty: Difficulty; strip: GeneratedStrip }
  | { modality: "eeg"; itemId: EegPatternId; seed: number; difficulty: Difficulty; record: GeneratedEeg };

const EKG_OBSERVATION_KEYWORDS: Record<RhythmId, string[]> = {
  nsr: ["regular", "p wave", "p waves", "60", "narrow", "sinus"],
  sinus_brady: ["slow", "under 60", "bradycardia", "p wave", "regular", "sinus"],
  sinus_tach: ["fast", "over 100", "tachycardia", "p wave", "regular", "sinus"],
  afib: ["irregular", "no p", "fibrillatory", "absent p"],
  aflutter: ["flutter", "sawtooth", "saw tooth", "regular"],
  avnrt: ["regular", "narrow", "fast", "no p", "svt"],
  avrt: ["regular", "narrow", "fast", "retrograde", "wpw"],
  vt: ["wide", "regular", "fast", "ventricular"],
  vf: ["chaotic", "irregular", "no qrs", "fibrillation"],
  avb1: ["pr", "long pr", "prolonged", "every p"],
  mobitz1: ["pr lengthens", "dropped", "wenckebach", "grouped"],
  mobitz2: ["dropped", "constant pr", "mobitz"],
  avb3: ["dissociated", "independent", "no relationship", "escape", "complete"],
};

export const MODALITIES: Array<{ id: ModalityId; label: string; blurb: string }> = [
  { id: "ekg", label: "EKG", blurb: "Single-lead rhythm strips" },
  { id: "eeg", label: "EEG", blurb: "Bipolar montage teaching records" },
];

export function isModalityId(value: string): value is ModalityId {
  return value === "ekg" || value === "eeg";
}

export function itemKey(modality: ModalityId, itemId: string): string {
  return `${modality}:${itemId}`;
}

export function libraryFor(modality: ModalityId): LibraryEntry[] {
  if (modality === "eeg") {
    return EEG_PATTERNS.map((pattern) => ({
      id: pattern.id,
      name: pattern.name,
      summary: pattern.summary,
      features: pattern.features,
    }));
  }
  return RHYTHMS.map((rhythm) => ({
    id: rhythm.id,
    name: rhythm.name,
    summary: rhythm.summary,
    features: rhythm.features,
  }));
}

export function itemName(modality: ModalityId, itemId: string): string {
  if (modality === "eeg" && itemId in EEG_BY_ID) return EEG_BY_ID[itemId as EegPatternId].name;
  if (modality === "ekg" && isRhythmId(itemId)) return RHYTHM_BY_ID[itemId].name;
  return itemId;
}

export function poolSize(modality: ModalityId, difficulty: Difficulty): number {
  return modality === "eeg" ? EEG_DIFFICULTY_POOL[difficulty].length : DIFFICULTY_POOL[difficulty].length;
}

export function makeCase(
  modality: ModalityId,
  difficulty: Difficulty,
  preferred?: string | null,
): PracticeCase {
  const seed = randomSeed();
  if (modality === "eeg") {
    const pattern = chooseEegPattern(
      difficulty,
      seed,
      preferred && preferred in EEG_BY_ID ? (preferred as EegPatternId) : null,
    );
    return {
      modality: "eeg",
      itemId: pattern,
      seed: seed ^ 0x9e3779b9,
      difficulty,
      record: generateEeg(pattern, difficulty, seed ^ 0x9e3779b9),
    };
  }
  const rhythm = chooseRhythm(
    difficulty,
    seed,
    preferred && isRhythmId(preferred) ? preferred : null,
  );
  const stripSeed = seed ^ 0x9e3779b9;
  return {
    modality: "ekg",
    itemId: rhythm,
    seed: stripSeed,
    difficulty,
    strip: generateStrip(rhythm, difficulty, stripSeed),
  };
}

export function exampleCase(modality: ModalityId, itemId: string): PracticeCase | null {
  return rebuildCase(modality, itemId, "beginner", 42);
}

export function rebuildCase(
  modality: ModalityId,
  itemId: string,
  difficulty: Difficulty,
  seed: number,
): PracticeCase | null {
  if (modality === "eeg" && itemId in EEG_BY_ID) {
    const pattern = itemId as EegPatternId;
    return { modality, itemId: pattern, seed, difficulty, record: generateEeg(pattern, difficulty, seed) };
  }
  if (modality === "ekg" && isRhythmId(itemId)) {
    return { modality, itemId, seed, difficulty, strip: generateStrip(itemId, difficulty, seed) };
  }
  return null;
}

export function choicesFor(practice: PracticeCase): Array<{ id: string; name: string }> {
  const rand = mulberry32(practice.seed ^ 0x51f2);
  if (practice.modality === "eeg") {
    const ids = shuffle(rand, [practice.itemId, ...EEG_DISTRACTORS[practice.itemId]]);
    return ids.map((id) => ({ id, name: EEG_BY_ID[id].name }));
  }
  const ids = shuffle(rand, [practice.itemId, ...MCQ_DISTRACTORS[practice.itemId]]);
  return ids.map((id) => ({ id, name: RHYTHM_BY_ID[id].name }));
}

export function gradeCase(
  practice: PracticeCase,
  mode: "free" | "mcq",
  diagnosis: string,
  selected: string | null,
): { correct: boolean; message: string; answered: boolean } {
  if (practice.modality === "eeg") {
    if (mode === "mcq") {
      if (!selected) return { correct: false, message: "Choose an answer before checking.", answered: false };
      const correct = selected === practice.itemId;
      return {
        correct,
        answered: true,
        message: correct
          ? "The interpretation matches the pattern on this record."
          : "That choice is not the pattern on this record.",
      };
    }
    const graded = gradeEegDiagnosis(diagnosis, practice.itemId);
    return { correct: graded.correct, message: graded.message, answered: diagnosis.trim().length > 0 };
  }

  if (mode === "mcq") {
    const graded = gradeMultipleChoice(
      selected && isRhythmId(selected) ? selected : null,
      practice.itemId,
    );
    return { correct: graded.correct, message: graded.message, answered: Boolean(selected) };
  }
  const graded = gradeDiagnosis(diagnosis, practice.itemId);
  return { correct: graded.correct, message: graded.message, answered: Boolean(graded.normalized) };
}

function ekgContradictions(reasoning: string, practice: Extract<PracticeCase, { modality: "ekg" }>): string[] {
  const comment = commentOnReasoning(reasoning, practice.strip, true);
  if (comment.includes("needs a correction") || comment.includes("not present") || comment.includes("not regular")) {
    return [comment];
  }
  return [];
}

export function buildCaseFeedback(
  practice: PracticeCase,
  correct: boolean,
  observations: string,
  reasoning: string,
  gradeMessage: string,
): CaseFeedback {
  if (practice.modality === "eeg") {
    const info = EEG_BY_ID[practice.itemId];
    const contradictions = eegContradictions(`${observations} ${reasoning}`, practice.itemId);
    return {
      verdict: correct ? "correct" : "incorrect",
      itemName: info.name,
      features: info.features,
      teaching: info.teaching,
      reasoningComment: commentOnEegReasoning(reasoning, practice.record, correct),
      measurements: [
        "Montage: longitudinal bipolar (double banana)",
        "Paper speed: 30 mm/s",
        "Sensitivity is set by the display control",
        info.family === "Artifact" ? "This record is an artifact pattern" : "This record is a cerebral teaching pattern",
      ],
      source: "builtin",
      gradeMessage,
      scores: scoreAttempt({
        answerCorrect: correct,
        observations,
        reasoning,
        observationKeywords: info.observationKeywords,
        reasoningKeywords: info.observationKeywords,
        contradictions,
      }),
    };
  }

  const builtin = buildBuiltinFeedback(practice.strip, correct, reasoning);
  return {
    verdict: builtin.verdict,
    itemName: builtin.rhythmName,
    features: builtin.features,
    teaching: builtin.teaching,
    reasoningComment: builtin.reasoningComment,
    measurements: measurementsFor(practice.strip),
    source: "builtin",
    gradeMessage,
    scores: scoreAttempt({
      answerCorrect: correct,
      observations,
      reasoning,
      observationKeywords: EKG_OBSERVATION_KEYWORDS[practice.itemId],
      reasoningKeywords: EKG_OBSERVATION_KEYWORDS[practice.itemId],
      contradictions: ekgContradictions(reasoning, practice),
    }),
  };
}

export function teachingPitfall(practice: PracticeCase): string {
  return practice.modality === "eeg" ? EEG_BY_ID[practice.itemId].pitfalls : RHYTHM_BY_ID[practice.itemId].pitfalls;
}
