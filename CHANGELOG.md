# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/), and this project adheres to
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.8.0]

### Added

- `expand` in `get_rates` to list each source behind a rate.

### Changed

- Provider frequency types and descriptions include `fortnightly`.
- Shorten registry description to match directory copy.

## [0.7.1]

### Changed

- Registry description cites 100+ sources.

## [0.7.0]

### Added

- Dataset keys such as `NBP.B` as `provider`.
- `datasets` in `list_providers` for providers that publish several series.

### Changed

- The API's reason when it refuses a base, such as one the provider never quotes.

## [0.6.0]

### Added

- Currency and provider discovery filters.
- Optional conversion rate and effective-date details.

### Changed

- Compact JSON tool responses and shorter agent instructions.
- `provider` as the single advertised provider selector; `providers` remains compatible.

### Fixed

- Preserve successful rates when another provider fails.
- Reject conflicting or unknown rate arguments and deduplicate provider keys.
- Remove obsolete inverse-rate guidance for small conversions.

## [0.5.5]

### Changed

- An unknown currency code now errors with
  `invalid currency: MATIC. Call list_currencies for supported codes.`, and
  an unknown provider key with
  `unknown provider: IRS. Call list_providers for keys.`, instead of the raw
  upstream status and body. A bad provider key used to come back as a bare
  404 that didn't say what was wrong.
- `convert`'s `from` description says to call `list_currencies` if unsure.

## [0.5.4]

### Changed

- `convert` and `get_rates` accept codes of three to five letters or digits,
  so crypto assets such as `USDT` and `AVAX` pass validation. Their
  descriptions say currency or asset code rather than ISO 4217.
- `list_currencies` describes its codes as currencies, precious metals and
  crypto assets.

## [0.5.3]

First deployed release carrying the 0.5.2 changes. 0.5.2 failed lint in CI, so
its image was never published.

### Fixed

- `npm version` now formats `server.json` after syncing it, so a version bump
  no longer fails `biome check`.

## [0.5.2]

### Added

- `get_rates` accepts multiple provider keys via `providers` (or an array under
  `provider`) and tags each returned record with `provider`.

### Changed

- `list_currencies` requests `scope=all` so historical currencies remain
  discoverable alongside active ones.
- Provider frequency types and descriptions include `weekly` alongside `daily`,
  `monthly` and `quarterly`.
- Server instructions drop the hardcoded provider count and document
  multi-provider lookups.

## [0.5.1]

### Added

- Light and dark theme PNG icons in `server.json` for MCP clients and registries.

### Changed

- `get_rates` accepts a single `quotes` code as a bare string, e.g. `"USD"`,
  since models often send one code without wrapping it in a list.

## [0.5.0]

### Added

- `provider` on `convert` and `get_rates`: one institution's published rates
  instead of the blend, for tax and customs filings. `UST` gives the U.S.
  Treasury's quarterly reporting rate, and a date inside the quarter returns
  the rate in force.
- `list_providers`: the institutions relayed, with key, rate type, frequency
  and coverage dates, to pick a `provider`.

### Changed

- Server instructions say rates are blended across 96 central banks and
  official sources and explain when to pass `provider`.

## [0.4.3]

### Changed

- Server instructions now state that rates are blended across 84 central banks,
  so results aren't mislabeled as coming from a single source (e.g. ECB).

## [0.4.2]

### Added

- Tool annotations (`title`, `readOnlyHint`, `openWorldHint`) on `convert`,
  `get_rates`, and `list_currencies`. The claude.ai connector UI now groups them
  under "Read-only tools" (default "Always allow") and shows friendly display
  names instead of raw tool IDs.

## [0.4.1]

### Changed

- Instructions: report the converted amount with its currency and nothing more
  unless asked — suppresses unsolicited rate-source commentary.
- Bulk-query pointer now references https://frankfurter.dev/llms.txt.

## [0.4.0]

Focus the server on currency conversion.

### Changed

- `convert` is now the primary tool.
- `get_rates` is trimmed to single-snapshot lookups — the latest day or a single
  `date` — with optional `base` and `quotes`.
- Server instructions reframed around `convert`, pointing time series, historical
  ranges, provider-specific rates, and bulk queries to the REST API at
  https://api.frankfurter.dev/v2.

### Removed

- The `list_providers` tool.
- `get_rates`' `start`/`end` time-series range and the `provider` filter — use the
  REST API for these.

## [0.3.1]

### Changed

- Clarified edge cases in the tool descriptions.

## [0.3.0]

### Added

- `list_currencies` tool — supported ISO 4217 currency codes and names.

## [0.2.0]

### Added

- `list_providers` tool.

### Changed

- Reworked the `convert` and `get_rates` tools.
