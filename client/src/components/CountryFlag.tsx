import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const flagLoaders = import.meta.glob<string>("../../../node_modules/country-flag-icons/3x2/*.svg", { query: "?url", import: "default" });
const loaders = new Map(Object.entries(flagLoaders).map(([path, load]) => [path.slice(-6, -4), load]));
const cache = new Map<string, string>();

/** Small rectangular SVG flag; emoji flags do not render on Windows. */
export function CountryFlag({ code, className }: { code: string; className?: string }) {
  const upper = code.toUpperCase();
  const [src, setSrc] = useState(() => cache.get(upper));
  useEffect(() => {
    if (cache.has(upper)) { setSrc(cache.get(upper)); return; }
    let active = true;
    loaders.get(upper)?.().then(url => {
      cache.set(upper, url);
      if (active) setSrc(url);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [upper]);
  return (
    <span aria-hidden className={cn("inline-block h-3 w-[18px] shrink-0 overflow-hidden rounded-[2px] bg-[#d9d0c4] shadow-[0_0_0_1px_rgba(0,0,0,0.08)]", className)}>
      {src && <img src={src} alt="" className="h-full w-full object-cover" />}
    </span>
  );
}
