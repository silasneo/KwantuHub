export const REVIEW_REPLY_ROLES = ["vendor_response", "buyer_rebuttal", "vendor_final", "admin_resolution"] as const;
export type ReviewReplyRole = (typeof REVIEW_REPLY_ROLES)[number];
export type ReviewThreadActor = "buyer" | "vendor" | "admin";

export const MAX_REVIEW_RESUBMISSIONS = 2;
export const REVIEW_PROOF_MAX_BYTES = 5 * 1024 * 1024;

export const REVIEW_REPLY_LABELS: Record<ReviewReplyRole, string> = {
  vendor_response: "Vendor response",
  buyer_rebuttal: "Buyer counter-response",
  vendor_final: "Vendor final response",
  admin_resolution: "KwantuHub resolution",
};

/**
 * The thread is strictly ordered: vendor response -> one buyer rebuttal -> one vendor
 * final counter. An admin resolution may be posted at any point and closes the thread.
 */
export function nextReplyRole(existing: readonly ReviewReplyRole[], actor: ReviewThreadActor): ReviewReplyRole | null {
  const has = (role: ReviewReplyRole) => existing.includes(role);
  if (has("admin_resolution")) return null;
  if (actor === "admin") return "admin_resolution";
  if (actor === "vendor") {
    if (!has("vendor_response")) return "vendor_response";
    return has("buyer_rebuttal") && !has("vendor_final") ? "vendor_final" : null;
  }
  return has("vendor_response") && !has("buyer_rebuttal") ? "buyer_rebuttal" : null;
}
