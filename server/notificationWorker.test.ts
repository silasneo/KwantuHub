import { describe, expect, it } from "vitest";
import {
  calculateRetryDelay,
  getEmailPreferenceField,
  notificationCopy,
  toNotificationType,
} from "./notificationWorker";

describe("notification worker policy", () => {
  it("maps event types to persisted notification types", () => {
    expect(toNotificationType("INQUIRY_CREATED")).toBe("inquiry_created");
    expect(toNotificationType("INQUIRY_REPLY_RECEIVED")).toBe("inquiry_reply_received");
    expect(getEmailPreferenceField("INQUIRY_REPLY_RECEIVED")).toBe("emailReplies");
    expect(getEmailPreferenceField("VENDOR_APPROVED")).toBe("emailAccount");
  });

  it("builds stable inquiry notification copy", () => {
    expect(
      notificationCopy({
        eventType: "INQUIRY_CREATED",
        idempotencyKey: "test",
        recipientUserId: 2,
        entityType: "inquiry",
        entityId: 9,
        payload: { subject: "Question about a listing" },
      })
    ).toEqual({
      title: "New inquiry received",
      body: "Question about a listing",
    });

    expect(
      notificationCopy({
        eventType: "VENDOR_APPROVED",
        idempotencyKey: "vendor:1",
        recipientUserId: 5,
        entityType: "vendor",
        entityId: 1,
        payload: { businessName: "Ankara Arts" },
      })
    ).toEqual({
      title: "Vendor application approved",
      body: "Your vendor profile is now approved.",
    });

    expect(
      notificationCopy({
        eventType: "REVIEW_MODERATED",
        idempotencyKey: "rev:1",
        recipientUserId: 10,
        entityType: "review",
        entityId: 4,
        payload: { status: "approved" },
      })
    ).toEqual({
      title: "Your review is live",
      body: "Your review was approved and is now visible to other buyers.",
    });

    const dismissed = notificationCopy({
      eventType: "REVIEW_MODERATED",
      idempotencyKey: "rev:2",
      recipientUserId: 10,
      entityType: "review",
      entityId: 5,
      payload: { status: "rejected", reason: "Please remove personal contact details.", resubmissionsLeft: 1, listingTitle: "Kente Scarf" },
    });
    expect(dismissed.title).toBe("Your review was dismissed");
    expect(dismissed.body).toContain('Your review of "Kente Scarf" was not published. Reason: Please remove personal contact details.');
    expect(dismissed.body).toContain("(1 attempt left)");
  });

  it("uses bounded exponential retry delays", () => {
    expect(calculateRetryDelay(1)).toBe(60_000);
    expect(calculateRetryDelay(3)).toBe(240_000);
    expect(calculateRetryDelay(99)).toBe(1_920_000);
  });
});
