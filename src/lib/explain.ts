import { RHYTHM_BY_ID, type RhythmId } from "./rhythms";
import type { GeneratedStrip } from "./ecg/generate";

export interface FeedbackBundle {
  verdict: "correct" | "incorrect";
  rhythmName: string;
  features: string[];
  teaching: string;
  reasoningComment: string;
  measurements: string[];
  source: "builtin" | "ai";
}

function formatRate(rate: number | null): string {
  if (rate == null) return "not measurable";
  return `${Math.round(rate)}/min`;
}

export function measurementsFor(strip: GeneratedStrip): string[] {
  const lines = [
    `Ventricular rate: ${formatRate(strip.truth.ventricularRateBpm)}`,
    `Regularity: ${strip.rhythm === "vf" ? "chaotic" : strip.truth.regular ? "regular" : "irregular"}`,
  ];
  if (strip.truth.atrialRateBpm != null) {
    lines.push(`Atrial rate: ${formatRate(strip.truth.atrialRateBpm)}`);
  }
  if (strip.truth.prMs != null) {
    lines.push(`PR interval: ${Math.round(strip.truth.prMs)} ms`);
  }
  if (strip.truth.qrsDurationMs != null) {
    lines.push(`QRS duration: about ${strip.truth.qrsDurationMs} ms`);
  }
  return lines;
}

function mentions(text: string, words: string[]): boolean {
  return words.some((word) => text.includes(word));
}

export function commentOnReasoning(
  reasoning: string,
  strip: GeneratedStrip,
  correct: boolean,
): string {
  const text = reasoning.toLowerCase();
  if (!text.trim()) {
    return correct
      ? "The diagnosis is right. Next time, add the features you used: rate, regularity, P waves, PR interval, and QRS width."
      : "No reasoning was entered. Name the rate, whether the rhythm is regular, what the P waves are doing, and whether the QRS is narrow or wide.";
  }

  const notes: string[] = [];
  const saidIrregular = mentions(text, ["irregular", "irregularly"]);
  const saidRegular = mentions(text, ["regular"]) && !saidIrregular;
  const saidNoP = mentions(text, ["no p", "absent p", "without p", "p waves absent", "no visible p", "no visible p waves"]);
  const saidP =
    !saidNoP &&
    (mentions(text, ["p wave", "p-wave", "p waves", "p before", "p after"]) || /\bp\b/.test(text));
  const saidWide = mentions(text, ["wide", "broad qrs", "wide qrs", "wide complex"]);
  const saidNarrow = mentions(text, ["narrow"]);

  if (strip.rhythm !== "vf" && strip.truth.regular && saidIrregular) {
    notes.push("This strip is regular, so irregular R–R intervals are not present.");
  }
  if (!strip.truth.regular && strip.rhythm !== "vf" && saidRegular) {
    notes.push("This strip is not regular. Check several R–R intervals before calling it regular.");
  }
  if (strip.truth.pWaves === "upright" && saidNoP) {
    notes.push("Upright P waves are present before the QRS complexes on this strip.");
  }
  if ((strip.truth.pWaves === "absent" || strip.truth.pWaves === "fibrillatory") && saidP && !saidNoP) {
    notes.push("Organized P waves are not a reliable feature of this strip.");
  }
  if ((strip.truth.qrsDurationMs ?? 0) >= 120 && saidNarrow) {
    notes.push("The QRS complexes on this strip are wide, not narrow.");
  }
  if ((strip.truth.qrsDurationMs ?? 200) < 120 && saidWide) {
    notes.push("The QRS complexes on this strip are narrow.");
  }
  if (strip.rhythm === "aflutter" && !mentions(text, ["flutter", "sawtooth", "saw tooth"])) {
    notes.push("Look at the baseline: atrial flutter shows continuous flutter waves rather than a flat line.");
  }
  if (strip.rhythm === "avb1" && !mentions(text, ["pr", "first", "1st"])) {
    notes.push("The key measurement here is a PR interval longer than 200 ms with every P wave conducting.");
  }

  if (notes.length === 0) {
    const rate =
      strip.truth.ventricularRateBpm == null
        ? ""
        : ` The ventricular rate is about ${Math.round(strip.truth.ventricularRateBpm)}/min.`;
    return correct
      ? "Your reasoning lines up with the strip. Keep tying the diagnosis to rate, regularity, atrial activity, and QRS width."
      : `This strip is ${RHYTHM_BY_ID[strip.rhythm].name}.${rate} Compare your reasoning with these features: ${RHYTHM_BY_ID[strip.rhythm].features.slice(0, 3).join("; ")}.`;
  }

  const lead = correct
    ? `The diagnosis is correct for ${RHYTHM_BY_ID[strip.rhythm].name}, but part of the reasoning needs a correction.`
    : `This strip is ${RHYTHM_BY_ID[strip.rhythm].name}. The diagnosis is incorrect, and the reasoning misses a defining feature.`;
  return `${lead} ${notes.join(" ")}`;
}

export function buildBuiltinFeedback(
  strip: GeneratedStrip,
  correct: boolean,
  reasoning: string,
): FeedbackBundle {
  const info = RHYTHM_BY_ID[strip.rhythm];
  return {
    verdict: correct ? "correct" : "incorrect",
    rhythmName: info.name,
    features: strip.truth.keyFeatures.length > 0 ? strip.truth.keyFeatures : info.features,
    teaching: info.teaching,
    reasoningComment: commentOnReasoning(reasoning, strip, correct),
    measurements: measurementsFor(strip),
    source: "builtin",
  };
}

export function isRhythmId(value: string): value is RhythmId {
  return value in RHYTHM_BY_ID;
}
