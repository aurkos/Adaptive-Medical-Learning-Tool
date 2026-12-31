import { approvedReviewers, getCase, loadSignal, logReview, requiredApprovals } from "@/lib/case-bank";
import { requireReviewer } from "@/lib/review-access";
import { sql } from "@/lib/db";
import { youtubeEmbedUrl } from "@/lib/youtube";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const reviewer = await requireReviewer(request);
  if (!reviewer) return Response.json({ error: "Reviewer access is required." }, { status: 401 });
  const { id } = await context.params;
  const record = await getCase(id);
  if (!record) return Response.json({ error: "Unknown case." }, { status: 404 });

  if (record.status === "draft") {
    await sql("update case_records set status = 'in_review', updated_at = now() where id = $1 and status = 'draft'", [id]);
    record.status = "in_review";
    await logReview(reviewer.name, "opened", id, `version ${record.version}`);
  }

  const reviews = await sql<{
    reviewer_name: string;
    reviewer_credentials: string;
    decision: string;
    comments: string;
    created_at: string;
    case_version: number;
  }>(
    `select reviewer_name, reviewer_credentials, decision, comments, created_at, case_version
     from case_reviews where case_id = $1 order by created_at desc`,
    [id],
  );

  return Response.json({
    case: record,
    signal: await loadSignal(id),
    requiredApprovals: await requiredApprovals(),
    approvals: await approvedReviewers(id, record.version),
    reviews,
    embedUrl: record.explanationVideoUrl ? youtubeEmbedUrl(record.explanationVideoUrl) : null,
    reviewer,
  });
}
