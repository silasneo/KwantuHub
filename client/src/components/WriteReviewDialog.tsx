import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import TurnstileField, { turnstileConfigured } from "@/components/TurnstileField";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { REVIEW_PROOF_MAX_BYTES } from "@shared/reviewThread";

const ratingWords = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

function readAsBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function WriteReviewDialog({
  open,
  onOpenChange,
  listingId,
  listingTitle,
  vendorName,
  existing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listingId: number;
  listingTitle: string;
  vendorName: string;
  /** A previously dismissed review being edited and resubmitted. */
  existing?: { rating: number; comment: string | null; moderationReason: string | null; hasProof: boolean; resubmissionsLeft: number } | null;
}) {
  const utils = trpc.useUtils();
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState(existing?.comment ?? "");
  const [proof, setProof] = useState<File | null>(null);
  const [proofError, setProofError] = useState<string>();
  const [turnstileToken, setTurnstileToken] = useState<string>();
  const [challengeKey, setChallengeKey] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setRating(existing?.rating ?? 0);
    setComment(existing?.comment ?? "");
    setProof(null);
    setProofError(undefined);
  }, [open, existing?.rating, existing?.comment]);

  const submit = trpc.buyer.submitReview.useMutation({
    onSuccess: result => {
      toast.success(result.resubmitted ? "Review resubmitted" : "Review submitted", {
        description: "A moderator will check it before it appears on this listing.",
      });
      utils.buyer.reviewEligibility.invalidate({ listingId });
      utils.buyer.reviews.invalidate();
      onOpenChange(false);
    },
    onError: error => toast.error(error.message || "Couldn't submit review"),
    onSettled: () => { setTurnstileToken(undefined); setChallengeKey(key => key + 1); },
  });

  const chooseProof = (file: File | undefined) => {
    setProofError(undefined);
    if (!file) return setProof(null);
    const extension = file.name.toLowerCase().split(".").pop();
    if (!["jpg", "jpeg", "pdf"].includes(extension ?? "")) {
      setProofError("Upload a JPG or PDF file.");
      return;
    }
    if (file.size > REVIEW_PROOF_MAX_BYTES) {
      setProofError("File must be 5 MB or smaller.");
      return;
    }
    setProof(file);
  };

  const canSubmit = rating > 0 && !submit.isPending && (!turnstileConfigured || Boolean(turnstileToken));
  const shown = hover || rating;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl bg-white max-h-[92vh] overflow-y-auto">
        <form
          className="space-y-5"
          onSubmit={async event => {
            event.preventDefault();
            if (!canSubmit) return;
            let proofPayload: { filename: string; fileBase64: string } | undefined;
            if (proof) {
              try {
                proofPayload = { filename: proof.name, fileBase64: await readAsBase64(proof) };
              } catch {
                setProofError("Couldn't read that file. Try another.");
                return;
              }
            }
            submit.mutate({ listingId, rating, comment: comment.trim() || undefined, turnstileToken, proof: proofPayload });
          }}
        >
          <DialogHeader>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#fe8129]">{existing ? "Edit & resubmit" : "Write a review"}</p>
            <DialogTitle className="font-serif text-2xl text-[#0a0a0a]">{listingTitle}</DialogTitle>
            <DialogDescription className="font-serif text-[#68635c]">
              Share your experience with {vendorName}. Reviews are checked by a moderator before they go live.
            </DialogDescription>
          </DialogHeader>

          {existing?.moderationReason && (
            <div className="text-sm font-serif bg-[#fff7f6] border border-[#f5c2c0] rounded p-3">
              <p className="font-bold text-[#b42318]">Why it was dismissed</p>
              <p className="text-[#4a453e] mt-1">{existing.moderationReason}</p>
              <p className="text-xs text-[#68635c] mt-2">
                {existing.resubmissionsLeft} {existing.resubmissionsLeft === 1 ? "resubmission" : "resubmissions"} left.
              </p>
            </div>
          )}

          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#68635c] mb-2">Your rating</span>
            <div className="flex items-center gap-3" onMouseLeave={() => setHover(0)}>
              <div role="radiogroup" aria-label="Rating" className="flex gap-1">
                {[1, 2, 3, 4, 5].map(value => (
                  <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} star${value > 1 ? "s" : ""}`}
                    onMouseEnter={() => setHover(value)} onClick={() => setRating(value)}
                    className={`text-3xl leading-none transition-transform hover:scale-110 ${value <= shown ? "text-[#d71466]" : "text-[#e2d9cd]"}`}>
                    ★
                  </button>
                ))}
              </div>
              <span className="text-sm font-serif text-[#68635c]">{ratingWords[shown] || "Select a rating"}</span>
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#68635c]">Your review</span>
            <textarea rows={5} maxLength={2000} value={comment} onChange={event => setComment(event.target.value)}
              placeholder="What was it like working with this vendor? What should other buyers know?"
              className="w-full border border-[#d9d0c4] rounded px-3 py-2 bg-[#faf6f0] font-serif text-sm focus:outline-none focus:border-[#d71466]" />
            <span className="block text-right text-[11px] text-[#a39b90]">{comment.length}/2000</span>
          </label>

          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#68635c] mb-1.5">Proof of transaction (optional)</span>
            <div className="flex flex-wrap items-center gap-3 border border-dashed border-[#d9c7b3] rounded p-3 bg-[#fffdfa]">
              <button type="button" onClick={() => fileInput.current?.click()}
                className="text-xs font-bold uppercase tracking-wider border border-[#d9d0c4] bg-white rounded px-3 py-2 hover:border-[#d71466] hover:text-[#d71466]">
                {proof ? "Replace file" : "Choose file"}
              </button>
              <span className="text-sm font-serif text-[#4a453e] truncate max-w-[16rem]">
                {proof ? proof.name : existing?.hasProof ? "Previous proof kept on file" : "JPG or PDF, up to 5 MB"}
              </span>
              {proof && <button type="button" onClick={() => { setProof(null); if (fileInput.current) fileInput.current.value = ""; }} className="text-xs text-[#68635c] hover:text-[#b42318]">Remove</button>}
              <input ref={fileInput} type="file" accept=".jpg,.jpeg,.pdf,image/jpeg,application/pdf" className="hidden"
                onChange={event => chooseProof(event.target.files?.[0])} />
            </div>
            {proofError && <p className="text-xs text-[#b42318] mt-1.5">{proofError}</p>}
            <p className="text-xs text-[#68635c] mt-1.5">🔒 Only KwantuHub admins can see this file. It's never shown to the vendor or the public.</p>
          </div>

          <TurnstileField key={challengeKey} action="submit_review" onToken={setTurnstileToken} />

          <DialogFooter className="gap-2">
            <button type="button" onClick={() => onOpenChange(false)} className="text-xs font-bold uppercase tracking-wider text-[#68635c] hover:text-[#0a0a0a] px-4 py-2">
              Cancel
            </button>
            <button type="submit" disabled={!canSubmit}
              className="text-xs font-bold uppercase tracking-wider text-white brand-gradient px-5 py-3 rounded disabled:opacity-40">
              {submit.isPending ? "Submitting…" : existing ? "Resubmit review" : "Submit review"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
