import { Check, ChevronDown, Earth, Globe } from "lucide-react";
import { SHIP_TO_NORTH_AMERICA, SHIP_TO_WORLDWIDE, parseShipsTo, type ShippableListing } from "@shared/shipping";
import { shipToLabel, useShipTo } from "@/lib/shipTo";
import { CountryFlag } from "@/components/CountryFlag";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export function ShipToIcon({ value, className }: { value: string | undefined; className?: string }) {
  if (!value || value === SHIP_TO_WORLDWIDE) return <Globe aria-hidden className={cn("h-3.5 w-3.5 shrink-0", className)} />;
  if (value === SHIP_TO_NORTH_AMERICA) return <Earth aria-hidden className={cn("h-3.5 w-3.5 shrink-0", className)} />;
  return <CountryFlag code={value} />;
}

/** Destination picker that filters marketplace listings by where they ship. */
export function ShipToSelector({ variant = "bar" }: { variant?: "bar" | "panel" }) {
  const { shipTo, countries, hasNorthAmerica, setShipTo } = useShipTo();
  const label = shipToLabel(shipTo, countries);
  const options = [
    ...countries.map(country => ({ value: country.countryCode, label: country.name })),
    ...(hasNorthAmerica ? [{ value: SHIP_TO_NORTH_AMERICA, label: "North America" }] : []),
    { value: SHIP_TO_WORLDWIDE, label: "Worldwide" },
  ];

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`Ship to ${label}. Change destination`}
        className={cn(
          "inline-flex items-center gap-1.5 rounded outline-none transition focus-visible:ring-2 focus-visible:ring-[#fe8129]",
          variant === "bar" ? "text-[#f0e8dc] hover:text-white" : "w-full justify-between rounded-xl border border-[#d9d0c4] bg-white px-3 py-2.5 text-sm text-[#0a0a0a]",
        )}
      >
        <span className="inline-flex items-center gap-1.5">
          {variant === "bar" && <span className="opacity-80">Ship to:</span>}
          <ShipToIcon value={shipTo} />
          <span className="font-semibold">{label}</span>
        </span>
        <ChevronDown aria-hidden className="h-3 w-3 opacity-70" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="z-[60] w-60 rounded-xl border border-[#d9d0c4] bg-white p-1.5 text-[#0a0a0a] shadow-xl">
        <DropdownMenuLabel className="px-2 pb-1 pt-1.5 text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#d71466]">Ship to</DropdownMenuLabel>
        {options.map((option, index) => {
          const selected = option.value === shipTo;
          const groupStart = index > 0 && option.value === (hasNorthAmerica ? SHIP_TO_NORTH_AMERICA : SHIP_TO_WORLDWIDE);
          return (
            <div key={option.value}>
              {groupStart && <DropdownMenuSeparator className="my-1 bg-[#eee8df]" />}
              <DropdownMenuItem
                onSelect={() => setShipTo(option.value)}
                className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-sm focus:bg-[#f7f1e8]", selected && "font-semibold text-[#d71466]")}
              >
                <ShipToIcon value={option.value} className="h-4 w-4 text-[#68635c]" />
                <span className="flex-1">{option.label}</span>
                {selected && <Check aria-hidden className="h-4 w-4 text-[#d71466]" />}
              </DropdownMenuItem>
            </div>
          );
        })}
        <p className="px-2 pb-1 pt-2 text-[11px] leading-snug text-[#8a8378]">Shows listings that ship or deliver to this destination, plus worldwide and online offerings.</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Compact "Ships to" summary for a listing: flags for specific countries, a globe for worldwide. */
export function ShipsToLine({ listing, className }: { listing: ShippableListing & { listingType?: string | null }; className?: string }) {
  const { countries } = useShipTo();
  const codes = parseShipsTo(listing.shipsTo);
  const worldwide = listing.shippingScope === "worldwide" || codes.length === 0;
  const verb = listing.listingType === "service" ? "Available in" : "Ships to";
  return (
    <span className={cn("mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#68635c]", className)}>
      <span className="font-semibold text-[#0a0a0a]">{verb}:</span>
      {worldwide ? (
        <span className="inline-flex items-center gap-1"><Globe aria-hidden className="h-3.5 w-3.5" />Worldwide</span>
      ) : codes.map(code => (
        <span key={code} className="inline-flex items-center gap-1"><CountryFlag code={code} />{shipToLabel(code, countries)}</span>
      ))}
      {listing.remoteAvailable && !worldwide && <span className="text-[#8a8378]">· online worldwide</span>}
    </span>
  );
}