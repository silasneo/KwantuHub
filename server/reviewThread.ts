import { TRPCError } from "@trpc/server";
import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { listings, reviewReplies, reviews, vendorProfiles } from "../drizzle/schema";
import { REVIEW_PROOF_MAX_BYTES, nextReplyRole, type ReviewReplyRole, type ReviewThreadActor } from "@shared/reviewThread";
import { getDb } from "./db";
import { enqueueNotificationEvent } from "./notificationWorker";
import { storagePut } from "./storage";

type Database = NonNullable<Awaited<ReturnType<typeof getDb>>>;

export { MAX_REVIEW_RESUBMISSIONS, REVIEW_PROOF_MAX_BYTES, nextReplyRole } from "@shared/reviewThread";
export type { ReviewReplyRole, ReviewThreadActor } from "@shared/reviewThread";

const proofTypes: Record<string, { mimeType: string; matches: (data: Buffer) => boolean }> = {
  pdf: { mimeType: "application/pdf", matches: data => data.subarray(0, 5).toString() === "%PDF-" },
  jpg: { mimeType: "image/jpeg", matches: data => data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff },
  jpeg: { mimeType: "image/jpeg", matches: data => data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff },
};

/** Validates a base64 JPG/PDF proof of transaction and stores it under a private key. */
export async function storeReviewProof(buyerId: number, proof: { filename: string; fileBase64: string }) {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(proof.fileBase64)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid proof file encoding" });
  }
  const data = Buffer.from(proof.fileBase64, "base64");
  if (!data.length || data.length > REVIEW_PROOF_MAX_BYTES) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Proof of transaction must be 5 MB or smaller" });
  }
  const extension = proof.filename.toLowerCase().split(".").pop() ?? "";
  const type = proofTypes[extension];
  if (!type || !type.matches(data)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Proof of transaction must be a valid JPG or PDF" });
  }
  const key = `private/review-proof/${buyerId}/${randomUUID()}.${extension === "jpeg" ? "jpg" : extension}`;
  try {
    await storagePut(key, data, type.mimeType);
  } catch (error) {
    console.error("[Reviews] Proof upload failed:", error);
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Proof could not be stored securely. Please try again." });
  }
  return { key, mimeType: type.mimeType };
}

export async function reviewRepliesFor(db: Database, reviewIds: number[], includeHidden = false) {
  if (!reviewIds.length) return new Map<number, (typeof reviewReplies.$inferSelect)[]>();
  const rows = await db.select().from(reviewReplies)
    .where(and(inArray(reviewReplies.reviewId, reviewIds), includeHidden ? undefined : isNull(reviewReplies.hiddenAt)))
    .orderBy(asc(reviewReplies.createdAt), asc(reviewReplies.id));
  const byReview = new Map<number, typeof rows>();
  for (const row of rows) byReview.set(row.reviewId, [...(byReview.get(row.reviewId) ?? []), row]);
  return byReview;
}

/** Public projection: never exposes author IDs or moderation metadata. */
export function publicReplies(rows: (typeof reviewReplies.$inferSelect)[] = []) {
  return rows.map(({ id, role, body, createdAt }) => ({ id, role, body, createdAt }));
}

export async function postReviewReply(db: Database, input: {
  reviewId: number; userId: number; actor: ReviewThreadActor; body: string; vendorId?: number;
}) {
  return db.transaction(async tx => {
    const [review] = await tx.select().from(reviews).where(eq(reviews.id, input.reviewId)).for("update");
    const owns = review && (input.actor === "admin" ||
      (input.actor === "buyer" && review.buyerId === input.userId) ||
      (input.actor === "vendor" && input.vendorId !== undefined && review.vendorId === input.vendorId));
    if (!review || !owns) throw new TRPCError({ code: "NOT_FOUND", message: "Review not found." });
    if (review.status !== "approved") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Only published reviews can receive responses." });
    }
    const existing = await tx.select({ role: reviewReplies.role }).from(reviewReplies).where(eq(reviewReplies.reviewId, review.id));
    const role = nextReplyRole(existing.map(row => row.role), input.actor);
    if (!role) throw new TRPCError({ code: "CONFLICT", message: "It is not your turn to respond in this review thread." });
    const [created] = await tx.insert(reviewReplies).values({ reviewId: review.id, authorId: input.userId, role, body: input.body });

    const [context] = await tx.select({ title: listings.title, slug: listings.slug, vendorUserId: vendorProfiles.userId })
      .from(listings).innerJoin(vendorProfiles, eq(vendorProfiles.id, listings.vendorId))
      .where(eq(listings.id, review.listingId)).limit(1);
    const recipients = role === "buyer_rebuttal" ? [{ id: context?.vendorUserId, url: "/vendor?tab=reviews" }]
      : role === "admin_resolution" ? [{ id: review.buyerId, url: "/account?tab=reviews" }, { id: context?.vendorUserId, url: "/vendor?tab=reviews" }]
      : [{ id: review.buyerId, url: "/account?tab=reviews" }];
    for (const recipient of recipients) {
      if (!recipient.id || recipient.id === input.userId) continue;
      await enqueueNotificationEvent(tx, {
        eventType: "REVIEW_THREAD_REPLY",
        idempotencyKey: `review_reply:${created.insertId}:${recipient.id}`,
        recipientUserId: recipient.id,
        actorUserId: input.userId,
        entityType: "review",
        entityId: review.id,
        payload: { reviewId: review.id, listingId: review.listingId, listingTitle: context?.title, role, actionUrl: recipient.url },
      });
    }
    return { replyId: created.insertId, role };
  });
}
