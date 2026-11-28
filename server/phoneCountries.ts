import { getCountries, getCountryCallingCode } from "libphonenumber-js/max";
import { phoneCountrySchema } from "./countryCode";
import { eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { adminProcedure, protectedProcedure, publicProcedure } from "./_core/trpc";
import { getDb } from "./db";
import { moderationRecords, phoneVerificationCountries } from "../drizzle/schema";

const names = new Intl.DisplayNames(["en"], { type: "region" });
export { phoneCountrySchema };

function describeCountry(countryCode: string) {
  const code = phoneCountrySchema.parse(countryCode);
  return { countryCode: code, name: names.of(code) || code, callingCode: `+${getCountryCallingCode(code)}` };
}

async function database() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Country settings unavailable." });
  return db;
}

export async function requireEnabledPhoneCountry(countryCode: string, purpose = "SMS verification") {
  const db = await database();
  const [country] = await db.select().from(phoneVerificationCountries)
    .where(eq(phoneVerificationCountries.countryCode, countryCode));
  if (!country?.enabled) throw new TRPCError({
    code: "BAD_REQUEST", message: `${purpose} is not available for this country. Choose an enabled country or contact support.`,
  });
}

export async function enabledCountryCodes() {
  const db = await database();
  const rows = await db.select({ countryCode: phoneVerificationCountries.countryCode }).from(phoneVerificationCountries)
    .where(eq(phoneVerificationCountries.enabled, true));
  return rows.map(row => row.countryCode).sort();
}

let countryNameCache: Record<string, string> | undefined;
/** ISO code ? English name for every country libphonenumber knows. */
export function countryNameMap() {
  countryNameCache ??= Object.fromEntries(getCountries().map(code => [code, names.of(code) || code]));
  return countryNameCache;
}

const VIEWER_COUNTRY_HEADERS = ["cloudfront-viewer-country", "cf-ipcountry", "x-vercel-ip-country", "x-country-code"];

/** Country hint from a CDN/proxy geolocation header, when one is present. */
export function viewerCountryHint(headers: Record<string, string | string[] | undefined>) {
  for (const header of VIEWER_COUNTRY_HEADERS) {
    const raw = headers[header];
    const value = (Array.isArray(raw) ? raw[0] : raw)?.trim().toUpperCase();
    if (value && /^[A-Z]{2}$/.test(value) && value !== "XX" && value !== "T1") return value;
  }
  return undefined;
}

export const shipCountryProcedures = {
  shipCountries: publicProcedure.query(async ({ ctx }) => {
    const codes = await enabledCountryCodes();
    return {
      countries: codes.map(code => ({ countryCode: code, name: names.of(code) || code })).sort((a, b) => a.name.localeCompare(b.name)),
      detected: viewerCountryHint(ctx.req.headers) ?? null,
    };
  }),
};

export const phoneCountryProcedures = {
  phoneCountries: protectedProcedure.query(async () => {
    const db = await database();
    const rows = await db.select().from(phoneVerificationCountries).where(eq(phoneVerificationCountries.enabled, true));
    return rows.map(row => describeCountry(row.countryCode)).sort((a, b) => a.name.localeCompare(b.name));
  }),
};

export const adminPhoneCountryProcedures = {
  phoneCountries: adminProcedure.query(async () => {
    const db = await database();
    const rows = await db.select().from(phoneVerificationCountries);
    return {
      configured: rows.map(row => ({ ...describeCountry(row.countryCode), enabled: row.enabled }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      available: getCountries().map(describeCountry).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }),
  setPhoneCountry: adminProcedure.input(z.object({ countryCode: phoneCountrySchema, enabled: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = await database();
      await db.transaction(async tx => {
        await tx.insert(phoneVerificationCountries).values(input).onDuplicateKeyUpdate({ set: { enabled: input.enabled } });
        await tx.insert(moderationRecords).values({
          actorId: ctx.user.id, entityType: "vendor", entityId: `sms-country:${input.countryCode}`,
          action: input.enabled ? "sms_country_enabled" : "sms_country_disabled",
          reason: "Administrator updated SMS verification country availability.",
        });
      });
      return { success: true };
    }),
};
