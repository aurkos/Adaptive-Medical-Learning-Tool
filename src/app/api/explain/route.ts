import { sql } from "@/lib/db";
import {
  acceptGeminiComment,
  GEMINI_DAILY_CAP,
  GEMINI_GLOBAL_PER_MINUTE,
  GEMINI_MODEL,
  GEMINI_PER_IP_DAY_LIMIT,
  GEMINI_PER_IP_WINDOW_LIMIT,
  INPUT_LIMITS,
  pacificDay,
  readGeminiText,
} from "@/lib/gemini";
import {
  buildCaseFeedback,
  gradeCase,
  isModalityId,
  rebuildCase,
  type CaseFeedback,
} from "@/lib/modalities";
import { allowRequest, clientKey } from "@/lib/rate-limit";
import type { Difficulty } from "@/lib/rhythms";

const DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);
const MAX_BODY_CHARS = 4000;

function builtinResponse(feedback: CaseFeedback) {
  return Response.json(feedback);
}

async function reserveDailySlot(day: string): Promise<boolean> {
  const rows = await sql<{ requests: number }>(
    `insert into gemini_usage (day, requests)
     values ($1::date, 1)
     on conflict (day) do update
     set requests = gemini_usage.requests + 1
     where gemini_usage.requests < $2
     returning requests`,
    [day, GEMINI_DAILY_CAP],
  );
  return rows.length > 0;
}

export async function POST(request: Request) {
  const ip = clientKey(request);
  if (!allowRequest(`explain:${ip}`, 40, 10 * 60 * 1000)) {
    return Response.json({ error: "Too many explanation requests." }, { status: 429 });
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_CHARS) {
    return Response.json({ error: "The explanation request is too long." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "The explanation request could not be read." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return Response.json({ error: "The explanation request could not be read." }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;
  const modality = typeof payload.modality === "string" ? payload.modality : "ekg";
  const itemId =
    typeof payload.itemId === "string"
      ? payload.itemId
      : typeof payload.rhythm === "string"
        ? payload.rhythm
        : "";
  const difficulty = typeof payload.difficulty === "string" ? payload.difficulty : "";
  const seed = Number(payload.seed);
  const mode = payload.mode === "free" ? "free" : "mcq";
  const diagnosis = typeof payload.diagnosis === "string" ? payload.diagnosis : "";
  const observations = typeof payload.observations === "string" ? payload.observations : "";
  const reasoning = typeof payload.reasoning === "string" ? payload.reasoning : "";
  const selected = typeof payload.selected === "string" ? payload.selected : null;

  if (
    diagnosis.length > INPUT_LIMITS.diagnosis ||
    observations.length > INPUT_LIMITS.observations ||
    reasoning.length > INPUT_LIMITS.reasoning
  ) {
    return Response.json({ error: "Shorten the diagnosis, observations, or reasoning and try again." }, { status: 400 });
  }

  if (!isModalityId(modality) || !DIFFICULTIES.has(difficulty) || !Number.isFinite(seed)) {
    return Response.json({ error: "The case details were incomplete." }, { status: 400 });
  }

  const practice = rebuildCase(modality, itemId, difficulty as Difficulty, seed >>> 0);
  if (!practice) {
    return Response.json({ error: "The case details were incomplete." }, { status: 400 });
  }

  const graded = gradeCase(practice, mode, diagnosis, selected);
  const builtin = buildCaseFeedback(practice, graded.correct, observations, reasoning, graded.message);
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  if (!apiKey) return builtinResponse(builtin);

  const day = pacificDay();
  if (!allowRequest(`gemini-ip:${ip}`, GEMINI_PER_IP_WINDOW_LIMIT, 10 * 60 * 1000)) {
    return builtinResponse(builtin);
  }
  if (!allowRequest(`gemini-ip-day:${ip}:${day}`, GEMINI_PER_IP_DAY_LIMIT, 26 * 60 * 60 * 1000)) {
    return builtinResponse(builtin);
  }
  if (!allowRequest("gemini-global-minute", GEMINI_GLOBAL_PER_MINUTE, 60 * 1000)) {
    return builtinResponse(builtin);
  }

  try {
    const reserved = await reserveDailySlot(day);
    if (!reserved) return builtinResponse(builtin);
  } catch {
    return builtinResponse(builtin);
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: "You are a clinical-interpretation tutor for students. A rule-based grader has already decided whether the learner is correct and what the pattern is. You must agree with that verdict and that pattern. Do not invent a different diagnosis. Do not give clinical treatment advice. Comment only on the learner's observations, reasoning, and the visible features. Reply with two parts: the first line must be exactly VERDICT: correct or VERDICT: incorrect, matching the grader. Then write 2 to 4 short sentences.",
              },
            ],
          },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: JSON.stringify({
                    modality,
                    graderVerdict: graded.correct ? "correct" : "incorrect",
                    correctPattern: builtin.itemName,
                    keyFeatures: builtin.features,
                    learnerDiagnosis: diagnosis.slice(0, INPUT_LIMITS.diagnosis),
                    learnerObservations: observations.slice(0, INPUT_LIMITS.observations),
                    learnerReasoning: reasoning.slice(0, INPUT_LIMITS.reasoning),
                    measurements: builtin.measurements,
                    scores: builtin.scores,
                  }),
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 280,
          },
        }),
        signal: AbortSignal.timeout(12000),
      },
    );

    if (!response.ok) return builtinResponse(builtin);
    const comment = acceptGeminiComment(readGeminiText(await response.json()), graded.correct);
    if (!comment) return builtinResponse(builtin);
    return Response.json({
      ...builtin,
      reasoningComment: comment,
      source: "ai",
    });
  } catch {
    return builtinResponse(builtin);
  }
}
