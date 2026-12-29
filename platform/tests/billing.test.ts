import { createHmac } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { openLocalDb, setDbForTests, type Db } from "@/db";
import { accounts, billingPlans, payments, plans, subscriptions } from "@/db/schema";
import { addSite, applyPlan, createAccount, getAccount, listSites, removeSite } from "@/lib/accounts";
import { canPayOnline, confirmCheckout, refreshOverdue, startCheckout, stopAllPayments, stopPayments } from "@/lib/billing";
import { POST as webhook } from "@/app/api/billing/webhook/route";
import { GET as status } from "@/app/api/v1/status/route";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

type Sub = { id: string; plan_id: string; status: string; current_end: number | null; paid_count: number; short_url: string };
/** A stand-in for Razorpay, holding what it would remember. */
const bank = { subs: new Map<string, Sub>(), plans: 0, down: false, refuseCancel: false, calls: [] as string[] };
let db: Db;
let n = 0;
const month = 30 * 86_400;
const soon = () => Math.floor(Date.now() / 1000) + month;

beforeAll(async () => {
  process.env.APP_SECRET = "test-secret-that-is-long-enough-123456";
  db = await openLocalDb();
  setDbForTests(db);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname.replace("/v1", "");
    bank.calls.push(`${init.method} ${path}`);
    if (bank.down) throw new Error("offline");
    const body = init.body ? JSON.parse(String(init.body)) : null;
    if (path === "/plans") return Response.json({ id: `plan_${++bank.plans}`, ...body });
    if (path === "/subscriptions") {
      const sub = { id: `sub_${++n}`, plan_id: body.plan_id, status: "created", current_end: null, paid_count: 0, short_url: "https://rzp.io/i/x" };
      bank.subs.set(sub.id, sub);
      return Response.json(sub);
    }
    const [, kind, id, action] = path.split("/");
    if (kind === "payments") return Response.json(payment(id!));
    const sub = bank.subs.get(id!);
    if (!sub) return Response.json({ error: { description: "not found" } }, { status: 400 });
    if (action === "cancel") {
      if (bank.refuseCancel || ["cancelled", "expired"].includes(sub.status)) return Response.json({ error: { description: "not cancellable" } }, { status: 400 });
      if (!body.cancel_at_cycle_end) sub.status = "cancelled";
    }
    return Response.json(sub);
  });
});
beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_abc");
  vi.stubEnv("RAZORPAY_KEY_SECRET", "key-secret");
  vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "hook-secret");
  vi.stubEnv("APP_URL", "http://localhost:3100");
  vi.spyOn(console, "error").mockImplementation(() => {});
  Object.assign(bank, { down: false, refuseCancel: false, calls: [] });
});

const payment = (id: string) => ({ id, amount: 249_900, currency: "INR", status: "captured", method: "upi", created_at: Math.floor(Date.now() / 1000) });
const sign = (text: string, secret: string) => createHmac("sha256", secret).update(text).digest("hex");
const person = async () => (await getAccount((await createAccount({ name: "Shop", email: `b${++n}@example.com`, password: "a-long-password" })).id))!;
const fresh = async (id: string) => (await getAccount(id))!;
async function send(event: string, id: string, pay?: string, secret = "hook-secret") {
  const raw = JSON.stringify({ event, payload: { subscription: { entity: { id } }, ...(pay && { payment: { entity: payment(pay) } }) } });
  return (await webhook(new Request("http://x/api/billing/webhook", { method: "POST", body: raw, headers: { "x-razorpay-signature": sign(raw, secret) } }))).status;
}
function charge(id: string) {
  Object.assign(bank.subs.get(id)!, { status: "active", current_end: soon(), paid_count: 1 });
}
async function buy(accountId: string, planId: string) {
  const { subscriptionId } = await startCheckout(await fresh(accountId), planId);
  charge(subscriptionId);
  expect(await send("subscription.charged", subscriptionId, `pay_${++n}`)).toBe(200);
  return subscriptionId;
}

describe("online payment", () => {
  it("switches the plan on after payment, and the same key gets the new limits", async () => {
    const a = await person();
    const { id, key } = await addSite(a.id, { name: "Shop", domains: `s${++n}.com` });
    const { domains } = (await listSites(a.id))[0]!;
    const { subscriptionId } = await startCheckout(a, "business");
    expect((await fresh(a.id)).planId).toBe("free");
    // An unpaid subscription changes nothing, whatever the event says.
    expect(await send("subscription.charged", subscriptionId)).toBe(200);
    expect((await fresh(a.id)).planId).toBe("free");
    charge(subscriptionId);
    expect(await confirmCheckout(a.id, subscriptionId, "pay_first", sign(`pay_first|${subscriptionId}`, "key-secret"))).toBe(true);
    expect(await fresh(a.id)).toMatchObject({ planId: "business", subscriptionId });
    expect((await listSites(a.id)).find((s) => s.id === id)).toMatchObject({ monthlyLimit: 3000, perMinuteLimit: 20 });
    const reply = await status(new Request("http://x", { headers: { authorization: `Bearer ${key}`, "x-sitechat-site": `https://${domains[0]}` } }));
    expect(reply.status).toBe(200);
    // The same payment reported again is stored once.
    await send("subscription.charged", subscriptionId, "pay_first");
    await send("subscription.charged", subscriptionId, "pay_first");
    expect(await db.select().from(payments).where(eq(payments.accountId, a.id))).toHaveLength(1);
  });

  it("refuses forged confirmations and events, and other people's payments", async () => {
    const [a, b] = [await person(), await person()];
    const { subscriptionId } = await startCheckout(a, "starter");
    charge(subscriptionId);
    await expect(confirmCheckout(a.id, subscriptionId, "pay_x", "0".repeat(64))).rejects.toThrow("could not be checked");
    await expect(confirmCheckout(b.id, subscriptionId, "pay_x", sign(`pay_x|${subscriptionId}`, "key-secret"))).rejects.toThrow("could not be checked");
    expect(await send("subscription.charged", subscriptionId, "pay_x", "wrong")).toBe(401);
    expect((await fresh(a.id)).planId).toBe("free");
    expect(await send("subscription.charged", "sub_of_another_product", "pay_y")).toBe(200);
    expect((await fresh(b.id)).planId).toBe("free");
  });

  it("uses one subscription for two tabs, and Razorpay's plan again until the price changes", async () => {
    const a = await person();
    const one = await startCheckout(a, "starter");
    const made = bank.plans;
    expect((await startCheckout(a, "starter")).subscriptionId).toBe(one.subscriptionId);
    await startCheckout(await person(), "starter");
    expect(bank.plans).toBe(made);
    await db.update(plans).set({ priceInr: 1099 }).where(eq(plans.id, "starter"));
    const two = await startCheckout(a, "starter");
    expect(two.subscriptionId).not.toBe(one.subscriptionId);
    expect(bank.plans).toBe(made + 1);
    expect(bank.subs.get(one.subscriptionId)!.status).toBe("cancelled");
    await db.update(plans).set({ priceInr: 999 }).where(eq(plans.id, "starter"));
    expect((await db.select().from(billingPlans)).length).toBeGreaterThan(1);
  });

  it("stops the old payments after an upgrade, and tries again if that fails", async () => {
    const a = await person();
    const first = await buy(a.id, "starter");
    await expect(startCheckout(await fresh(a.id), "starter")).rejects.toThrow("already pay");
    const { subscriptionId } = await startCheckout(await fresh(a.id), "business");
    expect(bank.subs.get(first)!.status).toBe("active");
    charge(subscriptionId);
    bank.refuseCancel = true;
    expect(await send("subscription.charged", subscriptionId, "pay_up")).toBe(500);
    expect((await fresh(a.id)).planId).toBe("business");
    bank.refuseCancel = false;
    expect(await send("subscription.charged", subscriptionId, "pay_up")).toBe(200);
    expect(bank.subs.get(first)!.status).toBe("cancelled");
    // Late news about the old one changes nothing.
    expect(await send("subscription.cancelled", first)).toBe(200);
    expect(await fresh(a.id)).toMatchObject({ planId: "business", subscriptionId });
    await expect(startCheckout(await fresh(a.id), "starter")).rejects.toThrow("cancel your monthly payments first");
  });

  it("keeps a cancelled plan until the paid month ends, then moves to Free", async () => {
    const a = await person();
    const id = await buy(a.id, "business");
    const [first] = [await addSite(a.id, { name: "1", domains: `s${++n}.com` }), await addSite(a.id, { name: "2", domains: `s${++n}.com` })];
    expect((await stopPayments(a.id))!.getTime()).toBeGreaterThan(Date.now());
    await expect(stopPayments(a.id)).rejects.toThrow("no monthly payments");
    await send("subscription.updated", id);
    bank.subs.get(id)!.status = "cancelled";
    await send("subscription.cancelled", id);
    expect((await fresh(a.id)).planId).toBe("business");
    bank.subs.get(id)!.current_end = Math.floor(Date.now() / 1000) - 7200;
    await db.update(subscriptions).set({ paidUntil: new Date(Date.now() - 7_200_000) }).where(eq(subscriptions.id, id));
    // No event arrives, so the next visit notices.
    await refreshOverdue((await db.select().from(subscriptions).where(eq(subscriptions.id, id)))[0]!);
    expect(await fresh(a.id)).toMatchObject({ planId: "free", subscriptionId: null });
    // Free covers one website: the oldest works, the other waits until there is room.
    expect((await listSites(a.id)).map((s) => s.monthlyLimit)).toEqual([100, 0]);
    await removeSite(a.id, first!.id);
    expect((await listSites(a.id)).map((s) => s.monthlyLimit)).toEqual([100]);
  });

  it("keeps the plan while a failed renewal is retried, drops it when retries end, and restores it if paid", async () => {
    const a = await person();
    const id = await buy(a.id, "starter");
    bank.subs.get(id)!.status = "pending";
    await send("subscription.pending", id);
    expect((await fresh(a.id)).planId).toBe("starter");
    bank.subs.get(id)!.status = "halted";
    await send("subscription.halted", id);
    expect((await fresh(a.id)).planId).toBe("free");
    charge(id);
    await send("subscription.activated", id);
    expect((await fresh(a.id)).planId).toBe("starter");
    bank.subs.get(id)!.status = "pending";
    await send("subscription.pending", id);
    expect(await stopPayments(a.id)).toBeNull();
    expect(bank.subs.get(id)!.status).toBe("cancelled");
    expect((await fresh(a.id)).planId).toBe("free");
  });

  it("asks an admin to stop online payments before changing the plan by hand", async () => {
    const a = await person();
    const id = await buy(a.id, "starter");
    await expect(applyPlan(a.id, "agency")).rejects.toThrow("pays online");
    await stopPayments(a.id);
    await applyPlan(a.id, "agency");
    await send("subscription.charged", id);
    bank.subs.get(id)!.status = "cancelled";
    await send("subscription.cancelled", id);
    expect((await fresh(a.id)).planId).toBe("agency");
  });

  it("never charges a deleted account, and keeps the payment record", async () => {
    const a = await person();
    const id = await buy(a.id, "starter");
    bank.refuseCancel = true;
    await expect(stopAllPayments(a.id)).rejects.toThrow("did not answer");
    bank.refuseCancel = false;
    await stopAllPayments(a.id);
    expect(bank.subs.get(id)!.status).toBe("cancelled");
    await db.delete(accounts).where(eq(accounts.id, a.id));
    expect(await db.select().from(payments).where(eq(payments.subscriptionId, id))).toMatchObject([{ accountId: null, email: a.email }]);
  });

  it("copes with Razorpay being unreachable", async () => {
    const a = await person();
    bank.down = true;
    await expect(startCheckout(a, "starter")).rejects.toThrow("did not answer");
    bank.down = false;
    const { subscriptionId } = await startCheckout(a, "starter");
    charge(subscriptionId);
    bank.down = true;
    // Paid, but the check failed: no error for the customer, and the event is sent again later.
    expect(await confirmCheckout(a.id, subscriptionId, "pay_z", sign(`pay_z|${subscriptionId}`, "key-secret"))).toBe(false);
    expect(await send("subscription.charged", subscriptionId, "pay_z")).toBe(500);
    bank.down = false;
    expect(await send("subscription.charged", subscriptionId, "pay_z")).toBe(200);
    expect((await fresh(a.id)).planId).toBe("starter");
  });

  it("does not let test cards buy a plan on the real site", async () => {
    expect(await canPayOnline()).toBe(true);
    vi.stubEnv("APP_URL", "https://chat.example.com");
    expect(await canPayOnline()).toBe(false);
    await expect(startCheckout(await person(), "starter")).rejects.toThrow("not available");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_live_abc");
    expect(await canPayOnline()).toBe(true);
    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "");
    expect(await canPayOnline()).toBe(false);
  });

  it("ends test plans once live keys are set", async () => {
    const a = await person();
    const id = await buy(a.id, "starter");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_live_abc");
    await send("subscription.charged", id);
    expect((await fresh(a.id)).planId).toBe("free");
  });
});
