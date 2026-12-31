import { requireReviewer } from "@/lib/review-access";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const reviewer = await requireReviewer(request);
  if (!reviewer) return Response.json({ signedIn: false }, { status: 401 });
  return Response.json({ signedIn: true, ...reviewer });
}
