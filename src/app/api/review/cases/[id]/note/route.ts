import { getCase, logReview } from "@/lib/case-bank";
import { requireReviewer } from "@/lib/review-access";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const reviewer = await requireReviewer(request);
  if (!reviewer) return Response.json({ error: "Reviewer access is required." }, { status: 401 });
  const { id } = await context.params;
  const record = await getCase(id);
  if (!record) return Response.json({ error: "Unknown case." }, { status: 404 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "The teaching note could not be read." }, { status: 400 });
  }
  const teachingNote = typeof (body as { teachingNote?: unknown }).teachingNote === "string"
    ? (body as { teachingNote: string }).teachingNote.trim()
    : "";
  if (teachingNote.length < 20 || teachingNote.length > 2000) {
    return Response.json({ error: "Keep the teaching note between 20 and 2000 characters." }, { status: 400 });
  }
  await sql("update case_records set teaching_note = $2, updated_at = now() where id = $1", [id, teachingNote]);
  await logReview(reviewer.name, "edit_teaching_note", id, `version ${record.version}`);
  return Response.json({ teachingNote });
}
