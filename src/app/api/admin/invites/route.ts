import { randomBytes } from "node:crypto";
import { logReview } from "@/lib/case-bank";
import { requireAdmin } from "@/lib/review-access";
import { hashSecret, newToken } from "@/lib/review-auth";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

function inviteCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(10);
  const chars = [...bytes].map((value) => alphabet[value % alphabet.length]);
  return `EKG-${chars.slice(0, 5).join("")}-${chars.slice(5).join("")}`;
}

export async function POST(request: Request) {
  if (!(await requireAdmin(request))) return Response.json({ error: "Admin access is required." }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Enter the reviewer’s name and credentials." }, { status: 400 });
  }
  const payload = body as { name?: unknown; credentials?: unknown };
  const name = typeof payload.name === "string" ? payload.name.trim() : "";
  const credentials = typeof payload.credentials === "string" ? payload.credentials.trim() : "";
  if (name.length < 2 || credentials.length < 2) {
    return Response.json({ error: "Enter the reviewer’s name and credentials, such as MD." }, { status: 400 });
  }
  const code = inviteCode();
  const id = newToken();
  await sql(
    `insert into reviewer_invites (id, code_hash, reviewer_name, reviewer_credentials)
     values ($1, $2, $3, $4)`,
    [id, hashSecret(code), name, credentials],
  );
  await logReview("Administrator", "issue_invite", null, `${name}, ${credentials}`);
  const origin = new URL(request.url).origin;
  return Response.json({
    id,
    code,
    link: `${origin}/review?invite=${encodeURIComponent(code)}`,
    name,
    credentials,
  });
}
