/** Listing shipping/availability destinations and the buyer-side "Ship to" filter. */
export const SHIPPING_SCOPES = ["domestic", "selected", "worldwide"] as const;
export type ShippingScope = (typeof SHIPPING_SCOPES)[number];

export const SHIP_TO_NORTH_AMERICA = "NA";
export const SHIP_TO_WORLDWIDE = "WW";

/** ISO 3166-1 alpha-2 codes treated as North America (incl. Central America and the Caribbean). */
export const NORTH_AMERICA_CODES = [
  "US", "CA", "MX", "GL", "BM", "PM",
  "BZ", "CR", "SV", "GT", "HN", "NI", "PA",
  "AG", "AI", "AW", "BB", "BL", "BQ", "BS", "CU", "CW", "DM", "DO", "GD", "GP", "HT", "JM",
  "KN", "KY", "LC", "MF", "MQ", "MS", "PR", "SX", "TC", "TT", "VC", "VG", "VI",
] as const;

const COUNTRY_CODE = /^[A-Z]{2}$/;

export function isCountryCode(value: string) {
  return COUNTRY_CODE.test(value);
}

/** Normalises a Ship-to choice: a country code, "NA", "WW", or undefined when invalid. */
export function normalizeShipTo(value: string | null | undefined) {
  const code = value?.trim().toUpperCase();
  if (!code) return undefined;
  if (code === SHIP_TO_NORTH_AMERICA || code === SHIP_TO_WORLDWIDE || isCountryCode(code)) return code;
  return undefined;
}

export function parseShipsTo(value: string | null | undefined) {
  return Array.from(new Set((value ?? "").split(",").map(code => code.trim().toUpperCase()).filter(isCountryCode))).sort();
}

export function serializeShipsTo(codes: readonly string[]) {
  return parseShipsTo(codes.join(",")).join(",") || null;
}

/** Codes a Ship-to choice matches against a listing's `shipsTo`; null means no filtering (Worldwide). */
export function shipToCodes(shipTo: string | null | undefined): string[] | null {
  const normalized = normalizeShipTo(shipTo);
  if (!normalized || normalized === SHIP_TO_WORLDWIDE) return null;
  return normalized === SHIP_TO_NORTH_AMERICA ? [...NORTH_AMERICA_CODES] : [normalized];
}

export type ShippableListing = { shippingScope?: string | null; shipsTo?: string | null; remoteAvailable?: boolean | null };

const US_STATES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
const CA_PROVINCES = "AB BC MB NB NL NS NT NU ON PE QC SK YT".split(" ");
const COUNTRY_ALIASES: Record<string, string> = {
  "UNITED STATES": "US", "UNITED STATES OF AMERICA": "US", USA: "US", "UNITED KINGDOM": "GB", UK: "GB",
};

/** Best-effort ISO code for saved location text such as "Ikeja, Lagos, Nigeria" or legacy "Houston, TX". */
export function countryFromLocation(location: string | null | undefined, countryNames: Record<string, string> = {}) {
  const last = location?.split(",").map(part => part.trim()).filter(Boolean).pop()?.toUpperCase();
  if (!last) return undefined;
  if (COUNTRY_ALIASES[last]) return COUNTRY_ALIASES[last];
  const named = Object.entries(countryNames).find(([, name]) => name.toUpperCase() === last)?.[0];
  if (named) return named;
  if (US_STATES.includes(last)) return "US";
  if (CA_PROVINCES.includes(last)) return "CA";
  return undefined;
}

export class ShippingError extends Error {}

/**
 * Validates a listing's destination choice and returns the stored columns.
 * Domestic listings store their home country; selected countries must be enabled on the platform.
 */
export function resolveListingShipping(input: {
  shippingScope: ShippingScope;
  shipsTo?: readonly string[];
  location?: string | null;
  enabledCountries: readonly string[];
  countryNames?: Record<string, string>;
}): { shippingScope: ShippingScope; shipsTo: string | null } {
  if (input.shippingScope === "worldwide") return { shippingScope: "worldwide", shipsTo: null };
  const codes = parseShipsTo((input.shipsTo ?? []).join(","));
  if (input.shippingScope === "domestic") {
    const home = codes[0] ?? countryFromLocation(input.location, input.countryNames);
    if (!home) throw new ShippingError("Choose a listing location so buyers know which country you serve.");
    return { shippingScope: "domestic", shipsTo: home };
  }
  if (!codes.length) throw new ShippingError("Choose at least one country this listing ships to.");
  const unavailable = codes.filter(code => !input.enabledCountries.includes(code));
  if (unavailable.length) throw new ShippingError(`KwantuHub does not serve ${unavailable.join(", ")} yet. Choose from the enabled countries.`);
  return { shippingScope: "selected", shipsTo: codes.join(",") };
}

/**
 * A listing is visible for a destination when it ships worldwide, offers remote/virtual
 * delivery, or lists at least one matching country.
 */
export function listingShipsTo(listing: ShippableListing, shipTo: string | null | undefined) {
  const codes = shipToCodes(shipTo);
  if (!codes) return true;
  if (listing.shippingScope === "worldwide" || listing.remoteAvailable) return true;
  const destinations = parseShipsTo(listing.shipsTo);
  return codes.some(code => destinations.includes(code));
}
