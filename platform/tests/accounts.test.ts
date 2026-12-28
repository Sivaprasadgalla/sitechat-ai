import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { openLocalDb, setDbForTests, type Db } from "@/db";
import { accounts, clients } from "@/db/schema";
import { addSite, applyPlan, createAccount, getAccount, getSite, issueToken, listSites, removeSite, replaceSiteKey, requestPlan, resetPassword, updateSite, verifyEmail } from "@/lib/accounts";
import { listClients } from "@/lib/clients";
import { createDownload, createTurn, verifyPassword } from "@/lib/crypto";
import { questionsThisMonth, takeQuestion } from "@/lib/limits";
import { listPlans } from "@/lib/plans";
import { POST as search } from "@/app/api/v1/search-terms/route";
import { GET as plugin } from "@/app/api/v1/plugin/route";
import { GET as download } from "@/app/downloads/sitechat-ai.zip/route";
import { GET as status } from "@/app/api/v1/status/route";

// Nobody is signed in during these tests.
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

let db: Db;
let n = 0;
beforeAll(async () => {
  process.env.APP_SECRET = "test-secret-that-is-long-enough-123456";
  process.env.GEMINI_API_KEY = "shared-test-key";
  process.env.GEMINI_MODELS = "model-a";
  db = await openLocalDb();
  setDbForTests(db);
});
beforeEach(() => vi.unstubAllEnvs());

const person = () => createAccount({ name: "Shop", email: `p${++n}@example.com`, password: "a-long-password" });
const site = (domains = `shop${++n}.com`) => ({ name: "Shop", domains });
const request = (key: string, host: string, body?: unknown) =>
  new Request("http://platform.test/api", { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${key}`, "x-sitechat-site": `https://${host}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });

describe("accounts and websites", () => {
  it("starts everyone on the free plan, with a key that works at once", async () => {
    const account = await person();
    const { id, key } = await addSite(account.id, site("first.com"));
    expect(await getSite(account.id, id)).toMatchObject({ monthlyLimit: 100, perMinuteLimit: 5, domains: ["first.com"] });
    expect((await status(request(key, "www.first.com"))).status).toBe(200);
    expect((await status(request(key, "other.com"))).status).toBe(403);
    await expect(createAccount({ name: "Again", email: account.email, password: "a-long-password" })).rejects.toThrow("already an account");
  });

  it("holds the website limit, even for two requests at once", async () => {
    const account = await person();
    const results = await Promise.allSettled([addSite(account.id, site()), addSite(account.id, site())]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await listSites(account.id)).toHaveLength(1);
  });

  it("gives one public address one key, but lets test addresses repeat", async () => {
    const [a, b] = [await person(), await person()];
    await addSite(a.id, site("taken.com, localhost"));
    await expect(addSite(b.id, site("www.taken.com"))).rejects.toThrow("already has a licence key");
    const mine = await addSite(b.id, site("free-name.com, localhost"));
    await expect(updateSite(b.id, mine.id, site("taken.com"))).rejects.toThrow("already has a licence key");
    await updateSite(b.id, mine.id, site("free-name.com, staging.free-name.com"));
    await expect(updateSite(b.id, mine.id, site("a.com, b.com, c.com, d.com"))).rejects.toThrow("up to 3");
  });

  it("keeps one account out of another's websites", async () => {
    const [a, b] = [await person(), await person()];
    const { id } = await addSite(a.id, site());
    expect(await getSite(b.id, id)).toBeNull();
    await expect(updateSite(b.id, id, site())).rejects.toThrow("no longer in your account");
    await expect(replaceSiteKey(b.id, id)).rejects.toThrow("no longer in your account");
    expect(await removeSite(b.id, id)).toBe(false);
    expect(await getSite(a.id, id)).not.toBeNull();
  });

  it("does not hand out a fresh month for removing and adding again", async () => {
    const account = await person();
    const first = await addSite(account.id, site("again.com"));
    await takeQuestion(first.id, 100);
    expect(await removeSite(account.id, first.id)).toBe(true);
    expect((await status(request(first.key, "again.com"))).status).toBe(401);
    expect((await listClients()).some((c) => c.id === first.id)).toBe(false);
    const second = await addSite(account.id, site("again.com"));
    expect(await questionsThisMonth(second.id)).toBe(1);
  });

  it("does not let someone undo a pause by removing the website", async () => {
    const account = await person();
    const { id } = await addSite(account.id, site());
    await db.update(clients).set({ active: false }).where(eq(clients.id, id));
    expect(await removeSite(account.id, id)).toBe(false);
  });

  it("stops every key when the account is paused", async () => {
    const account = await person();
    const { key } = await addSite(account.id, site("paused.com"));
    await db.update(accounts).set({ active: false }).where(eq(accounts.id, account.id));
    expect((await status(request(key, "paused.com"))).status).toBe(403);
    await expect(addSite(account.id, site())).rejects.toThrow("paused");
  });
});

describe("plans", () => {
  it("applies limits to every website and clears the request", async () => {
    const account = await person();
    const { id } = await addSite(account.id, site());
    await requestPlan(account.id, "business");
    expect((await getAccount(account.id))?.requestedPlanId).toBe("business");
    expect(await getSite(account.id, id)).toMatchObject({ monthlyLimit: 100 });
    await applyPlan(account.id, "business");
    expect(await getAccount(account.id)).toMatchObject({ planId: "business", requestedPlanId: null });
    expect(await getSite(account.id, id)).toMatchObject({ monthlyLimit: 3000, perMinuteLimit: 20 });
    await addSite(account.id, site());
    await expect(applyPlan(account.id, "free")).rejects.toThrow("covers 1");
    await expect(requestPlan(account.id, "made-up")).rejects.toThrow("no longer offered");
    expect((await listPlans()).map((p) => p.id)).toEqual(["free", "starter", "business", "agency"]);
  });

  it("keeps free accounts inside their own part of the shared AI limit", async () => {
    vi.stubEnv("DAILY_AI_REQUEST_LIMIT", "10");
    vi.stubEnv("FREE_DAILY_AI_REQUEST_LIMIT", "1");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ kind: "question", terms: ["mug"], reply: "" }) }] }, finishReason: "STOP" }] })));
    const free = await person(), paid = await person();
    const a = await addSite(free.id, site("pool-free.com")), b = await addSite(paid.id, site("pool-paid.com"));
    await applyPlan(paid.id, "starter");
    const ask = async (key: string, host: string) => (await search(request(key, host, { question: "Do you have mugs?", history: [] }))).status;
    expect(await ask(a.key, "pool-free.com")).toBe(200);
    expect(await ask(a.key, "pool-free.com")).not.toBe(200);
    expect(await ask(b.key, "pool-paid.com")).toBe(200);
    vi.unstubAllGlobals();
  });
});

describe("email links", () => {
  it("work once, and only for what they were made for", async () => {
    const account = await person();
    const token = await issueToken(account.id, "reset");
    expect(await verifyEmail(token)).toBe(false);
    expect(await resetPassword(token, "another-password")).toBe(true);
    expect(await resetPassword(token, "third-password")).toBe(false);
    const [row] = await db.select().from(accounts).where(eq(accounts.id, account.id));
    expect(await verifyPassword("another-password", row!.passwordHash)).toBe(true);
    const old = await issueToken(account.id, "verify");
    const fresh = await issueToken(account.id, "verify");
    expect(await verifyEmail(old)).toBe(false);
    expect(await verifyEmail(fresh)).toBe(true);
  });

  it("must be confirmed before a key is given, once emails are on", async () => {
    vi.stubEnv("RESEND_API_KEY", "test");
    vi.stubEnv("EMAIL_FROM", "SiteChat <hello@example.com>");
    const account = await person();
    await expect(addSite(account.id, site())).rejects.toThrow("Confirm your email");
    await verifyEmail(await issueToken(account.id, "verify"));
    await expect(addSite(account.id, site())).resolves.toMatchObject({ key: expect.stringMatching(/^sc_/) });
  });
});

describe("plugin file", () => {
  const get = (query = "") => download(new Request(`http://platform.test/downloads/sitechat-ai.zip${query}`));
  it("sends people who are not signed in to the sign-in page", async () => {
    const response = await get();
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/login");
  });
  it("still lets a licensed WordPress site update itself", async () => {
    const account = await person();
    const { id, key } = await addSite(account.id, site("update.com"));
    expect((await plugin(request("sc_wrong", "update.com"))).status).toBe(401);
    const { package: link } = await (await plugin(request(key, "update.com"))).json();
    const file = await get(new URL(link).search);
    expect(file.headers.get("content-type")).toBe("application/zip");
    expect(Buffer.from(await file.arrayBuffer()).subarray(0, 2).toString()).toBe("PK");
    expect((await get(`?pass=${createDownload(id, -1)}`)).status).toBe(403);
    expect((await get(`?pass=${createDownload(id)}x`)).status).toBe(403);
    expect((await get(`?pass=${createTurn(id)}`)).status).toBe(403);
  });
});
