import { clearSessionCookie, hashSecret, readCookie } from "@/lib/review-auth";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const token = readCookie(request);
  if (token) await sql("delete from review_sessions where token_hash = $1", [hashSecret(token)]);
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie() } });
}
