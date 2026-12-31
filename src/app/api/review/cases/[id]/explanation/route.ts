import { getCase, logReview } from "@/lib/case-bank";
import { requireReviewer } from "@/lib/review-access";
import { sql } from "@/lib/db";
import { youtubeEmbedUrl } from "@/lib/youtube";

export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const FILE_TYPES = new Set(["video/mp4", "video/webm"]);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const reviewer = await requireReviewer(request);
  if (!reviewer || reviewer.role !== "reviewer") {
    return Response.json({ error: "A physician reviewer invite is required to add an explanation." }, { status: 401 });
  }
  const { id } = await context.params;
  const record = await getCase(id);
  if (!record) return Response.json({ error: "Unknown case." }, { status: 404 });

  const form = await request.formData();
  const text = String(form.get("text") ?? "").trim();
  const videoUrl = String(form.get("videoUrl") ?? "").trim();
  const file = form.get("file");
  if (text.length > 4000) return Response.json({ error: "Shorten the explanation." }, { status: 400 });
  if (videoUrl && !youtubeEmbedUrl(videoUrl)) {
    return Response.json({ error: "Use a YouTube or unlisted YouTube link." }, { status: 400 });
  }

  let fileName: string | null = null;
  let fileType: string | null = null;
  let bytes: Buffer | null = null;
  if (file instanceof File && file.size > 0) {
    if (!FILE_TYPES.has(file.type) || file.size > MAX_FILE_BYTES) {
      return Response.json({ error: "Upload an MP4 or WebM file up to 8 MB." }, { status: 400 });
    }
    fileName = file.name.slice(0, 120);
    fileType = file.type;
    bytes = Buffer.from(await file.arrayBuffer());
  }

  if (!text && !videoUrl && !bytes) {
    return Response.json({ error: "Add explanation text, a YouTube link, or a video file." }, { status: 400 });
  }

  await sql(
    `update case_records set
      physician_name = $2,
      physician_credentials = $3,
      explanation_text = $4,
      explanation_video_url = $5,
      explanation_file_name = coalesce($6, explanation_file_name),
      explanation_file_type = coalesce($7, explanation_file_type),
      explanation_file = coalesce($8, explanation_file),
      updated_at = now()
     where id = $1`,
    [id, reviewer.name, reviewer.credentials, text || null, videoUrl || null, fileName, fileType, bytes],
  );
  await logReview(reviewer.name, "add_explanation", id, videoUrl || fileName || "text");
  return Response.json({ ok: true });
}
