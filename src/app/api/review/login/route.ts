import { sql } from "@/lib/db";
import { ensureCaseBank, logReview } from "@/lib/case-bank";
import { createSession, hashSecret, sessionCookie } from "@/lib/review-auth";
import { allowRequest, clientKey } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!allowRequest(`review-login:${clientKey(request)}`, 8, 10 * 60 * 1000)) {
    return Response.json({ error: "Too many sign-in attempts." }, { status: 429 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Enter a reviewer access code." }, { status: 400 });
  }
  const code = typeof (body as { code?: unknown }).code === "string" ? (body as { code: string }).code.trim() : "";
  if (!code) return Response.json({ error: "Enter a reviewer access code." }, { status: 400 });

  await ensureCaseBank();
  const rows = await sql<{ id: string; reviewer_name: string; reviewer_credentials: string; revoked_at: string | null }>(
    "select id, reviewer_name, reviewer_credentials, revoked_at from reviewer_invites where code_hash = $1",
    [hashSecret(code)],
  );
  const invite = rows[0];
  if (!invite || invite.revoked_at) {
    return Response.json({ error: "That reviewer code is not valid." }, { status: 401 });
  }
  await sql("update reviewer_invites set last_used_at = now() where id = $1", [invite.id]);
  const token = await createSession("reviewer", invite.id);
  await logReview(invite.reviewer_name, "reviewer_login", null, invite.reviewer_credentials);
  return Response.json(
    { name: invite.reviewer_name, credentials: invite.reviewer_credentials },
    { headers: { "Set-Cookie": sessionCookie(token) } },
  );
}
