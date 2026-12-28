"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { accountSessions, accounts } from "@/db/schema";
import { requireAccount, signOutAccount } from "@/lib/account-auth";
import { PortalError, addSite, passwordProblem, removeSite, replaceSiteKey, requestPlan, updateSite } from "@/lib/accounts";
import { audit } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { hit } from "@/lib/limits";

export type PortalState = { error?: string; fields?: Record<string, string>; done?: string; key?: { key: string; id: string } };

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** Turns an expected problem into a message beside the right box. */
async function attempt(run: () => Promise<PortalState>): Promise<PortalState> {
  try {
    const result = await run();
    revalidatePath("/portal", "layout");
    return result;
  } catch (error) {
    if (error instanceof PortalError) return error.field ? { fields: { [error.field]: error.message } } : { error: error.message };
    throw error;
  }
}

function siteInput(form: FormData) {
  const input = { name: text(form, "name"), domains: text(form, "domains").slice(0, 500) };
  if (!input.name || input.name.length > 120) throw new PortalError("Enter a name for this website.", "name");
  return input;
}

export async function addWebsite(_: PortalState, form: FormData): Promise<PortalState> {
  const account = await requireAccount();
  return attempt(async () => {
    const input = siteInput(form);
    if (!(await hit(`add-site:${account.id}`, 20, 86_400)).ok) throw new PortalError("Too many changes today. Try again tomorrow.");
    const key = await addSite(account.id, input);
    await audit(account.email, "Added website in portal", input.name);
    return { key };
  });
}

export async function editWebsite(id: string, _: PortalState, form: FormData): Promise<PortalState> {
  const account = await requireAccount();
  return attempt(async () => {
    const input = siteInput(form);
    await updateSite(account.id, id, input);
    await audit(account.email, "Edited website in portal", input.name);
    return { done: "Changes saved." };
  });
}

export async function newKey(id: string, _: PortalState): Promise<PortalState> {
  const account = await requireAccount();
  return attempt(async () => {
    const key = await replaceSiteKey(account.id, id);
    await audit(account.email, "Replaced licence key in portal");
    return { key };
  });
}

export async function removeWebsite(id: string): Promise<void> {
  const account = await requireAccount();
  if (!(await removeSite(account.id, id))) return;
  await audit(account.email, "Removed website in portal");
  revalidatePath("/portal", "layout");
  redirect("/portal?removed=1");
}

export async function choosePlan(planId: string | null, _: PortalState): Promise<PortalState> {
  const account = await requireAccount();
  return attempt(async () => {
    if (planId === account.planId) throw new PortalError("You are already on this plan.");
    await requestPlan(account.id, planId);
    await audit(account.email, planId ? "Asked for a plan" : "Cancelled plan request", planId ?? undefined);
    return { done: planId ? "Request sent." : "Request cancelled." };
  });
}

async function checkPassword(accountId: string, password: string) {
  if (!(await hit(`account-password:${accountId}`, 10, 900)).ok) throw new PortalError("Too many attempts. Wait 15 minutes and try again.");
  const [row] = await (await getDb()).select({ hash: accounts.passwordHash }).from(accounts).where(eq(accounts.id, accountId));
  if (!row || !(await verifyPassword(password, row.hash))) throw new PortalError("This is not your current password.", "current");
}

export async function changePassword(_: PortalState, form: FormData): Promise<PortalState> {
  const account = await requireAccount();
  const result = await attempt(async () => {
    await checkPassword(account.id, String(form.get("current") ?? "").slice(0, 200));
    const next = String(form.get("next") ?? "");
    const weak = passwordProblem(next);
    if (weak) throw new PortalError(weak, "next");
    const db = await getDb();
    await db.update(accounts).set({ passwordHash: await hashPassword(next) }).where(eq(accounts.id, account.id));
    await db.delete(accountSessions).where(eq(accountSessions.accountId, account.id));
    return { done: "ok" };
  });
  if (result.done) redirect("/login?changed=1");
  return result;
}

export async function deleteAccount(_: PortalState, form: FormData): Promise<PortalState> {
  const account = await requireAccount();
  const result = await attempt(async () => {
    await checkPassword(account.id, String(form.get("current") ?? "").slice(0, 200));
    await signOutAccount();
    await (await getDb()).delete(accounts).where(eq(accounts.id, account.id));
    await audit("(deleted account)", "Deleted their account in portal");
    return { done: "ok" };
  });
  if (result.done) redirect("/login?deleted=1");
  return result;
}
