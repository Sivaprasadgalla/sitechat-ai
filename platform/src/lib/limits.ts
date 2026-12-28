import { and, eq, gt, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { rateLimits, usageDaily, usageMonthly } from "@/db/schema";

/** Days and months follow this time zone, for limits and charts alike. */
export const timeZone = () => process.env.APP_TIMEZONE?.trim() || "Asia/Kolkata";
export const dayKey = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: timeZone(), dateStyle: "short" }).format(now);
export const monthKey = (now = new Date()) => dayKey(now).slice(0, 7);

/** Counts one hit in a fixed window. Atomic, so it holds across server instances. */
export async function hit(name: string, limit: number, windowSeconds: number) {
  const db = await getDb();
  const window = Math.floor(Date.now() / 1000 / windowSeconds);
  const resetAt = (window + 1) * windowSeconds;
  const [row] = await db
    .insert(rateLimits)
    .values({ bucket: `${name}:${window}`, count: 1, expiresAt: new Date(resetAt * 1000) })
    .onConflictDoUpdate({ target: rateLimits.bucket, set: { count: sql`${rateLimits.count} + 1` } })
    .returning({ count: rateLimits.count });
  if (Math.random() < 0.02) await db.delete(rateLimits).where(lt(rateLimits.expiresAt, new Date()));
  return { ok: (row?.count ?? 1) <= limit, retryAfter: Math.max(1, resetAt - Math.floor(Date.now() / 1000)) };
}

/** True only the first time an id is seen. */
export async function useOnce(id: string, ttlSeconds: number) {
  const db = await getDb();
  const rows = await db
    .insert(rateLimits)
    .values({ bucket: `once:${id}`, count: 1, expiresAt: new Date(Date.now() + ttlSeconds * 1000) })
    .onConflictDoNothing()
    .returning({ bucket: rateLimits.bucket });
  return rows.length === 1;
}

/** Takes one question from the month's allowance. False when none is left. */
export async function takeQuestion(clientId: string, monthlyLimit: number) {
  if (monthlyLimit < 1) return false;
  const db = await getDb();
  const rows = await db
    .insert(usageMonthly)
    .values({ clientId, month: monthKey(), questions: 1 })
    .onConflictDoUpdate({
      target: [usageMonthly.clientId, usageMonthly.month],
      set: { questions: sql`${usageMonthly.questions} + 1` },
      setWhere: lt(usageMonthly.questions, monthlyLimit),
    })
    .returning({ questions: usageMonthly.questions });
  return rows.length === 1;
}

/** Gives a question back when the AI could not be reached. */
export async function returnQuestion(clientId: string) {
  const db = await getDb();
  await db
    .update(usageMonthly)
    .set({ questions: sql`${usageMonthly.questions} - 1` })
    .where(and(eq(usageMonthly.clientId, clientId), eq(usageMonthly.month, monthKey()), gt(usageMonthly.questions, 0)));
}

export async function questionsThisMonth(clientId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ questions: usageMonthly.questions })
    .from(usageMonthly)
    .where(and(eq(usageMonthly.clientId, clientId), eq(usageMonthly.month, monthKey())));
  return row?.questions ?? 0;
}

type Totals = Partial<Record<"questions" | "answered" | "errors" | "aiCalls" | "inputTokens" | "outputTokens", number>>;

export async function recordUsage(clientId: string, totals: Totals) {
  const db = await getDb();
  const value = {
    questions: totals.questions ?? 0,
    answered: totals.answered ?? 0,
    errors: totals.errors ?? 0,
    aiCalls: totals.aiCalls ?? 0,
    inputTokens: totals.inputTokens ?? 0,
    outputTokens: totals.outputTokens ?? 0,
  };
  await db
    .insert(usageDaily)
    .values({ clientId, day: dayKey(), ...value })
    .onConflictDoUpdate({
      target: [usageDaily.clientId, usageDaily.day],
      set: {
        questions: sql`${usageDaily.questions} + ${value.questions}`,
        answered: sql`${usageDaily.answered} + ${value.answered}`,
        errors: sql`${usageDaily.errors} + ${value.errors}`,
        aiCalls: sql`${usageDaily.aiCalls} + ${value.aiCalls}`,
        inputTokens: sql`${usageDaily.inputTokens} + ${value.inputTokens}`,
        outputTokens: sql`${usageDaily.outputTokens} + ${value.outputTokens}`,
      },
    });
}
