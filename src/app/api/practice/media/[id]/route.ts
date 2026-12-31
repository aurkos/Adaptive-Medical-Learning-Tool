import { sql } from "@/lib/db";
import { getCase, learnerMayOpen } from "@/lib/case-bank";
import { readSession } from "@/lib/review-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const record = await getCase(id);
  if (!record) return new Response("Not found", { status: 404 });
  const session = await readSession(request);
  if (!session && !(await learnerMayOpen(record))) {
    return new Response("Not found", { status: 404 });
  }
  const rows = await sql<{ explanation_file: Uint8Array | null; explanation_file_type: string | null }>(
    "select explanation_file, explanation_file_type from case_records where id = $1",
    [id],
  );
  const file = rows[0]?.explanation_file;
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(file), {
    headers: {
      "Content-Type": rows[0].explanation_file_type || "application/octet-stream",
      "Cache-Control": "private, max-age=60",
    },
  });
}
