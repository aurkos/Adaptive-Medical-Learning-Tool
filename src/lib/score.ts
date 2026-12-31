export interface ScorePart {
  points: number;
  max: number;
  note: string;
}

export interface AttemptScore {
  observations: ScorePart;
  reasoning: ScorePart;
  answer: ScorePart;
  total: number;
  max: number;
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}

function matchedKeywords(text: string, keywords: string[]): string[] {
  const haystack = ` ${normalize(text)} `;
  return keywords.filter((keyword) => {
    const needle = normalize(keyword);
    return needle !== "" && haystack.includes(` ${needle} `);
  });
}

export function scoreAttempt(input: {
  answerCorrect: boolean;
  observations: string;
  reasoning: string;
  observationKeywords: string[];
  reasoningKeywords: string[];
  contradictions: string[];
}): AttemptScore {
  const observationHits = matchedKeywords(input.observations, input.observationKeywords);
  const observationRatio = input.observationKeywords.length
    ? observationHits.length / Math.min(4, input.observationKeywords.length)
    : 0;
  const observationPoints = input.observations.trim()
    ? Math.min(30, Math.round(Math.min(1, observationRatio) * 30))
    : 0;

  const reasoningHits = matchedKeywords(input.reasoning, input.reasoningKeywords);
  let reasoningPoints = 0;
  if (input.reasoning.trim().length >= 12) reasoningPoints += 8;
  if (reasoningHits.length > 0) reasoningPoints += 6;
  if (input.contradictions.length === 0 && input.reasoning.trim()) reasoningPoints += 6;
  if (input.contradictions.length > 0) reasoningPoints = Math.min(reasoningPoints, 8);

  const answerPoints = input.answerCorrect ? 50 : 0;
  const observations: ScorePart = {
    points: observationPoints,
    max: 30,
    note: input.observations.trim()
      ? observationHits.length
        ? `Observations named ${observationHits.length} expected feature${observationHits.length === 1 ? "" : "s"}.`
        : "Observations were entered, but they did not name the expected features for this record."
      : "No observations were entered. Name what you see before the interpretation.",
  };
  const reasoning: ScorePart = {
    points: reasoningPoints,
    max: 20,
    note:
      input.contradictions.length > 0
        ? input.contradictions[0]
        : input.reasoning.trim()
          ? "Reasoning was scored for a clear link between the observations and the interpretation."
          : "No reasoning was entered.",
  };
  const answer: ScorePart = {
    points: answerPoints,
    max: 50,
    note: input.answerCorrect ? "The final interpretation matches the record." : "The final interpretation does not match the record.",
  };

  return {
    observations,
    reasoning,
    answer,
    total: observations.points + reasoning.points + answer.points,
    max: 100,
  };
}
