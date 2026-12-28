import "server-only";
import { and, eq, gt, lt } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import { accountSessions, accounts, plans } from "@/db/schema";
import { clientIp } from "./api";
import { hashPassword, randomToken, sha256, verifyPassword } from "./crypto";
import { hit } from "./limits";

const secure = () => process.env.APP_URL?.startsWith("https://") ?? false;
const cookieName = () => (secure() ? "__Host-sitechat-account" : "sitechat-account");
const SESSION_MS = 30 * 86_400_000;

export const visitorIp = async () => sha256(clientIp(await headers()));

export const currentAccount = cache(async () => {
  const token = (await cookies()).get(cookieName())?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db
    .select({ account: accounts, plan: plans })
    .from(accountSessions)
    .innerJoin(accounts, eq(accounts.id, accountSessions.accountId))
    .innerJoin(plans, eq(plans.id, accounts.planId))
    .where(and(eq(accountSessions.tokenHash, sha256(token)), gt(accountSessions.expiresAt, new Date()), eq(accounts.active, true)));
  if (!row) return null;
  const { passwordHash: _hidden, ...account } = row.account;
  return { ...account, plan: row.plan };
});

/** Every portal page and every portal action calls this first. */
export async function requireAccount() {
  return (await currentAccount()) ?? redirect("/login");
}

export async function startSession(accountId: string) {
  const db = await getDb();
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_MS);
  await db.delete(accountSessions).where(lt(accountSessions.expiresAt, new Date()));
  await db.insert(accountSessions).values({ tokenHash: sha256(token), accountId, expiresAt });
  (await cookies()).set(cookieName(), token, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", expires: expiresAt });
}

let decoy: Promise<string> | undefined;

export async function signInAccount(email: string, password: string): Promise<string | null> {
  const ip = await visitorIp();
  const limits = await Promise.all([hit(`account-login:${ip}:${sha256(email)}`, 6, 900), hit(`account-login-email:${sha256(email)}`, 50, 900)]);
  if (limits.some((l) => !l.ok)) return "Too many attempts. Wait 15 minutes and try again.";
  const [account] = await (await getDb()).select().from(accounts).where(eq(accounts.email, email));
  // Hash either way, so timing does not reveal which emails exist.
  decoy ??= hashPassword(randomToken());
  const valid = await verifyPassword(password, account?.passwordHash ?? (await decoy));
  if (!account || !valid) return "The email or password is wrong.";
  if (!account.active) return "This account is paused. Contact us to turn it back on.";
  await startSession(account.id);
  return null;
}

export async function signOutAccount() {
  const jar = await cookies();
  const token = jar.get(cookieName())?.value;
  if (token) await (await getDb()).delete(accountSessions).where(eq(accountSessions.tokenHash, sha256(token)));
  jar.set(cookieName(), "", { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", maxAge: 0 });
}
