import {
  approvedReviewers,
  getCase,
  learnerMayOpen,
  practiceFromRecord,
  verificationLabel,
} from "@/lib/case-bank";
import { buildCaseFeedback, gradeCase, teachingPitfall, type CaseFeedback } from "@/lib/modalities";
import { INPUT_LIMITS } from "@/lib/gemini";
import { youtubeEmbedUrl } from "@/lib/youtube";
import { buildReflection, parseConfidence, parseInitialAnswer } from "@/lib/reflection";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "The answer could not be read." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return Response.json({ error: "The answer could not be read." }, { status: 400 });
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
    return Response.json({ error: "That case is not available." }, { status: 404 });
  }

  const practice = await practiceFromRecord(record);
  const graded = gradeCase(practice, mode, diagnosis, selected);
  if (!graded.answered) {
    return Response.json({ answered: false, message: graded.message });
  }

  // This is deliberately evaluated only after final submission; capturing an
  // initial answer must never reveal whether it was correct.
  const initial = parseInitialAnswer(payload.initialAnswer, mode, INPUT_LIMITS.diagnosis);
  const initialGrade = initial ? gradeCase(practice, initial.mode, initial.diagnosis, initial.selected) : null;
  const reflection = buildReflection(
    graded.correct,
    parseConfidence(payload.confidence),
    initialGrade?.answered ? initialGrade.correct : null,
    initial?.confidence ?? null,
  );

  const feedback: CaseFeedback = buildCaseFeedback(
    practice,
    graded.correct,
    observations,
    reasoning,
    graded.message,
  );
  const reviewers = record.status === "approved" ? await approvedReviewers(record.id, record.version) : [];

  return Response.json({
    answered: true,
    correct: graded.correct,
    message: graded.message,
    itemId: record.patternId,
    modality: record.modality,
    feedback,
    reflection,
    pitfall: record.pitfall || teachingPitfall(practice),
    teachingNote: record.teachingNote,
    keyFindings: record.keyFindings,
    verification: verificationLabel(record, reviewers),
    landmarks:
      practice.modality === "ekg"
        ? { pTimes: practice.strip.pTimes, qrsTimes: practice.strip.qrsTimes }
        : null,
    physicianExplanation:
      record.explanationText || record.explanationVideoUrl || record.hasExplanationFile
        ? {
            name: record.physicianName,
            credentials: record.physicianCredentials,
            text: record.explanationText,
            embedUrl: record.explanationVideoUrl ? youtubeEmbedUrl(record.explanationVideoUrl) : null,
            fileUrl: record.hasExplanationFile ? `/api/practice/media/${record.id}` : null,
          }
        : null,
  });
}
