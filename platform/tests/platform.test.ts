import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { openLocalDb, setDbForTests, type Db } from "@/db";
import { clients, usageDaily, type Client } from "@/db/schema";
import { newLicense } from "@/lib/clients";
import { createTurn, decrypt, encrypt, hashPassword, readTurn, verifyPassword } from "@/lib/crypto";
import { normalizeDomain, parseDomains } from "@/lib/domains";
import { dayKey, hit, monthKey, questionsThisMonth, takeQuestion, useOnce } from "@/lib/limits";
import { POST as search } from "@/app/api/v1/search-terms/route";
import { POST as answer } from "@/app/api/v1/answer/route";
import { POST as activate } from "@/app/api/v1/activate/route";
import { GET as status } from "@/app/api/v1/status/route";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

let db: Db;
beforeAll(async () => {
  process.env.APP_SECRET = "test-secret-that-is-long-enough-123456";
  process.env.GEMINI_API_KEY = "shared-test-key";
  process.env.GEMINI_MODELS = "model-a,model-b";
  process.env.DAILY_AI_REQUEST_LIMIT = "10000";
  db = await openLocalDb();
  setDbForTests(db);
});

async function makeClient(values: Partial<typeof clients.$inferInsert> = {}) {
  const { key, ...license } = newLicense();
  const [client] = await db.insert(clients).values({ name: "Shop", domains: ["shop.test"], ...license, ...values }).returning();
  return { key, client: client as Client };
}
const call = (path: string, key: string, body?: unknown, site = "https://www.shop.test") =>
  new Request(`http://platform.test${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${key}`, "x-sitechat-site": site, "content-type": "application/json" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
const gemini = (json: unknown, status = 200) =>
  Response.json(status === 200 ? { candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20 } } : json, { status });
const terms = { kind: "question", terms: ["Mug", "mug", "cup"], reply: "Not found." };
const sections = [{ id: 1, title: "Mug", text: "A blue mug.", live: "Price: 499" }];

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => vi.unstubAllGlobals());

describe("helpers", () => {
  it("normalizes domains", () => {
    expect(normalizeDomain("https://www.Example.com/shop?x=1")).toBe("example.com");
    expect(normalizeDomain("localhost:8088")).toBe("localhost");
    expect(normalizeDomain("not a domain")).toBeNull();
    expect(parseDomains("a.com, www.a.com\nb.co.in nope")).toEqual({ domains: ["a.com", "b.co.in"], invalid: ["nope"] });
  });
  it("encrypts and detects tampering", () => {
    const box = encrypt("AIza-secret");
    expect(box).not.toContain("AIza");
    expect(decrypt(box)).toBe("AIza-secret");
    const bytes = Buffer.from(box, "base64"); bytes[bytes.length - 1]! ^= 1;
    expect(() => decrypt(bytes.toString("base64"))).toThrow();
  });
  it("hashes passwords", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(await verifyPassword("correct horse battery", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });
  it("signs turns for one client", () => {
    const turn = createTurn("client-a");
    expect(readTurn(turn, "client-a")).toBeTruthy();
    expect(readTurn(turn, "client-b")).toBeNull();
    expect(readTurn(`${turn}x`, "client-a")).toBeNull();
    expect(readTurn(createTurn("client-a", -1), "client-a")).toBeNull();
  });
});

describe("limits", () => {
  it("counts days in Indian time", () => {
    expect(dayKey(new Date("2026-12-31T19:00:00Z"))).toBe("2027-01-01");
    expect(monthKey(new Date("2026-12-31T18:00:00Z"))).toBe("2026-12");
  });
  it("holds under parallel requests", async () => {
    const { client } = await makeClient();
    const taken = await Promise.all(Array.from({ length: 40 }, () => takeQuestion(client.id, 15)));
    expect(taken.filter(Boolean)).toHaveLength(15);
    const hits = await Promise.all(Array.from({ length: 30 }, () => hit("parallel", 10, 3600)));
    expect(hits.filter((h) => h.ok)).toHaveLength(10);
    const once = await Promise.all(Array.from({ length: 10 }, () => useOnce("nonce", 60)));
    expect(once.filter(Boolean)).toHaveLength(1);
  });
  it("refuses a zero limit", async () => {
    const { client } = await makeClient();
    expect(await takeQuestion(client.id, 0)).toBe(false);
  });
});

describe("licence checks", () => {
  const code = async (r: Response) => [r.status, (await r.json()).error?.code];
  it("rejects bad, foreign, suspended and expired licences", async () => {
    const { key } = await makeClient();
    expect(await code(await status(call("/s", "sc_wrongwrongwrongwrongwrong")))).toEqual([401, "invalid_license"]);
    expect(await code(await status(call("/s", key, undefined, "https://other.test")))).toEqual([403, "domain_mismatch"]);
    const off = await makeClient({ active: false });
    expect(await code(await status(call("/s", off.key)))).toEqual([403, "suspended"]);
    const old = await makeClient({ expiresAt: new Date(Date.now() - 1000) });
    expect(await code(await status(call("/s", old.key)))).toEqual([403, "expired"]);
  });
  it("records the site on activation and never returns secrets", async () => {
    const { key, client } = await makeClient({ geminiKeyEncrypted: encrypt("own-key") });
    const response = await activate(call("/a", key, { site_url: "https://shop.test", site_name: "Shop", wp_version: "7.2", plugin_version: "1.0.0" }));
    const text = await response.text();
    expect(response.status).toBe(200);
    expect(text).not.toMatch(/hash|encrypted|own-key/i);
    const [row] = await db.select().from(clients).where(eq(clients.id, client.id));
    expect(row?.pluginVersion).toBe("1.0.0");
    expect((await activate(call("/a", key, { site_url: "javascript:alert(1)" }))).status).toBe(400);
  });
});

describe("chat", () => {
  it("answers once per counted question", async () => {
    const { key, client } = await makeClient();
    fetchMock.mockResolvedValueOnce(gemini(terms)).mockResolvedValueOnce(gemini({ answered: true, answer: "It costs 499.", used: [1, 99] }));
    const first = await (await search(call("/q", key, { question: "mug price?" }))).json();
    expect(first.terms).toEqual(["Mug", "cup"]);
    const body = { turn: first.turn, question: "mug price?", sections };
    expect(await (await answer(call("/a", key, body))).json()).toEqual({ answered: true, answer: "It costs 499.", used: [1] });
    expect((await answer(call("/a", key, body))).status).toBe(409);
    const [day] = await db.select().from(usageDaily).where(eq(usageDaily.clientId, client.id));
    expect(day).toMatchObject({ questions: 1, answered: 1, aiCalls: 2, inputTokens: 200, outputTokens: 40 });
  });
  it("treats an answer without sources as not answered", async () => {
    const { key, client } = await makeClient();
    fetchMock.mockResolvedValueOnce(gemini({ answered: true, answer: "Paris.", used: [] }));
    const body = { turn: createTurn(client.id), question: "Capital of France?", sections };
    expect(await (await answer(call("/a", key, body))).json()).toEqual({ answered: false, answer: "", used: [] });
  });
  it("falls back to the next model and sends the key only as a header", async () => {
    const { key } = await makeClient({ geminiKeyEncrypted: encrypt("own-key") });
    fetchMock.mockResolvedValueOnce(gemini({ error: "busy" }, 429)).mockResolvedValueOnce(gemini(terms));
    expect((await search(call("/q", key, { question: "mug" }))).status).toBe(200);
    expect(fetchMock.mock.calls.map((c) => String(c[0]).split("/").pop())).toEqual(["model-a:generateContent", "model-b:generateContent"]);
    expect(new Headers(fetchMock.mock.calls[0]![1]!.headers).get("x-goog-api-key")).toBe("own-key");
    expect(String(fetchMock.mock.calls[0]![0])).not.toContain("own-key");
  });
  it("gives the question back when the AI fails", async () => {
    const { key, client } = await makeClient();
    fetchMock.mockRejectedValue(new Error("down"));
    const response = await search(call("/q", key, { question: "mug" }));
    expect([response.status, (await response.json()).error.code]).toEqual([503, "ai_unavailable"]);
    expect(await questionsThisMonth(client.id)).toBe(0);
  });
  it("reports a rejected key without retrying", async () => {
    const { key } = await makeClient();
    fetchMock.mockResolvedValue(gemini({ error: { message: "API key not valid" } }, 400));
    expect((await (await search(call("/q", key, { question: "mug" }))).json()).error.code).toBe("ai_misconfigured");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("enforces monthly and per-minute limits before calling the AI", async () => {
    const full = await makeClient({ monthlyLimit: 0 });
    expect((await (await search(call("/q", full.key, { question: "mug" }))).json()).error.code).toBe("quota_exceeded");
    const slow = await makeClient({ perMinuteLimit: 1 });
    fetchMock.mockImplementation(async () => gemini(terms));
    await search(call("/q", slow.key, { question: "mug" }));
    const second = await search(call("/q", slow.key, { question: "mug" }));
    expect([second.status, second.headers.has("retry-after")]).toEqual([429, true]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("rejects malformed and oversized bodies", async () => {
    const { key } = await makeClient();
    expect((await search(call("/q", key, "{"))).status).toBe(400);
    expect((await search(call("/q", key, { question: "" }))).status).toBe(400);
    expect((await search(call("/q", key, { question: "x", pad: "y".repeat(70_000) }))).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
