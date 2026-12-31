import { approvedReviewers, learnerVisibleCases, loadSignal, verificationLabel } from "@/lib/case-bank";
import { isModalityId, libraryFor } from "@/lib/modalities";
import type { GeneratedEeg } from "@/lib/eeg/generate";
import type { GeneratedStrip } from "@/lib/ecg/generate";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const modality = new URL(request.url).searchParams.get("modality") ?? "ekg";
  if (!isModalityId(modality)) {
    return Response.json({ error: "Unknown modality." }, { status: 400 });
  }
  const { previewMode, approvedCount, cases } = await learnerVisibleCases(modality);
  const entries = [];
  for (const item of libraryFor(modality)) {
    const match = cases.find((entry) => entry.patternId === item.id);
    if (!match) {
      entries.push({ ...item, caseId: null, verification: null, signal: null });
      continue;
    }
    const signal = await loadSignal(match.id);
    const reviewers = match.status === "approved" ? await approvedReviewers(match.id, match.version) : [];
    entries.push({
      ...item,
      caseId: match.id,
      verification: verificationLabel(match, reviewers),
      signal:
        modality === "ekg"
          ? {
              sampleRate: (signal as GeneratedStrip).sampleRate,
              durationSec: (signal as GeneratedStrip).durationSec,
              samples: (signal as GeneratedStrip).samples,
            }
          : {
              sampleRate: (signal as GeneratedEeg).sampleRate,
              durationSec: (signal as GeneratedEeg).durationSec,
              channels: (signal as GeneratedEeg).channels,
            },
    });
  }
  return Response.json({ previewMode, approvedCount, entries });
}
