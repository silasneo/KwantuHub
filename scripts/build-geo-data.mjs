// Builds the compact location dataset served from client/public/geo.
// Source: dr5hn/countries-states-cities-database (ODbL-1.0), as redistributed by
// react-country-state-city (https://venkatmcajj.github.io/react-country-state-city/data/).
// Usage: node scripts/build-geo-data.mjs <dir containing countriesminified.json, statesminified.json, citiesminified.json>
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = process.argv[2];
if (!source) throw new Error("Pass the directory containing the minified source JSON files.");
const read = name => JSON.parse(readFileSync(join(source, name), "utf8"));
const countries = read("countriesminified.json");
const states = new Map(read("statesminified.json").map(entry => [entry.id, entry.states ?? []]));
const cities = new Map(read("citiesminified.json").map(entry => [entry.id, new Map((entry.states ?? []).map(state => [state.id, state.cities ?? []]))]));

const out = join(process.cwd(), "client", "public", "geo");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const sortNames = names => [...new Set(names.map(name => name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
const index = [];
for (const country of countries) {
  if (!/^[A-Z]{2}$/.test(country.iso2 ?? "")) continue;
  index.push({ code: country.iso2, name: country.name, flag: country.emoji, currency: country.currency, symbol: country.currency_symbol });
  const countryCities = cities.get(country.id) ?? new Map();
  const regions = (states.get(country.id) ?? [])
    .map(state => ({ name: state.name.trim(), code: state.state_code ?? "", cities: sortNames((countryCities.get(state.id) ?? []).map(city => city.name)) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  writeFileSync(join(out, `${country.iso2}.json`), JSON.stringify(regions));
}
index.sort((a, b) => a.name.localeCompare(b.name));
writeFileSync(join(out, "countries.json"), JSON.stringify(index));
console.log(`Wrote ${index.length} countries to ${out}`);
