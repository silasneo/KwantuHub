# Location data credits

The listing editor's Country / State / City picker uses a self-hosted dataset in `client/public/geo/`:

- `countries.json`: every country with its ISO code, flag, currency and currency symbol.
- `<ISO2>.json`: that country's regions (`name`, `code`) and their city names. It is loaded only when a vendor selects the country.

## Source and licence

The data comes from [dr5hn/countries-states-cities-database](https://github.com/dr5hn/countries-states-cities-database), licensed under the [Open Database License (ODbL) v1.0](https://opendatacommons.org/licenses/odbl/1-0/). We used the minified copy published by [react-country-state-city](https://github.com/venkatmcajj/react-country-state-city) (`https://venkatmcajj.github.io/react-country-state-city/data/`).

KwantuHub does not use that package at runtime. It would download a ~35 MB city file in the browser, so we split the data per country instead. The files in `client/public/geo/` are a derived database and remain under the ODbL. Keep this notice when redistributing them.

## Regenerating

1. Download `countriesminified.json`, `statesminified.json` and `citiesminified.json` from the URL above into one folder.
2. Run `node scripts/build-geo-data.mjs <that folder>`.
3. Commit the regenerated `client/public/geo/` files.
