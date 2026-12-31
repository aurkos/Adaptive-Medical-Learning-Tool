import { learnerVisibleCases } from "@/lib/case-bank";

export const dynamic = "force-dynamic";

export async function GET() {
  const { previewMode, approvedCount, cases } = await learnerVisibleCases();
  return Response.json({
    previewMode,
    approvedCount,
    visibleCount: cases.length,
    showPreviewBanner: approvedCount === 0 || previewMode,
  });
}
