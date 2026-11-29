import { describe, expect, it } from "vitest";
import { nextReplyRole } from "@shared/reviewThread";

describe("nextReplyRole", () => {
  it("enforces vendor response -> buyer rebuttal -> vendor final ordering", () => {
    expect(nextReplyRole([], "buyer")).toBeNull();
    expect(nextReplyRole([], "vendor")).toBe("vendor_response");
    expect(nextReplyRole(["vendor_response"], "vendor")).toBeNull();
    expect(nextReplyRole(["vendor_response"], "buyer")).toBe("buyer_rebuttal");
    expect(nextReplyRole(["vendor_response", "buyer_rebuttal"], "buyer")).toBeNull();
    expect(nextReplyRole(["vendor_response", "buyer_rebuttal"], "vendor")).toBe("vendor_final");
    expect(nextReplyRole(["vendor_response", "buyer_rebuttal", "vendor_final"], "vendor")).toBeNull();
  });

  it("lets an admin resolve at any point and closes the thread afterwards", () => {
    expect(nextReplyRole([], "admin")).toBe("admin_resolution");
    expect(nextReplyRole(["vendor_response"], "admin")).toBe("admin_resolution");
    for (const actor of ["buyer", "vendor", "admin"] as const) {
      expect(nextReplyRole(["vendor_response", "admin_resolution"], actor)).toBeNull();
    }
  });
});
