import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type PromptOptions = {
  title: string;
  description?: string;
  label?: string;
  placeholder?: string;
  confirmLabel?: string;
  defaultValue?: string;
  /** Minimum trimmed length; 0 makes the field optional. Defaults to 1. */
  minLength?: number;
  maxLength?: number;
  multiline?: boolean;
  tone?: "default" | "danger";
  /** Set false for a plain confirmation with no text field. */
  input?: boolean;
};

type PendingPrompt = PromptOptions & { resolve: (value: string | null) => void };

const PromptContext = createContext<((options: PromptOptions) => Promise<string | null>) | null>(null);

/** Promise-based, in-app replacement for window.prompt. Resolves null when cancelled. */
export function usePrompt() {
  const prompt = useContext(PromptContext);
  if (!prompt) throw new Error("usePrompt must be used inside PromptDialogProvider");
  return prompt;
}

/** In-app replacement for window.confirm. */
export function useConfirm() {
  const prompt = usePrompt();
  return useCallback(
    async (options: Omit<PromptOptions, "input" | "minLength" | "label">) =>
      (await prompt({ ...options, input: false, minLength: 0 })) !== null,
    [prompt],
  );
}

export function PromptDialogProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingPrompt | null>(null);
  const [value, setValue] = useState("");
  const pendingRef = useRef<PendingPrompt | null>(null);

  const prompt = useCallback((options: PromptOptions) => new Promise<string | null>(resolve => {
    pendingRef.current?.resolve(null);
    const next = { ...options, resolve };
    pendingRef.current = next;
    setValue(options.defaultValue ?? "");
    setPending(next);
  }), []);

  const finish = (result: string | null) => {
    pendingRef.current?.resolve(result);
    pendingRef.current = null;
    setPending(null);
  };

  const hasInput = pending?.input !== false;
  const minLength = hasInput ? pending?.minLength ?? 1 : 0;
  const trimmed = value.trim();
  const valid = trimmed.length >= minLength;
  const fieldClass = "w-full border border-[#d9d0c4] rounded px-3 py-2 bg-[#faf6f0] font-serif text-sm focus:outline-none focus:border-[#d71466]";

  return (
    <PromptContext.Provider value={prompt}>
      {children}
      <Dialog open={Boolean(pending)} onOpenChange={open => { if (!open) finish(null); }}>
        <DialogContent className="sm:max-w-lg bg-white">
          <form
            onSubmit={event => { event.preventDefault(); if (valid) finish(trimmed); }}
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl text-[#0a0a0a]">{pending?.title}</DialogTitle>
              {pending?.description && <DialogDescription className="font-serif text-[#68635c]">{pending.description}</DialogDescription>}
            </DialogHeader>
            {hasInput && <label className="block space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#68635c]">
                {pending?.label ?? "Reason"}{minLength === 0 ? " (optional)" : ""}
              </span>
              {pending?.multiline === false ? (
                <input autoFocus value={value} onChange={event => setValue(event.target.value)} maxLength={pending?.maxLength ?? 1000}
                  placeholder={pending?.placeholder} className={fieldClass} />
              ) : (
                <textarea autoFocus rows={4} value={value} onChange={event => setValue(event.target.value)} maxLength={pending?.maxLength ?? 1000}
                  placeholder={pending?.placeholder} className={fieldClass} />
              )}
            </label>}
            {minLength > 1 && !valid && trimmed.length > 0 && (
              <p className="text-xs text-[#68635c]">Please enter at least {minLength} characters.</p>
            )}
            <DialogFooter className="gap-2">
              <button type="button" onClick={() => finish(null)} className="text-xs font-bold uppercase tracking-wider text-[#68635c] hover:text-[#0a0a0a] px-4 py-2">
                Cancel
              </button>
              <button type="submit" disabled={!valid}
                className={`text-xs font-bold uppercase tracking-wider text-white px-5 py-2.5 rounded disabled:opacity-40 ${pending?.tone === "danger" ? "bg-[#b42318] hover:bg-[#912018]" : "brand-gradient"}`}>
                {pending?.confirmLabel ?? "Confirm"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PromptContext.Provider>
  );
}
