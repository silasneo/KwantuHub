import { describe, expect, it } from "vitest";
import { parsePriceIndication } from "@shared/discoveryFilters";
import { formatListingPrice, parseListingPrice, sanitizeAmount, validateListingPrice, type ListingPrice } from "@shared/listingPrice";

const price = (overrides: Partial<ListingPrice>): ListingPrice => ({ mode: "fixed", currency: "USD", amount: "", maxAmount: "", unit: "hour", ...overrides });

describe("listing price helpers", () => {
  it("accepts only numerals with up to two decimals", () => {
    expect(sanitizeAmount("$1,2a0.456")).toBe("120.45");
    expect(sanitizeAmount("007")).toBe("7");
    expect(sanitizeAmount(".5")).toBe("0.5");
  });

  it("formats prices that discovery filters recognize in any currency", () => {
    expect(formatListingPrice(price({ amount: "1500" }))).toBe("USD 1,500.00");
    expect(parsePriceIndication(formatListingPrice(price({ amount: "1500" })))).toEqual({ min: 1500, max: 1500, currency: "USD" });
    const range = formatListingPrice(price({ mode: "range", currency: "CAD", amount: "50", maxAmount: "100.5" }));
    expect(range).toBe("CAD 50.00-100.50");
    expect(parsePriceIndication(range)).toEqual({ min: 50, max: 100.5, currency: "CAD" });
    expect(parsePriceIndication(formatListingPrice(price({ currency: "NGN", amount: "15000" })))).toEqual({ min: 15000, max: 15000, currency: "NGN" });
    expect(formatListingPrice(price({ mode: "unit", amount: "35" }))).toBe("USD 35.00 / hour");
    expect(formatListingPrice(price({ mode: "inquire" }))).toBe("Inquire");
  });

  it("round-trips formatted prices and reads legacy text", () => {
    for (const value of [price({ currency: "NGN", amount: "15000" }), price({ mode: "from", amount: "180" }), price({ mode: "unit", amount: "20", unit: "session" })]) {
      expect(parseListingPrice(formatListingPrice(value))).toMatchObject({ mode: value.mode, currency: value.currency, amount: value.amount, unit: value.unit });
    }
    expect(parseListingPrice("$74.00")).toMatchObject({ mode: "fixed", currency: "USD", amount: "74" });
    expect(parseListingPrice("From $180")).toMatchObject({ mode: "from", amount: "180" });
    expect(parseListingPrice("$35 / hr")).toMatchObject({ mode: "unit", amount: "35", unit: "hour" });
    expect(parseListingPrice("CA$19.99")).toMatchObject({ currency: "CAD", amount: "19.99" });
    expect(parseListingPrice("USD 1,045.50")).toMatchObject({ amount: "1045.50" });
    expect(parseListingPrice("")?.mode).toBe("inquire");
    expect(parseListingPrice("Call me for a quote")).toBeNull();
  });

  it("validates amounts before saving", () => {
    expect(validateListingPrice(price({ amount: "" }))).toMatch(/greater than zero/);
    expect(validateListingPrice(price({ mode: "range", amount: "50", maxAmount: "40" }))).toMatch(/higher/);
    expect(validateListingPrice(price({ mode: "inquire" }))).toBeNull();
  });
});
