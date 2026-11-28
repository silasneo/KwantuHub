import { useMemo, useSyncExternalStore } from "react";
import { trpc } from "@/lib/trpc";
import { NORTH_AMERICA_CODES, SHIP_TO_NORTH_AMERICA, SHIP_TO_WORLDWIDE, normalizeShipTo } from "@shared/shipping";

const STORAGE_KEY = "kwantuhub.shipTo";
const listeners = new Set<() => void>();

function readStored() {
  try { return normalizeShipTo(localStorage.getItem(STORAGE_KEY)) ?? null; } catch { return null; }
}

let stored = typeof window === "undefined" ? null : readStored();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    stored = readStored();
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

export function setShipTo(value: string) {
  stored = normalizeShipTo(value) ?? null;
  try { if (stored) localStorage.setItem(STORAGE_KEY, stored); } catch { /* storage unavailable */ }
  listeners.forEach(listener => listener());
}

const TIMEZONE_COUNTRIES: Record<string, string> = {
  "America/Toronto": "CA", "America/Montreal": "CA", "America/Vancouver": "CA", "America/Edmonton": "CA", "America/Winnipeg": "CA",
  "America/Halifax": "CA", "America/St_Johns": "CA", "America/Regina": "CA", "America/Moncton": "CA", "America/Whitehorse": "CA",
  "America/Mexico_City": "MX", "America/Cancun": "MX", "America/Monterrey": "MX", "America/Tijuana": "MX", "America/Merida": "MX",
  "America/Chihuahua": "MX", "America/Hermosillo": "MX", "America/Mazatlan": "MX", "America/Matamoros": "MX", "America/Bahia_Banderas": "MX",
  "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US", "America/Los_Angeles": "US", "America/Phoenix": "US",
  "America/Anchorage": "US", "America/Detroit": "US", "America/Boise": "US", "America/Juneau": "US", "Pacific/Honolulu": "US",
  "Africa/Lagos": "NG", "Africa/Accra": "GH", "Africa/Nairobi": "KE", "Africa/Johannesburg": "ZA", "Europe/London": "GB",
};

/** Best-effort browser hint: time zone first, then the preferred language's region. */
export function browserCountryHint() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (TIMEZONE_COUNTRIES[zone]) return TIMEZONE_COUNTRIES[zone];
    if (zone.startsWith("America/Indiana/") || zone.startsWith("America/Kentucky/") || zone.startsWith("America/North_Dakota/")) return "US";
  } catch { /* Intl unavailable */ }
  for (const language of typeof navigator === "undefined" ? [] : navigator.languages ?? [navigator.language]) {
    const region = language.split("-")[1];
    if (region && /^[A-Za-z]{2}$/.test(region)) return region.toUpperCase();
  }
  return undefined;
}

/** Picks a default destination: an enabled country, else North America for nearby visitors, else Worldwide. */
export function detectShipTo(enabled: readonly string[], hints: (string | null | undefined)[]) {
  const hint = hints.map(value => value?.toUpperCase()).find(Boolean);
  if (hint && enabled.includes(hint)) return hint;
  if (hint && (NORTH_AMERICA_CODES as readonly string[]).includes(hint) && enabled.some(code => (NORTH_AMERICA_CODES as readonly string[]).includes(code))) return SHIP_TO_NORTH_AMERICA;
  return SHIP_TO_WORLDWIDE;
}

export function useShipTo() {
  const choice = useSyncExternalStore(subscribe, () => stored, () => null);
  const { data, isLoading } = trpc.marketplace.shipCountries.useQuery(undefined, { staleTime: 10 * 60_000, retry: 1 });
  const countries = data?.countries;
  const value = useMemo(() => {
    if (!countries) return choice ?? undefined;
    const enabled = countries.map(country => country.countryCode);
    if (choice && (choice === SHIP_TO_WORLDWIDE || choice === SHIP_TO_NORTH_AMERICA || enabled.includes(choice))) return choice;
    return detectShipTo(enabled, [data?.detected, browserCountryHint()]);
  }, [choice, countries, data?.detected]);
  const hasNorthAmerica = (countries ?? []).some(country => (NORTH_AMERICA_CODES as readonly string[]).includes(country.countryCode));
  return { shipTo: value, countries: countries ?? [], hasNorthAmerica, setShipTo, ready: !isLoading };
}

export function shipToLabel(shipTo: string | undefined, countries: { countryCode: string; name: string }[]) {
  if (!shipTo || shipTo === SHIP_TO_WORLDWIDE) return "Worldwide";
  if (shipTo === SHIP_TO_NORTH_AMERICA) return "North America";
  return countries.find(country => country.countryCode === shipTo)?.name ?? shipTo;
}
