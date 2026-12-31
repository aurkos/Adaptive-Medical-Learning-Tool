import { listCases, requiredApprovals } from "@/lib/case-bank";
import { requireReviewer } from "@/lib/review-access";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const reviewer = await requireReviewer(request);
  if (!reviewer) return Response.json({ error: "Reviewer access is required." }, { status: 401 });
  const cases = await listCases();
  const approvals = await sql<{ case_id: string; case_version: number; count: string }>(
    `select case_id, case_version, count(distinct reviewer_id)::text as count
     from case_reviews where decision = 'approve'
     group by case_id, case_version`,
  );
  const needed = await requiredApprovals();
  return Response.json({
    requiredApprovals: needed,
    reviewer,
    cases: cases.map((entry) => ({
      id: entry.id,
      modality: entry.modality,
      patternName: entry.patternName,
      difficulty: entry.difficulty,
      status: entry.status,
      version: entry.version,
      approvals: Number(
        approvals.find((row) => row.case_id === entry.id && Number(row.case_version) === entry.version)?.count ?? 0,
      ),
    })),
  });
}
