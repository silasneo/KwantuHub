import { describe, expect, it } from "vitest";
import {
  ShippingError, countryFromLocation, listingShipsTo, resolveListingShipping, shipToCodes,
} from "@shared/shipping";

const enabledCountries = ["US", "CA", "MX", "NG"];

describe("ship-to destination filtering", () => {
  it("shows a US visitor US, North America-wide and worldwide listings but not Canada-only ones", () => {
    const us = { shippingScope: "domestic", shipsTo: "US" };
    const ca = { shippingScope: "domestic", shipsTo: "CA" };
    const northAmerica = { shippingScope: "selected", shipsTo: "US,CA,MX" };
    const worldwide = { shippingScope: "worldwide", shipsTo: null };
    expect([us, ca, northAmerica, worldwide].map(listing => listingShipsTo(listing, "US"))).toEqual([true, false, true, true]);
  });

  it("treats North America as any NA country and Worldwide as no filter", () => {
    expect(shipToCodes("WW")).toBeNull();
    expect(shipToCodes(undefined)).toBeNull();
    expect(shipToCodes("NA")).toEqual(expect.arrayContaining(["US", "CA", "MX"]));
    expect(listingShipsTo({ shippingScope: "domestic", shipsTo: "CA" }, "NA")).toBe(true);
    expect(listingShipsTo({ shippingScope: "domestic", shipsTo: "NG" }, "NA")).toBe(false);
  });

  it("keeps remote/virtual listings visible everywhere", () => {
    expect(listingShipsTo({ shippingScope: "domestic", shipsTo: "NG", remoteAvailable: true }, "CA")).toBe(true);
  });
});

describe("listing shipping resolution", () => {
  it("derives the home country from saved or legacy location text", () => {
    expect(countryFromLocation("Houston, TX")).toBe("US");
    expect(countryFromLocation("Toronto, ON")).toBe("CA");
    expect(countryFromLocation("Ikeja, Lagos, Nigeria", { NG: "Nigeria" })).toBe("NG");
    expect(countryFromLocation("Somewhere")).toBeUndefined();
  });

  it("stores domestic as the home country and worldwide without codes", () => {
    expect(resolveListingShipping({ shippingScope: "domestic", location: "Toronto, ON", enabledCountries })).toEqual({ shippingScope: "domestic", shipsTo: "CA" });
    expect(resolveListingShipping({ shippingScope: "worldwide", shipsTo: ["US"], enabledCountries })).toEqual({ shippingScope: "worldwide", shipsTo: null });
  });

  it("requires selected countries to be non-empty and enabled", () => {
    expect(resolveListingShipping({ shippingScope: "selected", shipsTo: ["us", "CA", "US"], enabledCountries })).toEqual({ shippingScope: "selected", shipsTo: "CA,US" });
    expect(() => resolveListingShipping({ shippingScope: "selected", shipsTo: [], enabledCountries })).toThrow(ShippingError);
    expect(() => resolveListingShipping({ shippingScope: "selected", shipsTo: ["GB"], enabledCountries })).toThrow(/GB/);
    expect(() => resolveListingShipping({ shippingScope: "domestic", location: "Somewhere", enabledCountries })).toThrow(ShippingError);
  });
});
