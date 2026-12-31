import { getSetting, listCases, previewModeEnabled, requiredApprovals } from "@/lib/case-bank";
import { requireAdmin } from "@/lib/review-access";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await requireAdmin(request))) return Response.json({ error: "Admin access is required." }, { status: 401 });
  const cases = await listCases();
  const coverage = new Map<string, {
    modality: string;
    patternId: string;
    patternName: string;
    total: number;
    draft: number;
    in_review: number;
    approved: number;
    needs_changes: number;
  }>();
  for (const entry of cases) {
    const key = `${entry.modality}:${entry.patternId}`;
    const row = coverage.get(key) ?? {
      modality: entry.modality,
      patternId: entry.patternId,
      patternName: entry.patternName,
      total: 0,
      draft: 0,
      in_review: 0,
      approved: 0,
      needs_changes: 0,
    };
    row.total += 1;
    row[entry.status] += 1;
    coverage.set(key, row);
  }

  const reviewers = await sql<{
    id: string;
    reviewer_name: string;
    reviewer_credentials: string;
    created_at: string;
    revoked_at: string | null;
    last_used_at: string | null;
  }>(
    `select id, reviewer_name, reviewer_credentials, created_at, revoked_at, last_used_at
     from reviewer_invites order by created_at desc`,
  );
  const activity = await sql<{ reviewer_name: string; reviews: string; approvals: string; last_review: string | null }>(
    `select reviewer_name,
            count(*)::text as reviews,
            count(*) filter (where decision = 'approve')::text as approvals,
            max(created_at)::text as last_review
     from case_reviews
     group by reviewer_name
     order by max(created_at) desc`,
  );

  return Response.json({
    previewMode: await previewModeEnabled(),
    requiredApprovals: await requiredApprovals(),
    approvedCount: cases.filter((entry) => entry.status === "approved").length,
    totalCases: cases.length,
    coverage: [...coverage.values()],
    reviewers,
    activity,
    previewDefault: await getSetting("preview_mode", "true"),
  });
}
