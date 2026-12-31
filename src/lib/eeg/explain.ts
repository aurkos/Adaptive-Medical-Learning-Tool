import { EEG_BY_ID, type EegPatternId } from "./patterns";
import type { GeneratedEeg } from "./generate";

function mentions(text: string, words: string[]): boolean {
  return words.some((word) => {
    let from = 0;
    while (from < text.length) {
      const index = text.indexOf(word, from);
      if (index < 0) return false;
      const before = text.slice(Math.max(0, index - 12), index);
      if (!/\b(no|not|without|absent)\b[\w\s-]{0,8}$/.test(before)) return true;
      from = index + word.length;
    }
    return false;
  });
}

export function eegContradictions(reasoning: string, pattern: EegPatternId): string[] {
  const text = reasoning.toLowerCase();
  if (!text.trim()) return [];
  const notes: string[] = [];
  if (pattern === "normal_awake" && mentions(text, ["spike", "seizure", "burst suppression", "slowing"])) {
    notes.push("This record is a normal awake pattern, not a spike, seizure, or slowing pattern.");
  }
  if (pattern === "eye_blink" && mentions(text, ["focal slowing", "seizure", "spike-and-wave", "spike and wave"])) {
    notes.push("The large frontal transients on this record are eye-blink artifact, not a seizure pattern.");
  }
  if (pattern === "muscle_artifact" && mentions(text, ["spike-and-wave", "spike and wave", "3 hz"])) {
    notes.push("The fast activity here is muscle artifact, not 3 Hz spike-and-wave.");
  }
  if (pattern === "focal_slowing" && mentions(text, ["generalized", "diffuse", "both sides equally"])) {
    notes.push("The slowing is focal, stronger on one side, not equally generalized.");
  }
  if (pattern === "generalized_slowing" && mentions(text, ["focal", "one side only", "left temporal only"])) {
    notes.push("The slowing on this record is widespread, not confined to one region.");
  }
  if (pattern === "burst_suppression" && mentions(text, ["normal", "continuous background"])) {
    notes.push("This record alternates bursts with suppression; the background is not continuous.");
  }
  if (pattern === "spike_wave_3hz" && mentions(text, ["focal spike", "muscle", "blink"])) {
    notes.push("The repeating complexes are generalized 3 Hz spike-and-wave, not a focal or artifact pattern.");
  }
  if (pattern === "focal_spikes" && mentions(text, ["generalized", "3 hz", "both hemispheres equally"])) {
    notes.push("The spikes are focal, maximal in the left temporal channels.");
  }
  if (pattern === "normal_sleep" && mentions(text, ["seizure", "spike-and-wave", "awake alpha"])) {
    notes.push("The spindles and K-complexes are normal sleep features.");
  }
  return notes;
}

export function commentOnEegReasoning(reasoning: string, record: GeneratedEeg, correct: boolean): string {
  const info = EEG_BY_ID[record.pattern];
  const notes = eegContradictions(reasoning, record.pattern);
  if (!reasoning.trim()) {
    return correct
      ? "The interpretation is right. Next time, name the background, where the activity is maximal, and whether any discharge or artifact is present."
      : "No reasoning was entered. Describe the background, symmetry, and the most distinctive waveform before naming the pattern.";
  }
  if (notes.length === 0) {
    return correct
      ? "Your reasoning lines up with the record. Keep tying the interpretation to location, frequency, and whether the finding is cerebral or artifact."
      : `This record shows ${info.name}. Compare your reasoning with these features: ${info.features.slice(0, 3).join("; ")}.`;
  }
  const lead = correct
    ? `The interpretation is correct for ${info.name}, but part of the reasoning needs a correction.`
    : `This record shows ${info.name}. The interpretation is incorrect, and the reasoning misses a defining feature.`;
  return `${lead} ${notes.join(" ")}`;
}
