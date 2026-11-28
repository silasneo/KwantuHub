import { useEffect, useMemo, useState } from "react";
import { MapPin } from "lucide-react";
import { Combobox } from "@/components/Combobox";
import { formatLocation, loadCountries, loadRegions, resolveLocation, type GeoCountry, type GeoRegion } from "@/lib/geo";

/** Country → state/region → city picker that emits "City, Region, Country" text. */
export function LocationPicker({ value, onChange, disabled, preferredCountries = [] }: { value: string; onChange: (value: string) => void; disabled?: boolean; preferredCountries?: string[] }) {
  const [countries, setCountries] = useState<GeoCountry[]>([]);
  const [regions, setRegions] = useState<GeoRegion[]>([]);
  const [country, setCountry] = useState<GeoCountry>();
  const [region, setRegion] = useState("");
  const [city, setCity] = useState("");
  const [loadingRegions, setLoadingRegions] = useState(false);
  const [error, setError] = useState("");
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    loadCountries().then(setCountries).catch(cause => setError(cause.message));
  }, []);

  useEffect(() => {
    if (!country) { setRegions([]); return; }
    let active = true;
    setLoadingRegions(true);
    loadRegions(country.code)
      .then(next => { if (active) setRegions(next); })
      .catch(cause => { if (active) setError(cause.message); })
      .finally(() => { if (active) setLoadingRegions(false); });
    return () => { active = false; };
  }, [country]);

  // Preselect from saved text once, e.g. "Ikeja, Lagos, Nigeria" or legacy "Houston, TX".
  useEffect(() => {
    if (initialized || !countries.length) return;
    resolveLocation(value, countries, preferredCountries).then(resolved => {
      if (!resolved) return;
      setCountry(resolved.country);
      setRegion(resolved.region);
      setCity(resolved.city);
      const normalized = formatLocation(resolved);
      if (normalized !== value) onChange(normalized);
    }).catch(() => undefined).finally(() => setInitialized(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countries, initialized]);

  const regionOptions = useMemo(() => regions.map(item => ({ value: item.name, label: item.name })), [regions]);
  const cityOptions = useMemo(() => {
    const source = region ? regions.find(item => item.name === region)?.cities ?? [] : [];
    return source.map(name => ({ value: name, label: name }));
  }, [region, regions]);

  const emit = (next: { country?: GeoCountry; region?: string; city?: string }) => onChange(formatLocation(next));
  const pickedText = formatLocation({ city, region, country });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="location-country" className="mb-1 block text-xs font-medium text-[#68635c]">Country</label>
          <Combobox id="location-country" value={country?.code ?? ""} disabled={disabled} loading={!countries.length && !error}
            options={countries.map(item => ({ value: item.code, label: item.name, hint: item.code }))}
            placeholder="Select country" searchPlaceholder="Search countries…"
            onChange={code => {
              const next = countries.find(item => item.code === code);
              setCountry(next); setRegion(""); setCity("");
              emit({ country: next });
            }} />
        </div>
        <div>
          <label htmlFor="location-region" className="mb-1 block text-xs font-medium text-[#68635c]">State / region</label>
          <Combobox id="location-region" value={region} options={regionOptions} disabled={disabled || !country} loading={loadingRegions}
            placeholder={country ? "Select state / region" : "Choose a country first"} searchPlaceholder="Search states…" allowCustom
            onChange={next => { setRegion(next); setCity(""); emit({ country, region: next }); }} />
        </div>
        <div>
          <label htmlFor="location-city" className="mb-1 block text-xs font-medium text-[#68635c]">City</label>
          <Combobox id="location-city" value={city} options={cityOptions} disabled={disabled || !country} allowCustom
            placeholder={country ? "Select or type a city" : "Choose a country first"} searchPlaceholder="Search or type a city…"
            emptyText="Type your city name."
            onChange={next => { setCity(next); emit({ country, region, city: next }); }} />
        </div>
      </div>
      {value && (
        <p className="flex items-center gap-1.5 text-xs text-[#68635c]">
          <MapPin className="h-3.5 w-3.5 text-[#d71466]" />
          Buyers will see: <span className="font-medium text-[#0a0a0a]">{value}</span>
          {initialized && value !== pickedText && !country && <span>— pick a country above to update it.</span>}
        </p>
      )}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
