import { requireAdmin } from "@/lib/review-access";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

function csvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  if (!(await requireAdmin(request))) return Response.json({ error: "Admin access is required." }, { status: 401 });
  const rows = await sql<{
    created_at: string;
    actor: string;
    action: string;
    case_id: string | null;
    detail: string | null;
  }>("select created_at, actor, action, case_id, detail from review_log order by created_at, id");
  const lines = [
    ["created_at", "actor", "action", "case_id", "detail"].map(csvCell).join(","),
    ...rows.map((row) => [row.created_at, row.actor, row.action, row.case_id, row.detail].map(csvCell).join(",")),
  ];
  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=ekguide-review-log.csv",
    },
  });
}
