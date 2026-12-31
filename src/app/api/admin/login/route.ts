import { ensureCaseBank, logReview } from "@/lib/case-bank";
import { adminKeyConfigured, adminKeyMatches, createSession, sessionCookie } from "@/lib/review-auth";
import { allowRequest, clientKey } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!allowRequest(`admin-login:${clientKey(request)}`, 8, 10 * 60 * 1000)) {
    return Response.json({ error: "Too many sign-in attempts." }, { status: 429 });
  }
  if (!adminKeyConfigured()) {
    return Response.json({ error: "The review admin key is not configured on this server." }, { status: 503 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Enter the admin key." }, { status: 400 });
  }
  const key = typeof (body as { key?: unknown }).key === "string" ? (body as { key: string }).key.trim() : "";
  if (!adminKeyMatches(key)) return Response.json({ error: "That admin key is not valid." }, { status: 401 });
  await ensureCaseBank();
  const token = await createSession("admin", null);
  await logReview("Administrator", "admin_login", null, "");
  return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie(token) } });
}
