import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { handleMutationFeedback, readableError } from "./mutationFeedback";

const event = (type: "success" | "error", options: Record<string, unknown>, error?: Error) =>
  ({ type: "updated", action: { type }, mutation: { options, state: { error } } }) as never;

describe("handleMutationFeedback", () => {
  beforeEach(() => { toast.success.mockClear(); toast.error.mockClear(); });

  it("shows success toasts only for mutations that opt in", () => {
    handleMutationFeedback(event("success", {}));
    handleMutationFeedback(event("success", { meta: { successToast: "Reply sent" } }));
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Reply sent");
  });

  it("toasts errors for opted-in mutations unless handled inline or by onError", () => {
    const failure = new Error("Inquiry not found");
    handleMutationFeedback(event("error", {}, failure));
    handleMutationFeedback(event("error", { meta: { successToast: "x", errorToast: false } }, failure));
    handleMutationFeedback(event("error", { meta: { successToast: "x" }, onError: () => undefined }, failure));
    expect(toast.error).not.toHaveBeenCalled();

    handleMutationFeedback(event("error", { meta: { errorToast: "Couldn't mark as read" } }, failure));
    expect(toast.error).toHaveBeenCalledWith("Couldn't mark as read", { description: "Inquiry not found" });
  });

  it("turns zod issue payloads into a readable message", () => {
    expect(readableError(JSON.stringify([{ code: "too_small", message: "Reply is required" }]))).toBe("Reply is required");
    expect(readableError("Plain failure")).toBe("Plain failure");
  });
});
