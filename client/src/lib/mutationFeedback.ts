import type { Mutation, MutationCacheNotifyEvent } from "@tanstack/react-query";
import { toast } from "sonner";

export type FeedbackToast = string | { title: string; description?: string };

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: {
      /** Success toast shown by the global mutation handler. */
      successToast?: FeedbackToast;
      /** Set false when the component already renders the error inline. */
      errorToast?: false | string;
    };
  }
}

const show = (kind: "success" | "error", value: FeedbackToast) =>
  typeof value === "string" ? toast[kind](value) : toast[kind](value.title, { description: value.description });

export function readableError(message: string | undefined) {
  if (!message) return "Please try again.";
  if (message.trim().startsWith("[")) {
    try {
      const issues = JSON.parse(message) as Array<{ message?: string }>;
      const first = issues.find(issue => issue.message)?.message;
      if (first) return first;
    } catch { /* not a zod payload */ }
  }
  return message;
}

/**
 * Site-wide action feedback, opt-in per mutation via `meta`: `successToast` toasts on success, and any
 * mutation with feedback meta also toasts its failure unless it handles errors itself (`onError`) or
 * renders them inline (`errorToast: false`). Mutations without meta keep their own inline feedback.
 */
export function handleMutationFeedback(event: MutationCacheNotifyEvent) {
  if (event.type !== "updated") return;
  const mutation = event.mutation as Mutation<unknown, Error, unknown, unknown>;
  const meta = mutation.options.meta;
  if (!meta) return;
  if (event.action.type === "success" && meta.successToast) show("success", meta.successToast);
  if (event.action.type === "error" && !mutation.options.onError && meta.errorToast !== false) {
    show("error", {
      title: typeof meta.errorToast === "string" ? meta.errorToast : "That didn't work",
      description: readableError(mutation.state.error?.message),
    });
  }
}
