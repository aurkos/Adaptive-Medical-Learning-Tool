import { sql } from "@/lib/db";
import {
  GEMINI_DAILY_CAP,
  GEMINI_GLOBAL_PER_MINUTE,
  GEMINI_MODEL,
  GEMINI_PER_IP_DAY_LIMIT,
  GEMINI_PER_IP_WINDOW_LIMIT,
  INPUT_LIMITS,
  pacificDay,
  readGeminiText,
} from "@/lib/gemini";
import { getCase, learnerMayOpen, practiceFromRecord } from "@/lib/case-bank";
import { buildCaseFeedback, gradeCase, type CaseFeedback } from "@/lib/modalities";
import { allowRequest, clientKey } from "@/lib/rate-limit";
import { buildSemanticContext, SEMANTIC_INSTRUCTIONS, semanticComment, semanticResponseSchema, validateSemanticAssessment, type SemanticAvailability } from "@/lib/semantic-assessment";

const MAX_BODY_CHARS = 4000;

function builtinResponse(feedback: CaseFeedback, status: SemanticAvailability) {
  return Response.json({ ...feedback, semanticAvailability: status });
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
  const caseId = typeof payload.caseId === "string" ? payload.caseId : "";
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

  const record = await getCase(caseId);
  if (!record || !(await learnerMayOpen(record))) {
    return Response.json({ error: "The case details were incomplete." }, { status: 400 });
  }
  const practice = await practiceFromRecord(record);
  const graded = gradeCase(practice, mode, diagnosis, selected);
  if (!graded.answered) return Response.json({ error: "Submit a final interpretation first." }, { status: 400 });
  const builtin = buildCaseFeedback(practice, graded.correct, observations, reasoning, graded.message);
  if (!observations.trim() && !reasoning.trim()) return builtinResponse(builtin, "no_written_response");
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  if (!apiKey) return builtinResponse(builtin, "not_configured");

  const context = buildSemanticContext({ practice, feedback: builtin, keyFindings: record.keyFindings, observations, reasoning, diagnosis });

  const day = pacificDay();
  if (!allowRequest(`gemini-ip:${ip}`, GEMINI_PER_IP_WINDOW_LIMIT, 10 * 60 * 1000)) {
    return builtinResponse(builtin, "rate_limited");
  }
  if (!allowRequest(`gemini-ip-day:${ip}:${day}`, GEMINI_PER_IP_DAY_LIMIT, 26 * 60 * 60 * 1000)) {
    return builtinResponse(builtin, "rate_limited");
  }
  if (!allowRequest("gemini-global-minute", GEMINI_GLOBAL_PER_MINUTE, 60 * 1000)) {
    return builtinResponse(builtin, "rate_limited");
  }

  try {
    const reserved = await reserveDailySlot(day);
    if (!reserved) return builtinResponse(builtin, "rate_limited");
  } catch {
    return builtinResponse(builtin, "unavailable");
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
                text: SEMANTIC_INSTRUCTIONS,
              },
            ],
          },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: JSON.stringify(context),
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 2048,
            responseMimeType: "application/json",
            responseJsonSchema: semanticResponseSchema(context),
          },
        }),
        signal: AbortSignal.timeout(20000),
      },
    );

    if (!response.ok) return builtinResponse(builtin, response.status === 429 ? "rate_limited" : "unavailable");
    const assessment = validateSemanticAssessment(readGeminiText(await response.json()), context);
    if (!assessment) return builtinResponse(builtin, "unavailable");
    return Response.json({
      ...builtin,
      reasoningComment: semanticComment(assessment),
      source: "ai",
      semanticAssessment: assessment,
      semanticAvailability: "assessed",
    });
  } catch {
    return builtinResponse(builtin, "unavailable");
  }
}
