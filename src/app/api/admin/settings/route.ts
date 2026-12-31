import { logReview, setSetting } from "@/lib/case-bank";
import { requireAdmin } from "@/lib/review-access";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await requireAdmin(request))) return Response.json({ error: "Admin access is required." }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "The setting could not be read." }, { status: 400 });
  }
  const payload = body as { previewMode?: unknown; requiredApprovals?: unknown };
  if (typeof payload.previewMode === "boolean") {
    await setSetting("preview_mode", payload.previewMode ? "true" : "false");
    await logReview("Administrator", "set_preview_mode", null, payload.previewMode ? "on" : "off");
  }
  if (payload.requiredApprovals === 1 || payload.requiredApprovals === 2) {
    await setSetting("required_approvals", String(payload.requiredApprovals));
    await logReview("Administrator", "set_required_approvals", null, String(payload.requiredApprovals));
  }
  return Response.json({ ok: true });
}
