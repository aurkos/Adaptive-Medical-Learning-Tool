import { sql } from "./db";
import { readSession } from "./review-auth";

export async function requireReviewer(request: Request) {
  const session = await readSession(request);
  if (!session || (session.role !== "reviewer" && session.role !== "admin")) return null;
  if (session.role === "admin") {
    return {
      role: "admin" as const,
      inviteId: "admin",
      name: "Administrator",
      credentials: "",
    };
  }
  if (!session.inviteId) return null;
  const rows = await sql<{
    id: string;
    reviewer_name: string;
    reviewer_credentials: string;
    revoked_at: string | null;
  }>("select id, reviewer_name, reviewer_credentials, revoked_at from reviewer_invites where id = $1", [session.inviteId]);
  const invite = rows[0];
  if (!invite || invite.revoked_at) return null;
  return {
    role: "reviewer" as const,
    inviteId: invite.id,
    name: invite.reviewer_name,
    credentials: invite.reviewer_credentials,
  };
}

export async function requireAdmin(request: Request) {
  const session = await readSession(request);
  return session?.role === "admin" ? session : null;
}
