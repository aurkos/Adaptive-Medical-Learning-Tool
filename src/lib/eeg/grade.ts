import { EEG_PATTERNS, type EegPatternId } from "./patterns";

const SYNONYMS: Record<EegPatternId, string[]> = {
  normal_awake: [
    "normal awake",
    "normal awake eeg",
    "posterior dominant rhythm",
    "normal posterior dominant rhythm",
    "normal alpha",
    "awake alpha",
    "normal waking eeg",
    "pdr",
  ],
  normal_sleep: ["normal sleep", "sleep spindles", "k complexes", "k-complexes", "stage n2", "n2 sleep", "sleep features"],
  focal_slowing: ["focal slowing", "focal slow", "left temporal slowing", "temporal slowing", "focal delta"],
  generalized_slowing: ["generalized slowing", "diffuse slowing", "generalized slow", "diffuse slow"],
  spike_wave_3hz: [
    "3 hz spike and wave",
    "3 hz spike wave",
    "3hz spike and wave",
    "spike and wave",
    "spike wave",
    "absence pattern",
    "generalized spike and wave",
  ],
  focal_spikes: [
    "focal spikes",
    "focal spike",
    "focal sharp waves",
    "left temporal spikes",
    "temporal spikes",
    "focal epileptiform",
    "sharp waves",
  ],
  burst_suppression: ["burst suppression", "burst-suppression", "suppression burst"],
  eye_blink: ["eye blink", "eye blinks", "blink artifact", "eye blink artifact", "blinks"],
  muscle_artifact: ["muscle artifact", "muscle", "emg artifact", "myogenic artifact", "muscle artefact"],
};

export function normalizeEegAnswer(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsPhrase(haystack: string, phrase: string): boolean {
  const needle = normalizeEegAnswer(phrase);
  return needle !== "" && ` ${haystack} `.includes(` ${needle} `);
}

export function gradeEegDiagnosis(input: string, expected: EegPatternId) {
  const normalized = normalizeEegAnswer(input);
  if (!normalized) {
    return { correct: false, matched: null as EegPatternId | null, message: "Enter an interpretation before checking." };
  }

  let best: { id: EegPatternId; length: number } | null = null;
  const hits = new Set<EegPatternId>();
  for (const pattern of EEG_PATTERNS) {
    for (const phrase of SYNONYMS[pattern.id]) {
      if (containsPhrase(normalized, phrase)) {
        hits.add(pattern.id);
        const length = normalizeEegAnswer(phrase).length;
        if (!best || length > best.length) best = { id: pattern.id, length };
      }
    }
  }

  if (best && hits.size === 1 && best.id === expected) {
    return { correct: true, matched: expected, message: "The interpretation matches the pattern on this record." };
  }
  if (best && hits.size === 1) {
    const named = EEG_PATTERNS.find((pattern) => pattern.id === best?.id)?.name;
    return {
      correct: false,
      matched: best.id,
      message: `That answer reads as ${named}, which is not the pattern on this record.`,
    };
  }
  if (hits.size > 1) {
    return {
      correct: false,
      matched: null,
      message: "That wording matches more than one pattern. Name the single best interpretation.",
    };
  }
  return {
    correct: false,
    matched: null,
    message: "That interpretation was not recognized. Use the pattern name, such as 3 Hz spike-and-wave or eye-blink artifact.",
  };
}
