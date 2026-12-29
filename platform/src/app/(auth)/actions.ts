"use server";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { accounts } from "@/db/schema";
import { requireAccount, signInAccount, signOutAccount, startSession, visitorIp } from "@/lib/account-auth";
import { PortalError, createAccount, issueToken, passwordProblem, requestPlan, resetPassword } from "@/lib/accounts";
import { audit } from "@/lib/auth";
import { canPayOnline } from "@/lib/billing";
import { emailReady, sendResetLink, sendVerifyLink } from "@/lib/email";
import { hit } from "@/lib/limits";
import { getPlan } from "@/lib/plans";

export type AuthState = { error?: string; fields?: Record<string, string>; done?: string };

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const emailOf = (form: FormData) => text(form, "email").toLowerCase().slice(0, 200);

export async function register(_: AuthState, form: FormData): Promise<AuthState> {
  const input = { name: text(form, "name"), email: emailOf(form), password: String(form.get("password") ?? "") };
  const fields: Record<string, string> = {};
  if (!input.name || input.name.length > 120) fields.name = "Enter your name or business name.";
  if (!z.email().safeParse(input.email).success) fields.email = "Enter an email address like name@example.com.";
  const weak = passwordProblem(input.password);
  if (weak) fields.password = weak;
  if (Object.keys(fields).length) return { fields };
  // Real people never see or fill this box.
  if (text(form, "company_website")) return { error: "Something went wrong. Try again." };
  const limits = await Promise.all([hit(`register:${await visitorIp()}`, 5, 3600), hit("register-all", 200, 86_400)]);
  if (limits.some((l) => !l.ok)) return { error: "Too many sign-ups right now. Try again in an hour." };
  const wanted = await getPlan(text(form, "plan"));
  const buy = Boolean(wanted?.visible && wanted.priceInr && (await canPayOnline()));
  try {
    const account = await createAccount(input);
    await audit(account.email, "Signed up");
    if (!buy && wanted?.visible && wanted.id !== account.planId) await requestPlan(account.id, wanted.id);
    if (emailReady()) await sendVerifyLink(account.email, await issueToken(account.id, "verify"));
    await startSession(account.id);
  } catch (error) {
    if (error instanceof PortalError) return error.field ? { fields: { [error.field]: error.message } } : { error: error.message };
    throw error;
  }
  redirect(buy ? `/portal/checkout?plan=${wanted!.id}` : "/portal");
}

export async function login(_: AuthState, form: FormData): Promise<AuthState> {
  const error = await signInAccount(emailOf(form), String(form.get("password") ?? "").slice(0, 200));
  if (error) return { error };
  redirect("/portal");
}

export async function logout() {
  await signOutAccount();
  redirect("/login");
}

export async function forgot(_: AuthState, form: FormData): Promise<AuthState> {
  const email = emailOf(form);
  if (!z.email().safeParse(email).success) return { fields: { email: "Enter an email address like name@example.com." } };
  if (!emailReady()) return { error: "Reset emails are not switched on yet. Contact us for a reset link." };
  const limits = await Promise.all([hit(`forgot:${await visitorIp()}`, 5, 3600), hit(`forgot-email:${email}`, 3, 3600)]);
  if (limits.every((l) => l.ok)) {
    const [account] = await (await getDb()).select().from(accounts).where(eq(accounts.email, email));
    if (account?.active) await sendResetLink(account.email, await issueToken(account.id, "reset"));
  }
  // The same reply either way, so this page does not reveal who has an account.
  return { done: `If ${email} has an account, a reset link is on its way. It works for one hour.` };
}

export async function reset(token: string, _: AuthState, form: FormData): Promise<AuthState> {
  const password = String(form.get("password") ?? "");
  const weak = passwordProblem(password);
  if (weak) return { fields: { password: weak } };
  if (!(await hit(`reset:${await visitorIp()}`, 10, 3600)).ok) return { error: "Too many attempts. Try again in an hour." };
  if (!(await resetPassword(token, password))) return { error: "This link has expired or was already used. Ask for a new one." };
  redirect("/login?changed=1");
}

export async function resendVerification(_: AuthState): Promise<AuthState> {
  const account = await requireAccount();
  if (account.emailVerifiedAt) return { done: "Your email address is already confirmed." };
  if (!(await hit(`verify:${account.id}`, 3, 3600)).ok) return { error: "We sent several links already. Check your spam folder, or try again in an hour." };
  const sent = await sendVerifyLink(account.email, await issueToken(account.id, "verify"));
  return sent ? { done: `A new link is on its way to ${account.email}.` } : { error: "The email could not be sent. Try again later." };
}
