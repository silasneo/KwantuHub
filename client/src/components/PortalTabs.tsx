import { cn } from "@/lib/utils";

export type PortalTab<T extends string> = {
  id: T;
  label: string;
  /** Plain item total, shown muted in brackets. */
  count?: number;
  /** Items needing attention, shown as a brand badge. */
  unread?: number;
  unreadLabel?: string;
};

export function formatBadgeCount(value: number) {
  return value > 999 ? "999+" : String(value);
}

export function PortalTabs<T extends string>({ tabs, active, onChange, label }: {
  tabs: PortalTab<T>[];
  active: T;
  onChange: (tab: T) => void;
  label: string;
}) {
  return (
    <div className="relative mb-8">
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#d9d0c4] to-transparent" />
      <div role="tablist" aria-label={label} className="relative flex gap-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map(tab => {
          const selected = tab.id === active;
          const unread = tab.unread ?? 0;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onChange(tab.id)}
              className={cn(
                "group relative flex shrink-0 cursor-pointer items-center gap-2 rounded-t-lg px-3.5 pb-3 pt-2.5 text-xs font-bold uppercase tracking-wider transition-colors",
                selected ? "text-[#d71466]" : "text-[#68635c] hover:bg-[#f7f1e8] hover:text-[#2a2825]",
              )}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className={cn("font-semibold tabular-nums normal-case", selected ? "text-[#d71466]/70" : "text-[#9a9289]")}>({tab.count})</span>
              )}
              {unread > 0 && (
                <span
                  aria-label={`${unread} ${tab.unreadLabel ?? "unread"}`}
                  title={`${unread} ${tab.unreadLabel ?? "unread"}`}
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-r from-[#d71466] to-[#fe8129] px-1.5 text-[10px] font-bold leading-none tracking-normal text-white tabular-nums shadow-[0_1px_4px_rgba(215,20,102,0.35)]"
                >
                  {formatBadgeCount(unread)}
                </span>
              )}
              <span
                aria-hidden
                className={cn(
                  "absolute inset-x-2 bottom-0 h-[3px] rounded-full transition-all",
                  selected ? "bg-gradient-to-r from-[#d71466] to-[#fe8129] opacity-100" : "bg-[#d9d0c4] opacity-0 group-hover:opacity-100",
                )}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
