import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { FrankfurterClient } from "../src/frankfurter.js";
import dated from "./fixtures/dated.json" with { type: "json" };
import latest from "./fixtures/latest.json" with { type: "json" };

const BASE = "https://api.test";
let lastUrl = "";

const server = setupServer(
  http.get(`${BASE}/v2/providers/:key/rates`, ({ request }) => {
    lastUrl = request.url;
    return HttpResponse.json(dated);
  }),
  http.get(`${BASE}/v2/rates`, ({ request }) => {
    lastUrl = request.url;
    const u = new URL(request.url);
    if (u.searchParams.get("date") === "2024-03-15") return HttpResponse.json(dated);
    return HttpResponse.json(latest);
  }),
  http.get(`${BASE}/v2/currencies`, ({ request }) => {
    lastUrl = request.url;
    return HttpResponse.json([{ iso_code: "USD", name: "United States Dollar" }]);
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test("fetches latest rates", async () => {
  const c = new FrankfurterClient(BASE);
  const out = await c.getRates({});
  expect(out).toEqual(latest);
});

test("serializes base/date/quotes to v2 query", async () => {
  const c = new FrankfurterClient(BASE);
  await c.getRates({ base: "USD", date: "2024-03-15", quotes: ["EUR", "GBP"] });
  const u = new URL(lastUrl);
  expect(u.searchParams.get("base")).toBe("USD");
  expect(u.searchParams.get("date")).toBe("2024-03-15");
  expect(u.searchParams.get("quotes")).toBe("EUR,GBP");
  expect(u.searchParams.has("expand")).toBe(false);
});

test("serializes expand to v2 query", async () => {
  const c = new FrankfurterClient(BASE);
  await c.getRates({ quotes: ["USD"], expand: "providers" });
  expect(new URL(lastUrl).searchParams.get("expand")).toBe("providers");
});

test("throws with status and body on non-2xx", async () => {
  server.use(http.get(`${BASE}/v2/rates`, () => HttpResponse.text("not found", { status: 404 })));
  const c = new FrankfurterClient(BASE);
  await expect(c.getRates({})).rejects.toThrow(/404/);
});

test("points an unknown currency at list_currencies", async () => {
  server.use(
    http.get(`${BASE}/v2/rates`, () =>
      HttpResponse.json({ status: 422, message: "invalid currency: MATIC" }, { status: 422 }),
    ),
  );
  const c = new FrankfurterClient(BASE);
  await expect(c.getRates({ base: "MATIC" })).rejects.toThrow(
    "invalid currency: MATIC. Call list_currencies for supported codes.",
  );
});

test("points an unknown provider key at list_providers", async () => {
  server.use(
    http.get(`${BASE}/v2/providers/:key/rates`, () =>
      HttpResponse.json({ status: 404, message: "not found" }, { status: 404 }),
    ),
  );
  const c = new FrankfurterClient(BASE);
  await expect(c.getRates({ provider: "irs", base: "USD" })).rejects.toThrow(
    "unknown provider: IRS. Call list_providers for keys.",
  );
});

test("relays the API's reason for refusing a base", async () => {
  server.use(
    http.get(`${BASE}/v2/providers/:key/rates`, () =>
      HttpResponse.json(
        { status: 422, message: "NBP.B doesn't quote EUR; try base=PLN" },
        { status: 422 },
      ),
    ),
  );
  const c = new FrankfurterClient(BASE);
  await expect(c.getRates({ provider: "NBP.B" })).rejects.toThrow(
    /^NBP\.B doesn't quote EUR; try base=PLN$/,
  );
});

test("routes a dataset key to its provider rates path", async () => {
  const c = new FrankfurterClient(BASE);
  await c.getRates({ provider: "CBIC.EXPORT", base: "INR" });
  expect(new URL(lastUrl).pathname).toBe("/v2/providers/cbic.export/rates");
});

test("routes a provider to its own rates path, key lowercased, other params intact", async () => {
  const c = new FrankfurterClient(BASE);
  const out = await c.getRates({
    provider: "UST",
    base: "USD",
    date: "2026-07-15",
    quotes: ["EUR"],
  });
  const u = new URL(lastUrl);
  expect(u.pathname).toBe("/v2/providers/ust/rates");
  expect(u.searchParams.get("base")).toBe("USD");
  expect(u.searchParams.get("date")).toBe("2026-07-15");
  expect(u.searchParams.get("quotes")).toBe("EUR");
  expect(out).toEqual(dated);
});

test("fetches all currencies including archived ones via scope=all", async () => {
  const c = new FrankfurterClient(BASE);
  const out = await c.getCurrencies();
  const u = new URL(lastUrl);
  expect(u.pathname).toBe("/v2/currencies");
  expect(u.searchParams.get("scope")).toBe("all");
  expect(out).toEqual([{ iso_code: "USD", name: "United States Dollar" }]);
});
