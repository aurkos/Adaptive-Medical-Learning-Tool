import {
  approvedReviewers,
  learnerVisibleCases,
  loadSignal,
  verificationLabel,
} from "@/lib/case-bank";
import { choicesFor, isModalityId } from "@/lib/modalities";
import type { Difficulty } from "@/lib/rhythms";
import type { GeneratedEeg } from "@/lib/eeg/generate";
import type { GeneratedStrip } from "@/lib/ecg/generate";

export const dynamic = "force-dynamic";

const DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const modality = url.searchParams.get("modality") ?? "ekg";
  const difficulty = url.searchParams.get("difficulty") ?? "beginner";
  const patternId = url.searchParams.get("pattern");
  const exclude = url.searchParams.get("exclude");

  if (!isModalityId(modality) || !DIFFICULTIES.has(difficulty)) {
    return Response.json({ error: "The case request was incomplete." }, { status: 400 });
  }

  const { previewMode, approvedCount, cases } = await learnerVisibleCases(
    modality,
    difficulty as Difficulty,
    patternId,
  );
  const pool = cases.filter((entry) => entry.id !== exclude);
  const chosen = (pool.length > 0 ? pool : cases)[Math.floor(Math.random() * (pool.length > 0 ? pool.length : cases.length))];
  if (!chosen) {
    return Response.json({
      empty: true,
      previewMode,
      approvedCount,
      message: "No clinician-approved cases are available for this selection yet.",
    });
  }

  const signal = await loadSignal(chosen.id);
  const reviewers = chosen.status === "approved" ? await approvedReviewers(chosen.id, chosen.version) : [];
  const practice =
    chosen.modality === "ekg"
      ? {
          modality: "ekg" as const,
          itemId: chosen.patternId as never,
          seed: chosen.id.length,
          difficulty: chosen.difficulty,
          strip: signal as GeneratedStrip,
        }
      : {
          modality: "eeg" as const,
          itemId: chosen.patternId as never,
          seed: chosen.id.length,
          difficulty: chosen.difficulty,
          record: signal as GeneratedEeg,
        };

  const payload =
    chosen.modality === "ekg"
      ? {
          sampleRate: (signal as GeneratedStrip).sampleRate,
          durationSec: (signal as GeneratedStrip).durationSec,
          samples: (signal as GeneratedStrip).samples,
        }
      : {
          sampleRate: (signal as GeneratedEeg).sampleRate,
          durationSec: (signal as GeneratedEeg).durationSec,
          channels: (signal as GeneratedEeg).channels,
        };

  return Response.json({
    empty: false,
    caseId: chosen.id,
    modality: chosen.modality,
    difficulty: chosen.difficulty,
    previewMode,
    approvedCount,
    verification: verificationLabel(chosen, reviewers),
    choices: choicesFor(practice),
    signal: payload,
  });
}
