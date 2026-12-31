import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { sql } from "./db";

const COOKIE = "ekguide_review";

export function hashSecret(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function newToken(): string {
  return randomBytes(24).toString("hex");
}

export function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function readCookie(request: Request): string {
  const header = request.headers.get("cookie") ?? "";
  const match = header.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`));
  return match ? decodeURIComponent(match.slice(COOKIE.length + 1)) : "";
}

export function sessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200${secure}`;
}

export function clearSessionCookie(): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export async function createSession(role: "admin" | "reviewer", inviteId: string | null): Promise<string> {
  const token = newToken();
  await sql("insert into review_sessions (token_hash, role, invite_id, expires_at) values ($1, $2, $3, now() + interval '12 hours')", [
    hashSecret(token),
    role,
    inviteId,
  ]);
  return token;
}

export async function readSession(request: Request): Promise<{ role: "admin" | "reviewer"; inviteId: string | null } | null> {
  const token = readCookie(request);
  if (!token) return null;
  const rows = await sql<{ role: "admin" | "reviewer"; invite_id: string | null }>(
    "select role, invite_id from review_sessions where token_hash = $1 and expires_at > now()",
    [hashSecret(token)],
  );
  return rows[0] ? { role: rows[0].role, inviteId: rows[0].invite_id } : null;
}

export function adminKeyConfigured(): boolean {
  return (process.env.REVIEW_ADMIN_KEY?.trim() ?? "") !== "";
}

export function adminKeyMatches(candidate: string): boolean {
  const expected = process.env.REVIEW_ADMIN_KEY?.trim() ?? "";
  if (!expected || !candidate) return false;
  return safeEqual(hashSecret(candidate), hashSecret(expected));
}
