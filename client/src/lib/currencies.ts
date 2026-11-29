import { useEffect, useMemo, useState } from "react";
import { loadCountries, type GeoCountry } from "@/lib/geo";

export type CurrencyOption = { value: string; label: string };

const displayNames = typeof Intl !== "undefined" && "DisplayNames" in Intl
  ? new Intl.DisplayNames(["en"], { type: "currency" })
  : undefined;

export function currencyLabel(code: string) {
  const name = displayNames?.of(code);
  return name && name !== code ? `${code} — ${name}` : code;
}

/**
 * Currencies of the platform's enabled countries (USD first), plus the currency a
 * Ship-to choice implies: the destination country's currency, or USD for regions.
 */
export function useEnabledCurrencies(enabledCountries: { countryCode: string }[]) {
  const [geoCountries, setGeoCountries] = useState<GeoCountry[]>([]);
  useEffect(() => { loadCountries().then(setGeoCountries).catch(() => setGeoCountries([])); }, []);

  return useMemo(() => {
    const currencyByCountry = new Map(geoCountries.map(country => [country.code, country.currency]));
    const codes = new Set<string>(["USD"]);
    for (const { countryCode } of enabledCountries) {
      const code = currencyByCountry.get(countryCode);
      if (code && /^[A-Z]{3}$/.test(code)) codes.add(code);
    }
    const options: CurrencyOption[] = Array.from(codes).map(value => ({ value, label: currencyLabel(value) }));
    const currencyForShipTo = (shipTo?: string) => {
      const code = shipTo ? currencyByCountry.get(shipTo) : undefined;
      return code && codes.has(code) ? code : "USD";
    };
    return { options, currencyForShipTo, ready: geoCountries.length > 0 };
  }, [enabledCountries, geoCountries]);
}
