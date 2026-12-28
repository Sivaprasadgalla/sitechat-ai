import "server-only";
import { and, eq, gt, lt } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import { admins, auditLog, sessions } from "@/db/schema";
import { clientIp } from "./api";
import { hashPassword, randomToken, sha256, verifyPassword } from "./crypto";
import { hit } from "./limits";

const secure = () => process.env.APP_URL?.startsWith("https://") ?? false;
const cookieName = () => (secure() ? "__Host-sitechat" : "sitechat");
const SESSION_MS = 7 * 86_400_000;

export const currentAdmin = cache(async () => {
  const token = (await cookies()).get(cookieName())?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db
    .select({ id: admins.id, email: admins.email })
    .from(sessions)
    .innerJoin(admins, eq(admins.id, sessions.adminId))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date())));
  return row ?? null;
});

/** Every admin page and every admin action calls this first. */
export async function requireAdmin() {
  return (await currentAdmin()) ?? redirect("/admin/login");
}

let decoy: Promise<string> | undefined;

export async function signIn(email: string, password: string): Promise<string | null> {
  const ip = sha256(clientIp(await headers()));
  const limits = await Promise.all([hit(`login:${ip}:${sha256(email)}`, 5, 900), hit(`login-email:${sha256(email)}`, 50, 900)]);
  if (limits.some((l) => !l.ok)) return "Too many attempts. Wait 15 minutes and try again.";
  const db = await getDb();
  const [admin] = await db.select().from(admins).where(eq(admins.email, email));
  // Hash either way, so timing does not reveal which emails exist.
  decoy ??= hashPassword(randomToken());
  const valid = await verifyPassword(password, admin?.passwordHash ?? (await decoy));
  if (!admin || !valid) return "The email or password is wrong.";
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_MS);
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.insert(sessions).values({ tokenHash: sha256(token), adminId: admin.id, expiresAt });
  (await cookies()).set(cookieName(), token, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", expires: expiresAt });
  await audit(admin.email, "Signed in");
  return null;
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(cookieName())?.value;
  if (token) await (await getDb()).delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  jar.set(cookieName(), "", { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", maxAge: 0 });
}

export async function audit(adminEmail: string, action: string, target?: string) {
  await (await getDb()).insert(auditLog).values({ adminEmail, action, target });
}
