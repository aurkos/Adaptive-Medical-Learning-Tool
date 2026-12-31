import { logReview } from "@/lib/case-bank";
import { requireAdmin } from "@/lib/review-access";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin(request))) return Response.json({ error: "Admin access is required." }, { status: 401 });
  const { id } = await context.params;
  await sql("update reviewer_invites set revoked_at = now() where id = $1 and revoked_at is null", [id]);
  await sql("delete from review_sessions where invite_id = $1", [id]);
  await logReview("Administrator", "revoke_invite", null, id);
  return Response.json({ ok: true });
}
