export type GeoCountry = { code: string; name: string; flag: string; currency: string; symbol: string };
export type GeoRegion = { name: string; code: string; cities: string[] };

const cache = new Map<string, Promise<unknown>>();

function load<T>(path: string): Promise<T> {
  let pending = cache.get(path) as Promise<T> | undefined;
  if (!pending) {
    pending = fetch(path).then(response => {
      if (!response.ok) throw new Error("Location data could not be loaded. Please retry.");
      return response.json() as Promise<T>;
    });
    pending.catch(() => cache.delete(path));
    cache.set(path, pending);
  }
  return pending;
}

export const loadCountries = () => load<GeoCountry[]>("/geo/countries.json");
export const loadRegions = (countryCode: string) => load<GeoRegion[]>(`/geo/${encodeURIComponent(countryCode)}.json`);

export type LocationParts = { city?: string; region?: string; country?: GeoCountry };

export function formatLocation({ city, region, country }: LocationParts): string {
  return [city, region, country?.name].filter(Boolean).join(", ");
}

/** Best-effort match of saved text such as "Ikeja, Lagos, Nigeria" back to picker selections. */
export function matchCountry(text: string, countries: GeoCountry[]): GeoCountry | undefined {
  const last = text.split(",").map(part => part.trim().toLowerCase()).filter(Boolean).pop();
  if (!last) return undefined;
  return countries.find(country => country.name.toLowerCase() === last || country.code.toLowerCase() === last);
}

const findRegion = (regions: GeoRegion[], text = "") => {
  const needle = text.trim().toLowerCase();
  return needle ? regions.find(region => region.name.toLowerCase() === needle || region.code.toLowerCase() === needle) : undefined;
};

/**
 * Resolves saved text into picker parts. Handles "City, Region, Country" and
 * legacy "City, ST" text by searching the preferred countries' regions.
 */
export async function resolveLocation(text: string, countries: GeoCountry[], preferredCodes: string[] = []): Promise<Required<LocationParts> | null> {
  const parts = text.split(",").map(part => part.trim()).filter(Boolean);
  if (!parts.length) return null;
  const country = matchCountry(text, countries);
  if (country) {
    const rest = parts.slice(0, -1);
    const region = findRegion(await loadRegions(country.code), rest[rest.length - 1]);
    const city = region ? (rest.length > 1 ? rest[0] : "") : rest[0] ?? "";
    return { country, region: region?.name ?? "", city };
  }
  for (const code of preferredCodes) {
    const candidate = countries.find(item => item.code === code);
    if (!candidate) continue;
    const region = findRegion(await loadRegions(code), parts[parts.length - 1]);
    if (region) return { country: candidate, region: region.name, city: parts.length > 1 ? parts[0] : "" };
  }
  return null;
}
