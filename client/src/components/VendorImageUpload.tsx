import { useId, useState } from "react";
import { ArrowLeft, ImagePlus, Loader2, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { mediaUrl } from "@/lib/storage";

const MAX_BYTES = 5 * 1024 * 1024;

function readBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Image could not be read."));
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(file);
  });
}

export function VendorImageUpload({ label, value, onChange, max = 1, disabled = false, onBusy, hideLegend = false }: {
  label: string; value: string[]; onChange: (urls: string[]) => void; max?: number; disabled?: boolean; onBusy?: (busy: boolean) => void; hideLegend?: boolean;
}) {
  const id = useId();
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(0);
  const upload = trpc.vendor.uploadImage.useMutation();
  const discard = trpc.vendor.discardImage.useMutation();
  const busy = uploading > 0;
  const remaining = max - value.length;

  const addFiles = async (files: File[]) => {
    setError("");
    const accepted = files.slice(0, Math.max(0, remaining));
    if (files.length > accepted.length) setError(`You can add up to ${max} ${max === 1 ? "image" : "images"}.`);
    const tooLarge = accepted.filter(file => file.size > MAX_BYTES);
    if (tooLarge.length) setError(`${tooLarge.map(file => file.name).join(", ")} ${tooLarge.length === 1 ? "is" : "are"} larger than 5 MB.`);
    const queue = accepted.filter(file => file.size <= MAX_BYTES);
    if (!queue.length) return;
    setUploading(queue.length);
    onBusy?.(true);
    let next = value;
    try {
      for (const file of queue) {
        const result = await upload.mutateAsync({ fileBase64: await readBase64(file) });
        next = [...next, result.url];
        onChange(next);
        setUploading(count => count - 1);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Image upload failed. Please retry.");
    } finally {
      setUploading(0);
      onBusy?.(false);
    }
  };

  return <fieldset disabled={disabled || busy} className="space-y-3">
    <legend className={hideLegend ? "sr-only" : "text-xs font-bold uppercase"}>{label}</legend>
    <div className="flex flex-wrap gap-3">
      {value.map((url, index) => <div key={`${url}-${index}`} className="group relative h-28 w-28 overflow-hidden rounded-xl border border-[#d9d0c4] bg-[#faf6f0]">
        <img src={mediaUrl(url)} alt={`${label} ${index + 1}`} className="h-full w-full object-cover" />
        {max > 1 && index === 0 && <span className="absolute left-1.5 top-1.5 rounded-full bg-[#0a0a0a]/75 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">Cover</span>}
        <button type="button" aria-label={`Remove image ${index + 1}`} title="Remove"
          className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-[#0a0a0a] shadow transition hover:bg-white hover:text-red-700"
          onClick={() => { onChange(value.filter((_, i) => i !== index)); discard.mutate({ url }); }}>
          <X className="h-4 w-4" />
        </button>
        {max > 1 && index > 0 && <button type="button" aria-label={`Move image ${index + 1} earlier`} title={index === 1 ? "Make cover" : "Move earlier"}
          className="absolute bottom-1.5 left-1.5 flex h-7 items-center gap-1 rounded-full bg-white/90 px-2 text-[11px] font-medium text-[#0a0a0a] shadow transition hover:bg-white"
          onClick={() => { const next = [...value]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; onChange(next); }}>
          <ArrowLeft className="h-3.5 w-3.5" />{index === 1 ? "Cover" : ""}
        </button>}
      </div>)}
      {Array.from({ length: busy ? Math.min(uploading, remaining) : 0 }, (_, index) => <div key={`pending-${index}`} className="grid h-28 w-28 place-items-center rounded-xl border border-dashed border-[#d9d0c4] bg-[#faf6f0]">
        <Loader2 className="h-6 w-6 animate-spin text-[#d71466]" aria-label="Uploading image" />
      </div>)}
      {remaining > 0 && !busy && <label htmlFor={id}
        className="grid h-28 w-28 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-[#e7b9cb] bg-[#fdf2f6] text-[#d71466] transition hover:border-[#d71466] hover:bg-[#fbe5ee]">
        <span className="flex flex-col items-center gap-1 text-xs font-semibold"><ImagePlus className="h-7 w-7" />{value.length ? "Add more" : "Add photo"}</span>
      </label>}
    </div>
    <input id={id} type="file" accept="image/jpeg,image/png,image/webp" multiple={max > 1} className="sr-only" aria-describedby={`${id}-help`}
      disabled={disabled || busy || remaining <= 0}
      onChange={event => {
        const files = Array.from(event.target.files ?? []);
        event.target.value = "";
        if (files.length) void addFiles(files);
      }} />
    <p id={`${id}-help`} className="text-xs text-[#68635c]">
      JPG, PNG or WebP · max 5 MB per image{max > 1 ? ` · up to ${max} photos. The first photo is the cover.` : "."}
    </p>
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    {discard.error && <p role="alert" className="text-xs text-red-700">{discard.error.message}</p>}
  </fieldset>;
}
