import { RHYTHMS, type RhythmId } from "./rhythms";

export interface GradeResult {
  correct: boolean;
  normalized: string;
  matchedRhythm: RhythmId | null;
  ambiguous: boolean;
  message: string;
}

const SYNONYMS: Record<RhythmId, string[]> = {
  nsr: [
    "normal sinus rhythm",
    "normal sinus",
    "nsr",
    "sinus rhythm",
    "regular sinus rhythm",
  ],
  sinus_brady: [
    "sinus bradycardia",
    "sinus brady",
    "sinusbrady",
    "sb sinus bradycardia",
  ],
  sinus_tach: [
    "sinus tachycardia",
    "sinus tach",
    "sinus tachy",
    "sinus tachycardia rhythm",
  ],
  afib: [
    "atrial fibrillation",
    "atrial fib",
    "a fib",
    "afib",
    "a-fib",
    "af",
    "a fib rhythm",
  ],
  aflutter: [
    "atrial flutter",
    "a flutter",
    "aflutter",
    "flutter",
    "af flutter",
  ],
  avnrt: [
    "avnrt",
    "av nodal reentrant tachycardia",
    "av nodal reentry tachycardia",
    "av nodal reentrant",
    "av node reentrant tachycardia",
    "svt",
    "psvt",
    "paroxysmal svt",
    "paroxysmal supraventricular tachycardia",
    "supraventricular tachycardia",
    "avnrt svt",
  ],
  avrt: [
    "avrt",
    "av reentrant tachycardia",
    "av reentry tachycardia",
    "atrioventricular reentrant tachycardia",
    "atrioventricular reentry tachycardia",
    "wpw",
    "wpw tachycardia",
    "wpw type",
    "wolff parkinson white",
    "accessory pathway tachycardia",
    "avrt wpw",
  ],
  vt: [
    "ventricular tachycardia",
    "ventricular tach",
    "v tach",
    "vtach",
    "vt",
    "monomorphic ventricular tachycardia",
    "monomorphic vt",
  ],
  vf: [
    "ventricular fibrillation",
    "ventricular fib",
    "v fib",
    "vfib",
    "vf",
  ],
  avb1: [
    "first degree av block",
    "first degree heart block",
    "1st degree av block",
    "1st degree heart block",
    "first degree block",
    "1st degree block",
    "prolonged pr interval",
    "long pr interval",
    "av block first degree",
  ],
  mobitz1: [
    "mobitz i",
    "mobitz 1",
    "mobitz type i",
    "mobitz type 1",
    "mobitz one",
    "wenckebach",
    "wenkebach",
    "second degree mobitz i",
    "second degree mobitz 1",
    "second degree type i",
    "second degree type 1",
    "2nd degree mobitz i",
    "2nd degree type 1",
  ],
  mobitz2: [
    "mobitz ii",
    "mobitz 2",
    "mobitz type ii",
    "mobitz type 2",
    "mobitz two",
    "second degree mobitz ii",
    "second degree mobitz 2",
    "second degree type ii",
    "second degree type 2",
    "2nd degree mobitz ii",
    "2nd degree type 2",
  ],
  avb3: [
    "third degree av block",
    "third degree heart block",
    "3rd degree av block",
    "3rd degree heart block",
    "third degree block",
    "3rd degree block",
    "complete heart block",
    "complete av block",
    "complete heartblock",
    "chb",
    "cavb",
  ],
};

const AMBIGUOUS_PHRASES = [
  "heart block",
  "av block",
  "second degree",
  "2nd degree",
  "second degree av block",
  "2nd degree av block",
  "second degree heart block",
  "tachycardia",
  "bradycardia",
  "fib",
  "block",
];

export function normalizeDiagnosis(input: string): string {
  return input
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/°/g, " degree ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b1st\b/g, "first")
    .replace(/\b2nd\b/g, "second")
    .replace(/\b3rd\b/g, "third")
    .replace(/\btype 1\b/g, "type i")
    .replace(/\btype 2\b/g, "type ii")
    .replace(/\bmobitz 1\b/g, "mobitz i")
    .replace(/\bmobitz 2\b/g, "mobitz ii")
    .replace(/\s+/g, " ")
    .trim();
}

function containsPhrase(haystack: string, phrase: string): boolean {
  const needle = normalizeDiagnosis(phrase);
  if (!needle) return false;
  return ` ${haystack} `.includes(` ${needle} `);
}

export function matchDiagnosis(input: string): {
  matchedRhythm: RhythmId | null;
  ambiguous: boolean;
  matchedPhrase: string | null;
} {
  const normalized = normalizeDiagnosis(input);
  if (!normalized) {
    return { matchedRhythm: null, ambiguous: false, matchedPhrase: null };
  }

  let best: { id: RhythmId; phrase: string; length: number } | null = null;
  const hits = new Set<RhythmId>();

  for (const rhythm of RHYTHMS) {
    for (const phrase of SYNONYMS[rhythm.id]) {
      if (containsPhrase(normalized, phrase)) {
        hits.add(rhythm.id);
        const length = normalizeDiagnosis(phrase).length;
        if (!best || length > best.length) {
          best = { id: rhythm.id, phrase, length };
        }
      }
    }
  }

  if (best && hits.size === 1) {
    return { matchedRhythm: best.id, ambiguous: false, matchedPhrase: best.phrase };
  }

  if (best && hits.size > 1) {
    const ranked = [...hits].map((id) => {
      const longest = Math.max(
        ...SYNONYMS[id]
          .filter((phrase) => containsPhrase(normalized, phrase))
          .map((phrase) => normalizeDiagnosis(phrase).length),
      );
      return { id, longest };
    });
    ranked.sort((a, b) => b.longest - a.longest);
    if (ranked[0] && ranked[1] && ranked[0].longest > ranked[1].longest) {
      return {
        matchedRhythm: ranked[0].id,
        ambiguous: false,
        matchedPhrase: best.phrase,
      };
    }
    return { matchedRhythm: null, ambiguous: true, matchedPhrase: best.phrase };
  }

  const ambiguous = AMBIGUOUS_PHRASES.some((phrase) => containsPhrase(normalized, phrase));
  return { matchedRhythm: null, ambiguous, matchedPhrase: null };
}

export function gradeDiagnosis(input: string, expected: RhythmId): GradeResult {
  const normalized = normalizeDiagnosis(input);
  const match = matchDiagnosis(input);

  if (!normalized) {
    return {
      correct: false,
      normalized,
      matchedRhythm: null,
      ambiguous: false,
      message: "Enter a diagnosis before checking.",
    };
  }

  if (match.matchedRhythm === expected) {
    return {
      correct: true,
      normalized,
      matchedRhythm: expected,
      ambiguous: false,
      message: "The diagnosis matches the rhythm on this strip.",
    };
  }

  if (match.matchedRhythm) {
    const named = RHYTHMS.find((rhythm) => rhythm.id === match.matchedRhythm)?.name;
    return {
      correct: false,
      normalized,
      matchedRhythm: match.matchedRhythm,
      ambiguous: false,
      message: `That answer reads as ${named}, which is not the rhythm on this strip.`,
    };
  }

  if (match.ambiguous) {
    return {
      correct: false,
      normalized,
      matchedRhythm: null,
      ambiguous: true,
      message:
        "That wording is too broad to grade. Name the specific rhythm, including the degree or Mobitz type when the strip shows AV block.",
    };
  }

  return {
    correct: false,
    normalized,
    matchedRhythm: null,
    ambiguous: false,
    message:
      "That diagnosis was not recognized. Use the rhythm name or a common abbreviation such as AFib, AVNRT, VT, or CHB.",
  };
}

export function gradeMultipleChoice(selected: RhythmId | null, expected: RhythmId): GradeResult {
  if (!selected) {
    return {
      correct: false,
      normalized: "",
      matchedRhythm: null,
      ambiguous: false,
      message: "Choose an answer before checking.",
    };
  }
  const correct = selected === expected;
  return {
    correct,
    normalized: selected,
    matchedRhythm: selected,
    ambiguous: false,
    message: correct
      ? "The diagnosis matches the rhythm on this strip."
      : "That choice is not the rhythm on this strip.",
  };
}
