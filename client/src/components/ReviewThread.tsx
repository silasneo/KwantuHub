import { useState, type ReactNode } from "react";
import { REVIEW_REPLY_LABELS, nextReplyRole, type ReviewReplyRole, type ReviewThreadActor } from "@shared/reviewThread";

export type ThreadReply = {
  id: number;
  role: ReviewReplyRole;
  body: string;
  createdAt: Date | string;
  hiddenAt?: Date | string | null;
  hiddenReason?: string | null;
};

const roleStyles: Record<ReviewReplyRole, { rail: string; chip: string; card: string }> = {
  vendor_response: { rail: "bg-[#fe8129]", chip: "bg-[#fff1e6] text-[#b85a12]", card: "bg-[#fffaf5] border-[#f6dcc4]" },
  buyer_rebuttal: { rail: "bg-[#d71466]", chip: "bg-[#fdf2f7] text-[#b0104f]", card: "bg-[#fffafc] border-[#f3d3e1]" },
  vendor_final: { rail: "bg-[#fe8129]", chip: "bg-[#fff1e6] text-[#b85a12]", card: "bg-[#fffaf5] border-[#f6dcc4]" },
  admin_resolution: { rail: "bg-[#0a0a0a]", chip: "bg-[#0a0a0a] text-white", card: "bg-[#f6f4f1] border-[#d9d0c4]" },
};

const formatDate = (value: Date | string) => new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export function Stars({ rating, className = "" }: { rating: number; className?: string }) {
  return (
    <span className={`tracking-wider ${className}`} aria-label={`${rating} out of 5 stars`}>
      <span className="text-[#d71466]">{"★".repeat(rating)}</span>
      <span className="text-[#e2d9cd]">{"★".repeat(Math.max(0, 5 - rating))}</span>
    </span>
  );
}

/**
 * Original review followed by its structured replies. Each entry is labelled so the
 * original review, vendor responses, buyer rebuttal and admin resolution are distinct.
 */
export function ReviewThread({
  review,
  authorName,
  replies,
  renderReplyActions,
  footer,
}: {
  review: { rating: number; comment: string | null; createdAt: Date | string };
  authorName: string;
  replies: readonly ThreadReply[];
  renderReplyActions?: (reply: ThreadReply) => ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#68635c] border border-[#e6ddd0] rounded-full px-2 py-0.5">Original review</span>
          <span className="font-bold text-sm text-[#0a0a0a]">{authorName}</span>
        </div>
        <span className="text-xs text-[#888]">{formatDate(review.createdAt)}</span>
      </div>
      <Stars rating={review.rating} className="block mt-2" />
      <p className="font-serif text-[#333] mt-2 whitespace-pre-line">{review.comment || "No written feedback."}</p>

      {replies.length > 0 && (
        <ol className="mt-4 space-y-3 pl-3 sm:pl-6 border-l border-[#eee8df]">
          {replies.map(reply => {
            const style = roleStyles[reply.role];
            return (
              <li key={reply.id} className={`relative rounded border p-4 ${style.card} ${reply.hiddenAt ? "opacity-60" : ""}`}>
                <span aria-hidden className={`absolute left-0 top-3 bottom-3 w-[3px] rounded-r ${style.rail}`} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-[10px] font-bold uppercase tracking-widest rounded-full px-2 py-0.5 ${style.chip}`}>
                    {REVIEW_REPLY_LABELS[reply.role]}
                  </span>
                  <span className="text-xs text-[#888]">{formatDate(reply.createdAt)}</span>
                </div>
                <p className="font-serif text-sm text-[#333] mt-2 whitespace-pre-line">{reply.body}</p>
                {reply.hiddenAt && (
                  <p className="text-xs text-[#b42318] mt-2">Hidden by moderator{reply.hiddenReason ? `: ${reply.hiddenReason}` : ""}</p>
                )}
                {renderReplyActions?.(reply)}
              </li>
            );
          })}
        </ol>
      )}
      {footer}
    </div>
  );
}

const composerCopy: Record<ReviewReplyRole, { prompt: string; placeholder: string; button: string }> = {
  vendor_response: { prompt: "Respond to this review", placeholder: "Thank the buyer, add context, or explain your side professionally.", button: "Post response" },
  buyer_rebuttal: { prompt: "Add your one counter-response", placeholder: "Reply to the vendor's response. You can post one counter-response.", button: "Post counter-response" },
  vendor_final: { prompt: "Add your final response", placeholder: "This is your last reply in this thread.", button: "Post final response" },
  admin_resolution: { prompt: "Post a final resolution", placeholder: "Summarise the outcome. This closes the thread for everyone.", button: "Post resolution" },
};

/** Shows a reply box only when the actor is allowed to post the next entry in the thread. */
export function ReviewReplyComposer({
  actor,
  replies,
  pending,
  onSubmit,
}: {
  actor: ReviewThreadActor;
  replies: readonly ThreadReply[];
  pending: boolean;
  onSubmit: (body: string, reset: () => void) => void;
}) {
  const [body, setBody] = useState("");
  const [open, setOpen] = useState(false);
  const role = nextReplyRole(replies.map(reply => reply.role), actor);
  if (!role) return null;
  const copy = composerCopy[role];
  const minLength = role === "admin_resolution" ? 5 : 2;

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="mt-4 text-xs font-bold uppercase tracking-wider text-[#d71466] hover:underline">
        {copy.prompt} →
      </button>
    );
  }

  return (
    <form
      className="mt-4 space-y-2"
      onSubmit={event => {
        event.preventDefault();
        if (body.trim().length >= minLength) onSubmit(body.trim(), () => { setBody(""); setOpen(false); });
      }}
    >
      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#68635c]">{copy.prompt}</label>
      <textarea autoFocus rows={3} maxLength={2000} value={body} onChange={event => setBody(event.target.value)} placeholder={copy.placeholder}
        className="w-full border border-[#d9d0c4] rounded px-3 py-2 bg-[#faf6f0] font-serif text-sm focus:outline-none focus:border-[#d71466]" />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending || body.trim().length < minLength}
          className="text-xs font-bold uppercase tracking-wider text-white brand-gradient px-4 py-2 rounded disabled:opacity-40">
          {pending ? "Posting…" : copy.button}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-xs font-bold uppercase tracking-wider text-[#68635c] hover:text-[#0a0a0a]">Cancel</button>
      </div>
    </form>
  );
}

export function ReviewStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; className: string }> = {
    pending: { label: "Awaiting moderation", className: "bg-[#fff6e0] text-[#8a5a00] border-[#f2dca5]" },
    approved: { label: "Live", className: "bg-[#ecf8f0] text-[#1b6b3a] border-[#bfe5cc]" },
    rejected: { label: "Dismissed", className: "bg-[#fdecec] text-[#b42318] border-[#f5c2c0]" },
  };
  const entry = map[status] ?? { label: status, className: "bg-[#f6f4f1] text-[#68635c] border-[#e6ddd0]" };
  return <span className={`text-[10px] font-bold uppercase tracking-widest border rounded-full px-2.5 py-1 ${entry.className}`}>{entry.label}</span>;
}
