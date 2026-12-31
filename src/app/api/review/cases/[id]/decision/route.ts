import { getCase, logReview, requiredApprovals } from "@/lib/case-bank";
import { requireReviewer } from "@/lib/review-access";
import { statusAfterDecision, type ReviewDecision } from "@/lib/review-rules";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const reviewer = await requireReviewer(request);
  if (!reviewer || reviewer.role !== "reviewer") {
    return Response.json({ error: "A physician reviewer invite is required to record a decision." }, { status: 401 });
  }
  const { id } = await context.params;
  const record = await getCase(id);
  if (!record) return Response.json({ error: "Unknown case." }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "The review could not be read." }, { status: 400 });
  }
  const payload = body as { decision?: unknown; comments?: unknown };
  const decision = payload.decision === "request_changes" ? "request_changes" : payload.decision === "approve" ? "approve" : null;
  const comments = typeof payload.comments === "string" ? payload.comments.trim() : "";
  if (!decision) return Response.json({ error: "Choose approve or request changes." }, { status: 400 });
  if (decision === "request_changes" && comments.length < 3) {
    return Response.json({ error: "Add a comment describing the needed change." }, { status: 400 });
  }

  if (decision === "approve") {
    const prior = await sql<{ reviewer_id: string }>(
      `select reviewer_id from case_reviews
       where case_id = $1 and case_version = $2 and decision = 'approve' and reviewer_id = $3`,
      [id, record.version, reviewer.inviteId],
    );
    if (prior.length > 0) {
      return Response.json({ error: "You already approved this version of the case." }, { status: 409 });
    }
  }

  await sql(
    `insert into case_reviews (case_id, case_version, reviewer_id, reviewer_name, reviewer_credentials, decision, comments)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [id, record.version, reviewer.inviteId, reviewer.name, reviewer.credentials, decision, comments],
  );

  const distinct = await sql<{ count: string }>(
    `select count(distinct reviewer_id)::text as count from case_reviews
     where case_id = $1 and case_version = $2 and decision = 'approve'`,
    [id, record.version],
  );
  const status = statusAfterDecision(decision as ReviewDecision, Number(distinct[0]?.count ?? 0), await requiredApprovals());
  await sql("update case_records set status = $2, updated_at = now() where id = $1", [id, status]);
  await logReview(reviewer.name, decision, id, comments || status);
  return Response.json({ status, approvals: Number(distinct[0]?.count ?? 0) });
}
