export const GEMINI_MODEL = "gemini-3.8-flash";
export const GEMINI_DAILY_CAP = 12;
export const GEMINI_PER_IP_WINDOW_LIMIT = 3;
export const GEMINI_PER_IP_DAY_LIMIT = 6;
export const GEMINI_GLOBAL_PER_MINUTE = 4;

export const INPUT_LIMITS = {
  diagnosis: 200,
  observations: 800,
  reasoning: 1500,
} as const;

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
}

export function readGeminiText(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const parts = (data as GeminiResponse).candidates?.[0]?.content?.parts ?? [];
  return parts
    .filter((part) => !part.thought)
    .map((part) => part.text ?? "")
    .join("")
    .trim();
}

export function acceptGeminiComment(text: string, correct: boolean): string | null {
  const expected = correct ? "VERDICT: correct" : "VERDICT: incorrect";
  if (!text.startsWith(expected)) return null;
  const comment = text.slice(expected.length).trim();
  if (comment.length < 20) return null;
  return comment.slice(0, 900);
}

export function pacificDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
