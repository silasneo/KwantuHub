import { sql, type SQL } from "drizzle-orm";
import { listings } from "../drizzle/schema";

/** MySQL 8.4 adapter for discoveryFilters.parsePriceIndication. */
export function numericPriceExpressions(price: SQL | typeof listings.priceIndication = listings.priceIndication): {
  min: SQL<number | null>;
  max: SQL<number | null>;
  currency: SQL<string | null>;
} {
  const text = sql`REPLACE(REPLACE(UPPER(REGEXP_REPLACE(CAST(${price} AS CHAR CHARACTER SET utf8mb4), ${"^[[:space:]]+|[[:space:]]+$"}, '')), 'CA$', 'CAD'), 'US$', 'USD')`;
  const amount = "(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:[.][0-9]+)?";
  const marker = "(?:(?:[A-Z]{3}|[$])[[:space:]]*)?";
  const grammar = `^${marker}(${amount})(?:[[:space:]]*(?:-|–|—|TO)[[:space:]]*${marker}(${amount}))?[[:space:]]*(?:[A-Z]{3})?$`;
  // A valid indication has at most three code positions; all present codes must agree.
  const code = (occurrence: number) => sql`REGEXP_SUBSTR(${text}, ${"[A-Z]{3}"}, 1, ${occurrence})`;
  const sameCurrency = sql`COALESCE(${code(2)}, ${code(1)}) = ${code(1)} AND COALESCE(${code(3)}, ${code(1)}) = ${code(1)}`;
  const valid = sql`REGEXP_LIKE(${text}, ${grammar}, 'c') AND (${code(1)} IS NULL OR (${sameCurrency}))`;
  const numbers = sql`REGEXP_REPLACE(
    REGEXP_REPLACE(${text}, ${"[A-Z]{3}|[$]|,"}, '', 1, 0, 'c'),
    ${"[[:space:]]*(?:-|–|—|TO)[[:space:]]*"}, '|'
  )`;
  // Validate the entire indication before extracting endpoints; DOUBLE avoids cent rounding.
  const first = sql`CAST(TRIM(SUBSTRING_INDEX(${numbers}, '|', 1)) AS DOUBLE)`;
  const last = sql`CAST(TRIM(SUBSTRING_INDEX(${numbers}, '|', -1)) AS DOUBLE)`;
  const ordered = sql`${valid} AND ${first} <= ${last}`;
  return {
    min: sql<number | null>`CASE WHEN ${ordered} THEN ${first} ELSE NULL END`,
    max: sql<number | null>`CASE WHEN ${ordered} THEN ${last} ELSE NULL END`,
    currency: sql<string | null>`CASE WHEN ${ordered} THEN COALESCE(${code(1)}, 'USD') ELSE NULL END`,
  };
}
