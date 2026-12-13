# frankfurter-mcp

Official [Model Context Protocol](https://modelcontextprotocol.io) server for
the [Frankfurter](https://frankfurter.dev) exchange-rate API. A thin, stateless
remote proxy over Frankfurter's public v2 API. It introduces no rate logic of
its own beyond deterministic conversion arithmetic. Relay the upstream
faithfully; do not editorialize, filter, or transform rates.

## Architecture

- TypeScript, Node 22 (ESM, `NodeNext`)
- `@modelcontextprotocol/sdk` — Streamable HTTP transport, **stateless** (a
  fresh server + transport per request)
- Express — serves the MCP endpoint at the **root path `/`** (POST), plus
  `GET /healthz`. There is no `/mcp` path.
- Vitest + a stubbed upstream boundary for tests; Biome for lint/format
- Docker image published to GHCR by CI

## Project Structure

```
src/
  index.ts          # Express app + Streamable HTTP transport (POST /, /healthz)
  server.ts         # createMcpServer(): assembles McpServer; reads version from package.json
  frankfurter.ts    # FrankfurterClient: the only outbound boundary (v2 API)
  tools/
    convert.ts      # convert: schema + arithmetic + handler (primary tool)
    getRates.ts     # get_rates: schema + handler (latest / single-date snapshot)
    listCurrencies.ts # list_currencies: lists supported currency codes/names
    listProviders.ts  # list_providers: trimmed provider summaries
  instructions.ts   # server-level MCP instructions string
  rounding.ts       # money rounding: ISO minor units / 8 sig-figs for metals
  types.ts          # shared types
test/               # Vitest specs (unit, server, integration, version, live smoke)
scripts/
  sync-server-json-version.mjs   # npm `version` hook: mirrors package.json -> server.json
server.json         # MCP registry manifest (remote server, root URL)
```

## Tools

- `convert` — the primary tool. Convert an amount between two currencies.
  Returns a money object `{ amount, currency }` by default; pass `date`
  for a historical rate, `provider` for one institution's published rate.
  `details: true` includes the direct rate, effective date and selected provider;
  identity conversions return rate 1 and date null. Direct upstream rates already
  preserve precision for tiny values; do not invert pairs.
  Rounded to the target's ISO minor units, or 8 significant figures for
  metals, crypto and other unknown-precision codes. Codes run three to five
  letters or digits, so crypto assets like `USDT` fit.
- `get_rates` — blended reference rates for the latest day or a single `date`.
  Optional `base`, `quotes` and `provider` (one key or an array). Only `provider`
  is advertised; the legacy `providers` alias is still validated at runtime.
  Passing both aliases errors. Always filter quotes when known. Successful
  calls return arrays; provider failures return `{rates, errors}` preserving
  successes, with `isError` only when all provider requests fail. The raw-rate companion
  behind a conversion. `provider` routes to `/v2/providers/{key}/rates`: one or
  more institutions' rates as published, never blended, with carry-forward
  across a weekly, fortnightly, monthly or quarterly provider's period.
  `expand: "providers"` relays the API's per-record `providers` array (each
  source's key, observation date and rate; `excluded: true` marks entries left
  out of the blend) so agents can cite sources.
- `list_currencies` — supported currency, precious metal and crypto asset
  codes and names as `{ code: name }`. Optional `query` filters by code/name
  fragment, case-insensitively; no matches returns `{}`.
- `list_providers` — the institutions relayed, trimmed to key, name, country,
  rate type, pivot, frequency, coverage dates and a currency count. The
  per-provider currency list is left out of the payload. Optional `query`
  (key/name fragment), `country` (country code), and `currency` (supported code,
  including pivot) combine with AND, ignoring case. No matches returns `[]`.
  A provider that publishes several series also lists its `datasets` (key,
  default flag, frequency, currency count). A dataset key such as `NBP.B` works
  as `provider` in `convert` and `get_rates`; a provider key selects its default
  datasets.

Exact currency codes and provider keys take priority over substring matches.
All JSON tool results are compact. Full catalogue defaults remain available.

For time series, historical ranges, or bulk queries, use the REST API at
`https://api.frankfurter.dev/v2` directly.

## Commands

```bash
npm install
npm run build      # tsc -> dist/
npm test           # vitest (live smoke skipped unless RUN_SMOKE=1)
npm run lint       # biome check
npm run format     # biome check --write
npm run dev        # tsx src/index.ts
npm start          # node dist/index.js  (listens on PORT, default 3000, POST /)
RUN_SMOKE=1 npx vitest run test/smoke.test.ts   # hits the live API
```

## Versioning (single canonical source)

**`package.json` `version` is the single source of truth.** Never hand-edit a
version anywhere else:

- `src/server.ts` reads `package.json` at runtime, so `serverInfo.version`
  always matches the release.
- `server.json` (the registry manifest) is a static file the registry reads;
  it is kept in lockstep by the npm `version` lifecycle script
  (`scripts/sync-server-json-version.mjs`).
- `test/version.test.ts` fails if `server.json` and `package.json` ever drift.

To release a new version: first add a `## [x.y.z]` section to `CHANGELOG.md` for
the new version, then run **`npm version patch|minor|major`** — this bumps
`package.json`, syncs `server.json`, and tags. Do not edit versions manually.
Pushing the tag triggers the `release` job in CI, which builds the GitHub
Release from that `CHANGELOG.md` section — and it reads the file *at the tagged
commit*, so the entry must be committed before `npm version` creates the tag (a
missing entry falls back to a generic "Release vX.Y.Z" note).

## Release / MCP Registry

Published to the official registry as **`io.github.lineofflight/frankfurter`**
(remote server, root URL). `.github/workflows/publish-registry.yml` publishes
automatically via **GitHub Actions OIDC** whenever `server.json` changes on
`main` (or via manual `workflow_dispatch`). No interactive login, no stored
token, no secrets. The official registry auto-propagates to downstream
registries (e.g. GitHub's).

`server.json` constraints: it is a **remote** server (`remotes` array,
`type: streamable-http`) — no npm package / no `packages` block. `description`
must be ≤ 100 characters or the registry rejects it.

## CI

`.github/workflows/ci.yml` runs the test suite and publishes the Docker image
to `ghcr.io/lineofflight/frankfurter-mcp` on push.

## Development Notes

- Strict TypeScript; Biome (2-space, double quotes, 100-col)
- Tests assert real behavior through real transports; only the single outbound
  upstream boundary (`FrankfurterClient`) is stubbed
- Keep it thin: no caching, retries, auth, or rate logic beyond `rate × amount`
