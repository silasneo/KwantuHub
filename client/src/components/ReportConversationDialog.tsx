import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const REPORT_REASONS = [
  "Spam or scam",
  "Harassment or abusive language",
  "Suspicious payment request",
  "Off-platform pressure",
  "Inappropriate content",
  "Something else",
] as const;

export function ReportConversationDialog({
  open,
  onOpenChange,
  counterpartName,
  pending,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  counterpartName: string;
  pending: boolean;
  onSubmit: (report: { reason: string; details?: string }) => void;
}) {
  const [reason, setReason] = useState<string>("");
  const [details, setDetails] = useState("");
  const needsDetails = reason === "Something else";
  const valid = Boolean(reason) && (!needsDetails || details.trim().length >= 5);

  return (
    <Dialog open={open} onOpenChange={next => { if (!next) { setReason(""); setDetails(""); } onOpenChange(next); }}>
      <DialogContent className="sm:max-w-lg bg-white">
        <form
          className="space-y-5"
          onSubmit={event => {
            event.preventDefault();
            if (valid) onSubmit({ reason, details: details.trim() || undefined });
          }}
        >
          <DialogHeader>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#fe8129]">Trust & safety</p>
            <DialogTitle className="font-serif text-2xl text-[#0a0a0a]">Report conversation</DialogTitle>
            <DialogDescription className="font-serif text-[#68635c]">
              Tell us what's wrong in your conversation with {counterpartName}. A moderator will review it privately; {counterpartName} won't see who reported it.
            </DialogDescription>
          </DialogHeader>
          <fieldset className="grid gap-2">
            <legend className="text-[11px] font-bold uppercase tracking-wider text-[#68635c] mb-2">Reason</legend>
            {REPORT_REASONS.map(option => (
              <label key={option}
                className={`flex items-center gap-3 rounded border px-3 py-2.5 text-sm font-serif cursor-pointer transition ${reason === option ? "border-[#d71466] bg-[#fdf2f7] text-[#0a0a0a]" : "border-[#e6ddd0] hover:border-[#d9c7b3] text-[#4a453e]"}`}>
                <input type="radio" name="report-reason" value={option} checked={reason === option}
                  onChange={() => setReason(option)} className="accent-[#d71466]" />
                {option}
              </label>
            ))}
          </fieldset>
          <label className="block space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#68635c]">
              Details{needsDetails ? "" : " (optional)"}
            </span>
            <textarea rows={3} maxLength={2000} value={details} onChange={event => setDetails(event.target.value)}
              placeholder="Add anything that helps a moderator understand the issue."
              className="w-full border border-[#d9d0c4] rounded px-3 py-2 bg-[#faf6f0] font-serif text-sm focus:outline-none focus:border-[#d71466]" />
          </label>
          <DialogFooter className="gap-2">
            <button type="button" onClick={() => onOpenChange(false)} className="text-xs font-bold uppercase tracking-wider text-[#68635c] hover:text-[#0a0a0a] px-4 py-2">
              Cancel
            </button>
            <button type="submit" disabled={!valid || pending}
              className="text-xs font-bold uppercase tracking-wider text-white brand-gradient px-5 py-2.5 rounded disabled:opacity-40">
              {pending ? "Sending…" : "Submit report"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
