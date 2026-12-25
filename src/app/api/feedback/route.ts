import { sql } from "@/lib/db";
import { allowRequest, clientKey } from "@/lib/rate-limit";

const ROLES = new Set(["student", "instructor", "clinician", "other"]);

export async function POST(request: Request) {
  if (!allowRequest(`feedback:${clientKey(request)}`, 8, 10 * 60 * 1000)) {
    return Response.json({ error: "Please wait before sending more feedback." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Feedback could not be read." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return Response.json({ error: "Feedback could not be read." }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;
  if (typeof payload.website === "string" && payload.website.trim() !== "") {
    return Response.json({ ok: true });
  }

  const rating = Number(payload.rating);
  const role = typeof payload.role === "string" ? payload.role : "";
  const comment = typeof payload.comment === "string" ? payload.comment.trim() : "";
  const context = typeof payload.context === "string" ? payload.context.trim().slice(0, 240) : "";

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return Response.json({ error: "Choose a rating from 1 to 5." }, { status: 400 });
  }
  if (!ROLES.has(role)) {
    return Response.json({ error: "Choose a role." }, { status: 400 });
  }
  if (comment.length < 8 || comment.length > 2000) {
    return Response.json({ error: "Write a comment between 8 and 2000 characters." }, { status: 400 });
  }

  try {
    await sql(
      "insert into tester_feedback (rating, role, comment, context) values ($1, $2, $3, $4)",
      [rating, role, comment, context || null],
    );
  } catch {
    return Response.json({ error: "Feedback could not be saved. Try again." }, { status: 500 });
  }

  return Response.json({ ok: true });
}
