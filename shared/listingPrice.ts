export const PRICE_UNITS = ["hour", "session", "day", "person", "item"] as const;
export type PriceUnit = (typeof PRICE_UNITS)[number];
export type PriceMode = "fixed" | "from" | "range" | "unit" | "inquire";

export type ListingPrice = {
  mode: PriceMode;
  currency: string;
  amount: string;
  maxAmount: string;
  unit: PriceUnit;
};

export const INQUIRE_PRICE = "Inquire";
const UNIT_ALIASES: Record<string, PriceUnit> = {
  HR: "hour", HRS: "hour", HOUR: "hour", HOURS: "hour",
  SESSION: "session", DAY: "day", PERSON: "person", ITEM: "item",
};

/** Keeps digits and a single decimal point with at most two decimals. */
export function sanitizeAmount(input: string): string {
  const cleaned = input.replace(/[^0-9.]/g, "");
  const [whole, ...rest] = cleaned.split(".");
  const integer = whole.replace(/^0+(?=\d)/, "").slice(0, 10);
  return rest.length ? `${integer || "0"}.${rest.join("").slice(0, 2)}` : integer;
}

function formatAmount(value: string): string {
  const amount = Number(value);
  return amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Returns a validation message, or null when the price can be saved. */
export function validateListingPrice(price: ListingPrice): string | null {
  if (price.mode === "inquire") return null;
  if (!/^[A-Z]{3}$/.test(price.currency)) return "Choose a currency.";
  const amount = Number(price.amount);
  if (!price.amount || !Number.isFinite(amount) || amount <= 0) return "Enter a price greater than zero.";
  if (price.mode === "range") {
    const max = Number(price.maxAmount);
    if (!price.maxAmount || !Number.isFinite(max) || max <= amount) return "The maximum price must be higher than the minimum.";
  }
  return null;
}

/**
 * Stored text stays compatible with discoveryFilters.parsePriceIndication:
 * fixed and range USD/CAD prices remain filterable; other currencies, "From"
 * and per-unit prices are shown but excluded from numeric filters.
 */
export function formatListingPrice(price: ListingPrice): string {
  if (price.mode === "inquire") return INQUIRE_PRICE;
  const amount = `${price.currency} ${formatAmount(price.amount)}`;
  switch (price.mode) {
    case "from": return `From ${amount}`;
    case "range": return `${amount}-${formatAmount(price.maxAmount)}`;
    case "unit": return `${amount} / ${price.unit}`;
    default: return amount;
  }
}

/** Reads stored or legacy price text (e.g. "$74.00", "From $180", "$35 / hr"); null if it can't be structured. */
export function parseListingPrice(text: string | null | undefined, fallbackCurrency = "USD"): ListingPrice | null {
  const base: ListingPrice = { mode: "inquire", currency: fallbackCurrency, amount: "", maxAmount: "", unit: "hour" };
  const value = (text ?? "").trim();
  if (!value || /^(inquire|price on (inquiry|request))$/i.test(value)) return base;
  const amount = String.raw`(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?`;
  const marker = String.raw`(?:([A-Z]{3})\s*|(US\$|CA\$|\$))?`;
  const match = value.toUpperCase().match(new RegExp(
    `^(FROM\\s+)?${marker}${amount}(?:\\s*(?:-|–|—|TO)\\s*(?:[A-Z]{3}\\s*|US\\$|CA\\$|\\$)?${amount})?(?:\\s*\\/\\s*([A-Z]+))?$`,
  ));
  if (!match) return null;
  const [, from, code, symbol, minWhole, minCents, maxWhole, maxCents, unitText] = match;
  const toNumber = (whole?: string, cents?: string) => whole ? `${whole.replace(/,/g, "").replace(/^0+(?=\d)/, "")}${cents && Number(cents) ? `.${cents}` : ""}` : "";
  const unit = unitText ? UNIT_ALIASES[unitText] : undefined;
  if (unitText && !unit) return null;
  const currency = code ?? (symbol === "CA$" ? "CAD" : symbol ? "USD" : fallbackCurrency);
  const mode: PriceMode = unit ? "unit" : maxWhole ? "range" : from ? "from" : "fixed";
  if ((from && (maxWhole || unit)) || (unit && maxWhole)) return null;
  return { mode, currency, amount: toNumber(minWhole, minCents), maxAmount: toNumber(maxWhole, maxCents), unit: unit ?? "hour" };
}
