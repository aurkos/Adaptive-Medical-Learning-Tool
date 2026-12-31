export type ReviewStatus = "draft" | "in_review" | "approved" | "needs_changes";
export type ReviewDecision = "approve" | "request_changes";

export function statusAfterDecision(
  decision: ReviewDecision,
  distinctApprovals: number,
  requiredApprovals: number,
): ReviewStatus {
  if (decision === "request_changes") return "needs_changes";
  return distinctApprovals >= requiredApprovals ? "approved" : "in_review";
}

export function contentEditResetsReview(input: {
  previousSignalHash: string;
  nextSignalHash: string;
  previousAnswerKey: string;
  nextAnswerKey: string;
}): boolean {
  return input.previousSignalHash !== input.nextSignalHash || input.previousAnswerKey !== input.nextAnswerKey;
}

export function learnerMaySeeCase(status: ReviewStatus, previewMode: boolean): boolean {
  return status === "approved" || previewMode;
}
