import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { accounts, billingPlans, payments, plans, subscriptions, type Plan, type Subscription } from "@/db/schema";
import { LIVE, PortalError, listSites, movePlan } from "./accounts";
import { audit, currentAdmin } from "./auth";
import { validHmac } from "./crypto";
import { appUrl } from "./email";
import { hit } from "./limits";

const setting = (name: string) => process.env[name]?.trim() ?? "";
export const keyId = () => setting("RAZORPAY_KEY_ID");
export const billingReady = () => Boolean(keyId() && setting("RAZORPAY_KEY_SECRET") && setting("RAZORPAY_WEBHOOK_SECRET"));
/** Test keys take no real money. */
export const testMode = () => !keyId().startsWith("rzp_live_");

/**
 * Whether this visitor may pay online. Test cards are public, so on the real site test keys work only
 * in a browser that is also signed in to the admin panel. Otherwise anyone could get a paid plan for nothing.
 */
export async function canPayOnline() {
  if (!billingReady()) return false;
  if (!testMode() || /^https?:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(appUrl())) return true;
  return Boolean(await currentAdmin());
}

type Remote = { id: string; status: string; current_end: number | null; paid_count: number; short_url: string | null };
type RemotePayment = { id: string; amount: number; currency: string; status: string; method: string | null; created_at: number };

const UNAVAILABLE = "The payment service did not answer. Try again in a minute.";

async function razorpay<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${setting("RAZORPAY_API_URL") || "https://api.razorpay.com/v1"}${path}`, {
      method: body ? "POST" : "GET",
      headers: { authorization: `Basic ${Buffer.from(`${keyId()}:${setting("RAZORPAY_KEY_SECRET")}`).toString("base64")}`, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    console.error("razorpay_error", { path: path.split("/")[1], status: 0 });
    throw new PortalError(UNAVAILABLE);
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    console.error("razorpay_error", { path: path.split("/")[1], status: response.status, reason: String(problem?.error?.description ?? "").slice(0, 200) });
    throw new PortalError(UNAVAILABLE);
  }
  return response.json() as Promise<T>;
}

const day = (d: Date) => new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" }).format(d);

export async function getSubscription(id: string | null) {
  if (!id) return null;
  const [row] = await (await getDb()).select().from(subscriptions).where(eq(subscriptions.id, id));
  return row ?? null;
}

type Buyer = { id: string; name: string; email: string; planId: string; subscriptionId: string | null };

/** Why this account can't pay for this plan now, in words for the customer. */
export async function checkoutProblem(account: Buyer, plan: Plan) {
  const current = await getSubscription(account.subscriptionId);
  if (current && LIVE.includes(current.status)) {
    const until = current.paidUntil ? day(current.paidUntil) : "the paid month ends";
    if (current.planId === plan.id) return current.cancelAtEnd ? `You already paid for ${plan.name} until ${until}. You can subscribe again after that.` : `You already pay for ${plan.name}.`;
    if (plan.priceInr! < current.priceInr) return current.cancelAtEnd ? `Your current plan runs until ${until}. You can choose ${plan.name} after that.` : `To move to a smaller plan, cancel your monthly payments first. Your current plan stays on until ${until}, then you can choose ${plan.name}.`;
  }
  const sites = (await listSites(account.id)).length;
  if (sites > plan.maxSites) return `You have ${sites} websites and ${plan.name} covers ${plan.maxSites}. Remove a website first, or choose a bigger plan.`;
  return null;
}

async function razorpayPlan(plan: Plan) {
  const db = await getDb();
  const id = `${keyId()}:${plan.id}:${plan.priceInr}`;
  const [known] = await db.select().from(billingPlans).where(eq(billingPlans.id, id));
  if (known) return known.razorpayPlanId;
  const made = await razorpay<{ id: string }>("/plans", { period: "monthly", interval: 1, item: { name: `SiteChat AI ${plan.name}`, amount: plan.priceInr! * 100, currency: "INR" } });
  await db.insert(billingPlans).values({ id, razorpayPlanId: made.id }).onConflictDoNothing();
  return made.id;
}

/** Prepares a subscription for the payment window. Nothing is charged until the customer pays there. */
export async function startCheckout(account: Buyer, planId: string) {
  if (!(await canPayOnline())) throw new PortalError("Online payment is not available right now.");
  const db = await getDb();
  const [plan] = await db.select().from(plans).where(and(eq(plans.id, planId), eq(plans.visible, true)));
  if (!plan?.priceInr) throw new PortalError("This plan can’t be bought online.");
  const problem = await checkoutProblem(account, plan);
  if (problem) throw new PortalError(problem);
  const open = await db.select().from(subscriptions).where(and(eq(subscriptions.accountId, account.id), eq(subscriptions.status, "created"), eq(subscriptions.test, testMode()))).orderBy(desc(subscriptions.createdAt));
  for (const old of open) {
    const same = old.planId === plan.id && old.priceInr === plan.priceInr && old.createdAt.getTime() > Date.now() - 12 * 3_600_000;
    const state = await syncSubscription(old.id);
    // The same one is used again, so paying in two tabs can't charge twice.
    if (state === "created" && same) return { subscriptionId: old.id, plan };
    if (state === "active") throw new PortalError("Your payment has already gone through. Open Plan to see it.");
    if (state === "created") await cancelNow(old.id).catch(() => {});
  }
  const made = await razorpay<Remote>("/subscriptions", {
    plan_id: await razorpayPlan(plan),
    total_count: 120,
    customer_notify: true,
    expire_by: Math.floor(Date.now() / 1000) + 86_400,
    notes: { product: "SiteChat AI", account: account.id },
  });
  await db.insert(subscriptions).values({ id: made.id, accountId: account.id, planId: plan.id, priceInr: plan.priceInr, status: made.status, payUrl: made.short_url, test: testMode() });
  return { subscriptionId: made.id, plan };
}

async function cancelNow(id: string) {
  try {
    await razorpay(`/subscriptions/${id}/cancel`, { cancel_at_cycle_end: false });
  } catch (error) {
    // It may have ended already, which Razorpay reports as an error.
    const { status } = await razorpay<Remote>(`/subscriptions/${id}`);
    if (!["cancelled", "completed", "expired"].includes(status)) throw error;
  }
  await (await getDb()).update(subscriptions).set({ status: "cancelled" }).where(eq(subscriptions.id, id));
}

/**
 * Reads the subscription's real state from Razorpay and makes the account match. Every payment event
 * ends here, so it does not matter if events arrive twice, late or in the wrong order.
 */
export async function syncSubscription(id: string): Promise<string | null> {
  const db = await getDb();
  const [known] = await db.select().from(subscriptions).where(eq(subscriptions.id, id));
  if (!known) return null;
  const notes: [string, string, string?][] = [];
  const { status, replaced } = await db.transaction(async (tx) => {
    const [account] = known.accountId ? await tx.select().from(accounts).where(eq(accounts.id, known.accountId)).for("update") : [];
    const [row] = await tx.select().from(subscriptions).where(eq(subscriptions.id, id));
    // Read while holding the lock, so an older answer can't overwrite a newer one. Test payments end when live keys are set.
    const remote = known.test === testMode() ? await razorpay<Remote>(`/subscriptions/${id}`) : null;
    const status = remote?.status ?? "expired";
    const paidUntil = remote?.current_end ? new Date(remote.current_end * 1000) : row!.paidUntil;
    await tx.update(subscriptions).set({ status, paidUntil, payUrl: remote?.short_url ?? row!.payUrl }).where(eq(subscriptions.id, id));
    if (!account) return { status, replaced: LIVE.includes(status) ? [id] : [] };

    const paid = status === "active" && remote!.paid_count > 0;
    if (paid && account.subscriptionId !== id && !row!.cancelAtEnd) {
      const [current] = account.subscriptionId ? await tx.select().from(subscriptions).where(eq(subscriptions.id, account.subscriptionId)) : [];
      if (!current || !LIVE.includes(current.status) || current.createdAt < row!.createdAt) {
        await movePlan(tx, account.id, row!.planId, id);
        account.subscriptionId = id;
        notes.push([account.email, "Paid online, plan switched on", row!.planId]);
      }
    }
    const over = !LIVE.includes(status) && !["created", "authenticated"].includes(status);
    // Someone who cancelled keeps what they paid for, even if Razorpay closes the subscription early.
    const stillPaid = row!.cancelAtEnd && status === "cancelled" && remote && paidUntil && paidUntil > new Date();
    if (over && !stillPaid && account.subscriptionId === id) {
      await movePlan(tx, account.id, "free", null);
      account.subscriptionId = null;
      notes.push([account.email, status === "halted" ? "Monthly payment failed, moved to Free" : "Monthly payments ended, moved to Free"]);
    }
    if (account.subscriptionId !== id || !paid) return { status, replaced: [] };
    const others = await tx.select({ id: subscriptions.id }).from(subscriptions)
      .where(and(eq(subscriptions.accountId, account.id), ne(subscriptions.id, id), eq(subscriptions.test, testMode()), inArray(subscriptions.status, [...LIVE, "halted", "authenticated"])));
    return { status, replaced: others.map((o) => o.id) };
  });
  for (const note of notes) await audit(...note);
  // An older plan must not keep charging. If this fails the event fails too, and Razorpay sends it again.
  for (const old of replaced) await cancelNow(old);
  return status;
}

async function recordPayment(subscriptionId: string, payment: RemotePayment) {
  if (payment.status !== "captured" || payment.currency !== "INR") return;
  const db = await getDb();
  const [row] = await db
    .select({ accountId: subscriptions.accountId, email: accounts.email, planName: plans.name, test: subscriptions.test })
    .from(subscriptions).innerJoin(plans, eq(plans.id, subscriptions.planId)).leftJoin(accounts, eq(accounts.id, subscriptions.accountId))
    .where(eq(subscriptions.id, subscriptionId));
  if (!row) return;
  await db.insert(payments).values({ id: payment.id, subscriptionId, accountId: row.accountId, email: row.email ?? "(deleted account)", planName: row.planName, amountPaise: payment.amount, method: payment.method, test: row.test, paidAt: new Date(payment.created_at * 1000) }).onConflictDoNothing();
}

/** After the payment window closes: checks Razorpay's signature, then switches the plan on if the charge is through. */
export async function confirmCheckout(accountId: string, subscriptionId: string, paymentId: string, signature: string) {
  const row = await getSubscription(subscriptionId);
  if (row?.accountId !== accountId || !/^pay_\w{1,40}$/.test(paymentId) || !validHmac(`${paymentId}|${row.id}`, signature, setting("RAZORPAY_KEY_SECRET")))
    throw new PortalError("This payment could not be checked. If money was taken, contact us with your payment reference.");
  try {
    const status = await syncSubscription(row.id);
    if (status === "active") await recordPayment(row.id, await razorpay<RemotePayment>(`/payments/${paymentId}`)).catch(() => {});
    return status === "active";
  } catch {
    // The payment itself is fine. Razorpay's own event will switch the plan on.
    return false;
  }
}

/** Handles an event sent by Razorpay. False when the signature is wrong. */
export async function handleWebhook(raw: string, signature: string) {
  if (!billingReady() || !validHmac(raw, signature, setting("RAZORPAY_WEBHOOK_SECRET"))) return false;
  const event = JSON.parse(raw) as { event?: string; payload?: { subscription?: { entity?: { id?: string } }; payment?: { entity?: RemotePayment } } };
  const id = event.payload?.subscription?.entity?.id;
  // The Razorpay account may also serve other products, so unknown subscriptions are ignored.
  if (!event.event?.startsWith("subscription.") || !id || !(await getSubscription(id))) return true;
  const payment = event.payload?.payment?.entity;
  if (payment && event.event === "subscription.charged") await recordPayment(id, payment);
  await syncSubscription(id);
  return true;
}

/** Stops monthly payments. A paid month runs to its end; an unpaid one stops now. */
export async function stopPayments(accountId: string) {
  const [account] = await (await getDb()).select().from(accounts).where(eq(accounts.id, accountId));
  const row = await getSubscription(account?.subscriptionId ?? null);
  if (!row || row.cancelAtEnd) throw new PortalError("There are no monthly payments to stop.");
  const status = await syncSubscription(row.id);
  if (status !== "active") {
    if (status === "pending") await cancelNow(row.id);
    await syncSubscription(row.id);
    return null;
  }
  await razorpay(`/subscriptions/${row.id}/cancel`, { cancel_at_cycle_end: true });
  const [saved] = await (await getDb()).update(subscriptions).set({ cancelAtEnd: true }).where(eq(subscriptions.id, row.id)).returning();
  return saved!.paidUntil;
}

/** Before an account is deleted, so a deleted account is never charged again. */
export async function stopAllPayments(accountId: string) {
  const rows = await (await getDb()).select().from(subscriptions).where(and(eq(subscriptions.accountId, accountId), eq(subscriptions.test, testMode()), inArray(subscriptions.status, ["created", "authenticated", "halted", ...LIVE])));
  for (const row of rows) await cancelNow(row.id);
}

/** Checks again when a paid month has passed without news, in case an event was missed. */
export async function refreshOverdue(row: Subscription | null) {
  if (!row?.paidUntil || row.paidUntil.getTime() > Date.now() - 3_600_000) return;
  try {
    if ((await hit(`billing-check:${row.id}`, 1, 6 * 3600)).ok) await syncSubscription(row.id);
  } catch (error) {
    console.error("billing_check_error", error instanceof Error ? error.message : "unknown");
  }
}

export async function listPayments(accountId?: string, limit = 24) {
  return (await getDb()).select().from(payments).where(accountId ? eq(payments.accountId, accountId) : undefined).orderBy(desc(payments.paidAt)).limit(limit);
}
