import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";

const MAX_VISIBLE = 100;

export type ComboboxOption = { value: string; label: string; hint?: string };

export function Combobox({ id, value, options, onChange, placeholder, searchPlaceholder, disabled, loading, allowCustom, emptyText = "No matches." }: {
  id?: string;
  value: string;
  options: ComboboxOption[];
  onChange: (value: string) => void;
  placeholder: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  loading?: boolean;
  allowCustom?: boolean;
  emptyText?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selected = options.find(option => option.value === value);
  const custom = search.trim();
  const showCustom = allowCustom && custom && !options.some(option => option.label.toLowerCase() === custom.toLowerCase());
  const choose = (next: string) => { onChange(next); setOpen(false); setSearch(""); };
  const needle = custom.toLowerCase();
  const matches = needle
    ? options
      .filter(option => `${option.label} ${option.hint ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => Number(!a.label.toLowerCase().startsWith(needle)) - Number(!b.label.toLowerCase().startsWith(needle)))
    : options;
  const visible = matches.slice(0, MAX_VISIBLE);
  return (
    <Popover open={open} onOpenChange={next => { setOpen(next); if (!next) setSearch(""); }}>
      <PopoverTrigger asChild>
        <button id={id} type="button" role="combobox" aria-expanded={open} disabled={disabled || loading}
          className="flex h-12 w-full items-center justify-between gap-2 rounded-xl border border-[#d9d0c4] bg-white px-4 text-left text-sm text-[#0a0a0a] transition hover:border-[#b9ab99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d71466]/40 disabled:cursor-not-allowed disabled:opacity-50">
          <span className={cn("truncate", !(selected || value) && "text-[#8a8378]")}>
            {loading ? "Loading…" : selected?.label ?? (value || placeholder)}
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-[#8a8378]" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-64 overflow-hidden rounded-xl border-[#d9d0c4] bg-white p-0 shadow-xl" align="start">
        <Command shouldFilter={false} className="bg-white">
          <CommandInput placeholder={searchPlaceholder ?? placeholder} value={search} onValueChange={setSearch} />
          <CommandList>
            {!visible.length && !showCustom && <p className="py-6 text-center text-sm text-[#8a8378]">{emptyText}</p>}
            {showCustom && (
              <CommandGroup>
                <CommandItem value={`__custom__${custom}`} onSelect={() => choose(custom)}>Use “{custom}”</CommandItem>
              </CommandGroup>
            )}
            <CommandGroup>
              {visible.map(option => (
                <CommandItem key={option.value} value={option.value} onSelect={() => choose(option.value)}>
                  <Check className={cn("h-4 w-4", option.value === value ? "opacity-100" : "opacity-0")} />
                  <span className="truncate">{option.label}</span>
                  {option.hint && <span className="ml-auto text-xs text-[#8a8378]">{option.hint}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
            {matches.length > visible.length && <p className="px-3 py-2 text-xs text-[#8a8378]">Showing {visible.length} of {matches.length}. Type to narrow the list.</p>}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
