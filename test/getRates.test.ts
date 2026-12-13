import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { expect, test, vi } from "vitest";
import { FrankfurterClient } from "../src/frankfurter.js";
import { createMcpServer } from "../src/server.js";

async function connect(fc: FrankfurterClient): Promise<Client> {
  const server = createMcpServer(fc);
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "t", version: "0" });
  await Promise.all([server.connect(serverT), client.connect(clientT)]);
  return client;
}

test("get_rates advertises base, date, quotes, provider, and expand", async () => {
  const fc = new FrankfurterClient("https://api.test");
  vi.spyOn(fc, "getRates").mockResolvedValue([]);
  const client = await connect(fc);

  const { tools } = await client.listTools();
  const getRates = tools.find((t) => t.name === "get_rates");
  const props = Object.keys(getRates?.inputSchema.properties ?? {}).sort();
  expect(props).toEqual(["base", "date", "expand", "provider", "quotes"]);
});

test("get_rates relays the records for a single date", async () => {
  const fc = new FrankfurterClient("https://api.test");
  const spy = vi
    .spyOn(fc, "getRates")
    .mockResolvedValue([{ date: "2024-03-15", base: "EUR", quote: "USD", rate: 1.08 }]);
  const client = await connect(fc);

  const res = await client.callTool({ name: "get_rates", arguments: { date: "2024-03-15" } });
  const text = (res.content as Array<{ type: string; text: string }>)[0].text;
  expect(JSON.parse(text)).toEqual([{ date: "2024-03-15", base: "EUR", quote: "USD", rate: 1.08 }]);
  expect(spy).toHaveBeenCalledWith({
    base: undefined,
    date: "2024-03-15",
    quotes: undefined,
    provider: undefined,
  });
});

test("get_rates accepts a single quote code as a string", async () => {
  const fc = new FrankfurterClient("https://api.test");
  const spy = vi.spyOn(fc, "getRates").mockResolvedValue([]);
  const client = await connect(fc);

  const res = await client.callTool({ name: "get_rates", arguments: { quotes: "USD" } });
  expect(res.isError).toBeFalsy();
  expect(spy).toHaveBeenCalledWith(expect.objectContaining({ quotes: ["USD"] }));
});

test("get_rates accepts crypto asset codes longer than three letters", async () => {
  const fc = new FrankfurterClient("https://api.test");
  const spy = vi.spyOn(fc, "getRates").mockResolvedValue([]);
  const client = await connect(fc);

  const res = await client.callTool({
    name: "get_rates",
    arguments: { base: "USDT", quotes: ["AVAX", "BTC"] },
  });
  expect(res.isError).toBeFalsy();
  expect(spy).toHaveBeenCalledWith(
    expect.objectContaining({ base: "USDT", quotes: ["AVAX", "BTC"] }),
  );
});

test("get_rates passes provider through to the client and tags the record", async () => {
  const fc = new FrankfurterClient("https://api.test");
  const spy = vi
    .spyOn(fc, "getRates")
    .mockResolvedValue([{ date: "2026-06-30", base: "USD", quote: "EUR", rate: 0.877 }]);
  const client = await connect(fc);

  const res = await client.callTool({
    name: "get_rates",
    arguments: { provider: "UST", base: "USD" },
  });
  expect(spy).toHaveBeenCalledWith(expect.objectContaining({ provider: "UST", base: "USD" }));
  const text = (res.content as Array<{ type: string; text: string }>)[0].text;
  expect(JSON.parse(text)).toEqual([
    { date: "2026-06-30", base: "USD", quote: "EUR", rate: 0.877, provider: "UST" },
  ]);
});

test("get_rates queries multiple providers and tags each record", async () => {
  const fc = new FrankfurterClient("https://api.test");
  vi.spyOn(fc, "getRates").mockImplementation(async ({ provider }) => {
    if (provider === "ECB") {
      return [{ date: "2026-09-22", base: "EUR", quote: "USD", rate: 1.1463 }];
    }
    if (provider === "HMRC") {
      return [{ date: "2026-09-01", base: "EUR", quote: "USD", rate: 1.1603 }];
    }
    return [];
  });
  const client = await connect(fc);

  const res = await client.callTool({
    name: "get_rates",
    arguments: { providers: ["ECB", "HMRC"], quotes: ["USD"] },
  });
  const text = (res.content as Array<{ type: string; text: string }>)[0].text;
  expect(JSON.parse(text)).toEqual([
    { date: "2026-09-22", base: "EUR", quote: "USD", rate: 1.1463, provider: "ECB" },
    { date: "2026-09-01", base: "EUR", quote: "USD", rate: 1.1603, provider: "HMRC" },
  ]);
});

test("get_rates accepts an array under provider as well", async () => {
  const fc = new FrankfurterClient("https://api.test");
  const spy = vi.spyOn(fc, "getRates").mockResolvedValue([]);
  const client = await connect(fc);

  await client.callTool({
    name: "get_rates",
    arguments: { provider: ["ECB", "HMRC"] },
  });
  expect(spy).toHaveBeenCalledWith(expect.objectContaining({ provider: "ECB" }));
  expect(spy).toHaveBeenCalledWith(expect.objectContaining({ provider: "HMRC" }));
});

test("get_rates and convert accept dataset keys longer than a provider key", async () => {
  const fc = new FrankfurterClient("https://api.test");
  const spy = vi
    .spyOn(fc, "getRates")
    .mockResolvedValue([{ date: "2026-11-09", base: "USD", quote: "INR", rate: 88.1 }]);
  const client = await connect(fc);

  const rates = await client.callTool({
    name: "get_rates",
    arguments: { provider: "CBIC.EXPORT", base: "USD", quotes: ["INR"] },
  });
  expect(rates.isError).toBeFalsy();
  const converted = await client.callTool({
    name: "convert",
    arguments: { amount: 1, from: "USD", to: "INR", provider: "CBIC.EXPORT" },
  });
  expect(converted.isError).toBeFalsy();
  expect(spy).toHaveBeenCalledWith(expect.objectContaining({ provider: "CBIC.EXPORT" }));
});

test("get_rates passes expand through and relays each record's sources", async () => {
  const record = {
    date: "2026-12-13",
    base: "EUR",
    quote: "USD",
    rate: 1.0815,
    providers: [
      { key: "ECB", date: "2026-12-11", rate: 1.082 },
      { key: "BCBO", date: "2026-12-11", rate: 1.0893, excluded: true },
    ],
  };
  const fc = new FrankfurterClient("https://api.test");
  const spy = vi.spyOn(fc, "getRates").mockResolvedValue([record]);
  const client = await connect(fc);

  const res = await client.callTool({
    name: "get_rates",
    arguments: { quotes: ["USD"], expand: "providers" },
  });
  expect(spy).toHaveBeenCalledWith(expect.objectContaining({ expand: "providers" }));
  const text = (res.content as Array<{ type: string; text: string }>)[0].text;
  expect(JSON.parse(text)).toEqual([record]);
});

test("get_rates passes expand to each provider request", async () => {
  const fc = new FrankfurterClient("https://api.test");
  const spy = vi.spyOn(fc, "getRates").mockResolvedValue([]);
  const client = await connect(fc);

  await client.callTool({
    name: "get_rates",
    arguments: { provider: ["ECB", "UST"], expand: "providers" },
  });
  expect(spy).toHaveBeenCalledWith(
    expect.objectContaining({ provider: "ECB", expand: "providers" }),
  );
  expect(spy).toHaveBeenCalledWith(
    expect.objectContaining({ provider: "UST", expand: "providers" }),
  );
});

test("get_rates rejects an unsupported expand value", async () => {
  const fc = new FrankfurterClient("https://api.test");
  const spy = vi.spyOn(fc, "getRates").mockResolvedValue([]);
  const client = await connect(fc);

  const res = await client.callTool({ name: "get_rates", arguments: { expand: "source" } });
  expect(res.isError).toBe(true);
  expect(spy).not.toHaveBeenCalled();
});
