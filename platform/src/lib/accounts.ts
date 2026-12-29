import { and, arrayOverlaps, asc, eq, gt, inArray, isNotNull, isNull, lt, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { accountSessions, accountTokens, accounts, clients, plans, subscriptions, usageDaily, type Account, type Plan } from "@/db/schema";
import { newLicense } from "./clients";
import { hashPassword, randomToken, sha256 } from "./crypto";
import { parseDomains } from "./domains";
import { emailReady } from "./email";

export const MAX_DOMAINS = 3;
export const PASSWORD_MIN = 10;

/** Something the person can fix. The message is shown to them. */
export class PortalError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
  }
}

export const passwordProblem = (password: string) =>
  password.length < PASSWORD_MIN || password.length > 200 ? `Use ${PASSWORD_MIN} to 200 characters.` : null;

export async function createAccount(input: { name: string; email: string; password: string }): Promise<Account> {
  const db = await getDb();
  const passwordHash = await hashPassword(input.password);
  const [account] = await db.insert(accounts).values({ name: input.name, email: input.email, passwordHash }).onConflictDoNothing().returning();
  if (!account) throw new PortalError("There is already an account with this email. Sign in instead.", "email");
  return account;
}

export async function getAccount(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await (await getDb()).select({ account: accounts, plan: plans }).from(accounts).innerJoin(plans, eq(plans.id, accounts.planId)).where(eq(accounts.id, id));
  return row ? { ...row.account, plan: row.plan } : null;
}

export async function listSites(accountId: string) {
  return (await getDb()).select().from(clients).where(and(eq(clients.accountId, accountId), isNull(clients.removedAt))).orderBy(asc(clients.createdAt));
}

/** One website, only if it belongs to this account. */
export async function getSite(accountId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [site] = await (await getDb())
    .select().from(clients)
    .where(and(eq(clients.id, id), eq(clients.accountId, accountId), isNull(clients.removedAt)));
  return site ?? null;
}

const isLocal = (domain: string) => domain === "localhost" || /\.(localhost|local|test)$/.test(domain);

async function checkDomains(tx: Pick<Awaited<ReturnType<typeof getDb>>, "select">, input: string, siteId?: string) {
  const { domains, invalid } = parseDomains(input);
  if (invalid.length) throw new PortalError(`This is not a website address: ${invalid.join(", ")}`, "domains");
  if (!domains.length) throw new PortalError("Enter your website address, for example example.com.", "domains");
  if (domains.length > MAX_DOMAINS) throw new PortalError(`Use up to ${MAX_DOMAINS} addresses for one website.`, "domains");
  const real = domains.filter((d) => !isLocal(d));
  if (real.length) {
    const taken = await tx
      .select({ id: clients.id }).from(clients)
      .where(and(arrayOverlaps(clients.domains, real), isNull(clients.removedAt), siteId ? ne(clients.id, siteId) : undefined))
      .limit(1);
    if (taken.length) throw new PortalError("This address already has a licence key. If the website is yours, contact us.", "domains");
  }
  return domains;
}

/** Adds a website within the plan's limit and returns its licence key, which is not stored. */
export async function addSite(accountId: string, input: { name: string; domains: string }) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    // Locks the account, so two requests at once can't pass the website limit.
    const [account] = await tx.select().from(accounts).where(eq(accounts.id, accountId)).for("update");
    if (!account?.active) throw new PortalError("This account is paused. Contact us to turn it back on.");
    if (emailReady() && !account.emailVerifiedAt) throw new PortalError("Confirm your email address first. We sent you a link.");
    const [plan] = await tx.select().from(plans).where(eq(plans.id, account.planId));
    const mine = await tx.select({ id: clients.id, removedAt: clients.removedAt }).from(clients).where(eq(clients.accountId, accountId));
    const used = mine.filter((s) => !s.removedAt).length;
    if (!plan || used >= plan.maxSites)
      throw new PortalError(`Your ${plan?.name ?? ""} plan covers ${plan?.maxSites === 1 ? "one website" : `${plan?.maxSites ?? 0} websites`}. Choose a bigger plan to add another.`);
    const domains = await checkDomains(tx, input.domains);
    const { key, ...license } = newLicense();
    const values = {
      ...license, accountId, domains, name: input.name, contactEmail: account.email, active: true, removedAt: null,
      monthlyLimit: plan.monthlyQuestions, perMinuteLimit: plan.perMinuteLimit,
      siteUrl: null, siteName: null, wpVersion: null, pluginVersion: null, lastSeenAt: null, createdAt: new Date(),
    };
    // A removed website's place is used again, so removing and adding does not give a fresh monthly allowance.
    const spare = mine.find((s) => s.removedAt);
    if (spare) {
      await tx.delete(usageDaily).where(eq(usageDaily.clientId, spare.id));
      await tx.update(clients).set(values).where(eq(clients.id, spare.id));
      return { id: spare.id, key };
    }
    const [site] = await tx.insert(clients).values(values).returning({ id: clients.id });
    return { id: site!.id, key };
  });
}

export async function updateSite(accountId: string, id: string, input: { name: string; domains: string }) {
  if (!(await getSite(accountId, id))) throw new PortalError("This website is no longer in your account.");
  const db = await getDb();
  const domains = await checkDomains(db, input.domains, id);
  await db.update(clients).set({ name: input.name, domains }).where(eq(clients.id, id));
}

export async function replaceSiteKey(accountId: string, id: string) {
  if (!(await getSite(accountId, id))) throw new PortalError("This website is no longer in your account.");
  const { key, ...license } = newLicense();
  await (await getDb()).update(clients).set(license).where(eq(clients.id, id));
  return { id, key };
}

export async function removeSite(accountId: string, id: string) {
  // A website an admin has paused stays, or removing and adding it again would undo the pause.
  if (!(await getSite(accountId, id))?.active) return false;
  const { key: _unused, ...license } = newLicense();
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, accountId)).for("update");
    await tx
      .update(clients).set({ ...license, active: false, removedAt: new Date(), geminiKeyEncrypted: null })
      .where(and(eq(clients.id, id), eq(clients.accountId, accountId)));
    // A website that was over the plan's limit may fit now.
    const [plan] = await tx.select({ plan: plans }).from(accounts).innerJoin(plans, eq(plans.id, accounts.planId)).where(eq(accounts.id, accountId));
    if (plan) await setLimits(tx, accountId, plan.plan);
  });
  return true;
}

type Tx = Parameters<Parameters<Awaited<ReturnType<typeof getDb>>["transaction"]>[0]>[0];
export const LIVE = ["active", "pending"];

/** Gives websites the plan's limits. The oldest come first; any beyond the plan's number get no questions. */
async function setLimits(tx: Tx, accountId: string, plan: Plan) {
  const sites = await tx.select({ id: clients.id }).from(clients).where(and(eq(clients.accountId, accountId), isNull(clients.removedAt))).orderBy(asc(clients.createdAt), asc(clients.id));
  const [covered, over] = [sites.slice(0, plan.maxSites), sites.slice(plan.maxSites)].map((list) => list.map((s) => s.id));
  if (covered!.length) await tx.update(clients).set({ monthlyLimit: plan.monthlyQuestions, perMinuteLimit: plan.perMinuteLimit }).where(inArray(clients.id, covered!));
  if (over!.length) await tx.update(clients).set({ monthlyLimit: 0 }).where(inArray(clients.id, over!));
}

/** Puts an account on a plan inside a transaction that already holds its lock. */
export async function movePlan(tx: Tx, accountId: string, planId: string, subscriptionId: string | null) {
  const [plan] = await tx.select().from(plans).where(eq(plans.id, planId));
  if (!plan) throw new PortalError("This plan no longer exists.");
  await tx.update(accounts).set({ planId, subscriptionId, requestedPlanId: null, requestedAt: null }).where(eq(accounts.id, accountId));
  await setLimits(tx, accountId, plan);
}

/** An admin moves an account to a plan, for example after a bank transfer. */
export async function applyPlan(accountId: string, planId: string) {
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [account] = await tx.select().from(accounts).where(eq(accounts.id, accountId)).for("update");
    const [plan] = await tx.select().from(plans).where(eq(plans.id, planId));
    if (!plan) throw new PortalError("This plan no longer exists.");
    const [paying] = account?.subscriptionId ? await tx.select().from(subscriptions).where(eq(subscriptions.id, account.subscriptionId)) : [];
    if (paying && !paying.cancelAtEnd && LIVE.includes(paying.status)) throw new PortalError("This account pays online every month. Stop its monthly payments first.");
    const sites = await tx.select({ id: clients.id }).from(clients).where(and(eq(clients.accountId, accountId), isNull(clients.removedAt)));
    if (sites.length > plan.maxSites) throw new PortalError(`This account has ${sites.length} websites. The ${plan.name} plan covers ${plan.maxSites}.`);
    await movePlan(tx, accountId, planId, null);
  });
}

export async function requestPlan(accountId: string, planId: string | null) {
  const db = await getDb();
  if (planId) {
    const [plan] = await db.select().from(plans).where(and(eq(plans.id, planId), eq(plans.visible, true)));
    if (!plan) throw new PortalError("This plan is no longer offered.");
  }
  await db.update(accounts).set({ requestedPlanId: planId, requestedAt: planId ? new Date() : null }).where(eq(accounts.id, accountId));
}

const TTL = { verify: 3 * 86_400_000, reset: 3_600_000 };

/** Makes a single-use link token. An older one of the same kind stops working. */
export async function issueToken(accountId: string, kind: "verify" | "reset") {
  const db = await getDb();
  const token = randomToken();
  await db.delete(accountTokens).where(and(eq(accountTokens.accountId, accountId), eq(accountTokens.kind, kind)));
  await db.delete(accountTokens).where(lt(accountTokens.expiresAt, new Date()));
  await db.insert(accountTokens).values({ tokenHash: sha256(token), accountId, kind, expiresAt: new Date(Date.now() + TTL[kind]) });
  return token;
}

async function takeToken(token: string, kind: "verify" | "reset") {
  const [row] = await (await getDb())
    .delete(accountTokens)
    .where(and(eq(accountTokens.tokenHash, sha256(token)), eq(accountTokens.kind, kind), gt(accountTokens.expiresAt, new Date())))
    .returning({ accountId: accountTokens.accountId });
  return row?.accountId ?? null;
}

export async function verifyEmail(token: string) {
  const id = await takeToken(token, "verify");
  if (!id) return false;
  await (await getDb()).update(accounts).set({ emailVerifiedAt: new Date() }).where(eq(accounts.id, id));
  return true;
}

/** Sets a new password from a reset link and signs out every device. */
export async function resetPassword(token: string, password: string) {
  const passwordHash = await hashPassword(password);
  const id = await takeToken(token, "reset");
  if (!id) return false;
  const db = await getDb();
  await db.update(accounts).set({ passwordHash }).where(eq(accounts.id, id));
  await db.delete(accountSessions).where(eq(accountSessions.accountId, id));
  return true;
}

export async function listAccounts() {
  const db = await getDb();
  const [rows, sites] = await Promise.all([
    db.select({ account: accounts, plan: plans, paying: subscriptions }).from(accounts).innerJoin(plans, eq(plans.id, accounts.planId)).leftJoin(subscriptions, eq(subscriptions.id, accounts.subscriptionId)),
    db.select({ accountId: clients.accountId }).from(clients).where(and(isNotNull(clients.accountId), isNull(clients.removedAt))),
  ]);
  return rows
    .map(({ account, plan, paying }) => ({ ...account, plan, paying, sites: sites.filter((s) => s.accountId === account.id).length }))
    .sort((a, b) => Number(Boolean(b.requestedAt)) - Number(Boolean(a.requestedAt)) || b.createdAt.getTime() - a.createdAt.getTime());
}
