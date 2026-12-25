import { buildBuiltinFeedback, isRhythmId } from "@/lib/explain";
import { generateStrip } from "@/lib/ecg/generate";
import { allowRequest, clientKey } from "@/lib/rate-limit";
import type { Difficulty } from "@/lib/rhythms";

const DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);

export async function POST(request: Request) {
  if (!allowRequest(`explain:${clientKey(request)}`, 30, 10 * 60 * 1000)) {
    return Response.json({ error: "Too many explanation requests." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "The explanation request could not be read." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return Response.json({ error: "The explanation request could not be read." }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;
  const rhythm = typeof payload.rhythm === "string" ? payload.rhythm : "";
  const difficulty = typeof payload.difficulty === "string" ? payload.difficulty : "";
  const seed = Number(payload.seed);
  const correct = payload.correct === true;
  const diagnosis = typeof payload.diagnosis === "string" ? payload.diagnosis.slice(0, 200) : "";
  const reasoning = typeof payload.reasoning === "string" ? payload.reasoning.slice(0, 1500) : "";

  if (!isRhythmId(rhythm) || !DIFFICULTIES.has(difficulty) || !Number.isFinite(seed)) {
    return Response.json({ error: "The strip details were incomplete." }, { status: 400 });
  }

  const strip = generateStrip(rhythm, difficulty as Difficulty, seed >>> 0);
  const builtin = buildBuiltinFeedback(strip, correct, reasoning);
  const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (!apiKey) {
    return Response.json(builtin);
  }

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.3,
        max_tokens: 280,
        messages: [
          {
            role: "system",
            content:
              "You are an EKG tutor for students. A rule-based grader has already decided whether the learner is correct and what the rhythm is. You must agree with that verdict and that rhythm. Do not invent a different diagnosis. Do not give clinical treatment advice. Comment only on the learner's reasoning and the visible rhythm features. Reply with two parts: the first line must be exactly VERDICT: correct or VERDICT: incorrect, matching the grader. Then write 2 to 4 short sentences.",
          },
          {
            role: "user",
            content: JSON.stringify({
              graderVerdict: correct ? "correct" : "incorrect",
              correctRhythm: builtin.rhythmName,
              keyFeatures: builtin.features,
              learnerDiagnosis: diagnosis,
              learnerReasoning: reasoning,
              measurements: builtin.measurements,
            }),
          },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      return Response.json(builtin);
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim() ?? "";
    const expected = correct ? "VERDICT: correct" : "VERDICT: incorrect";
    if (!text.startsWith(expected)) {
      return Response.json(builtin);
    }
    const comment = text.slice(expected.length).trim();
    if (comment.length < 20) {
      return Response.json(builtin);
    }
    return Response.json({
      ...builtin,
      reasoningComment: comment.slice(0, 900),
      source: "ai",
    });
  } catch {
    return Response.json(builtin);
  }
}
