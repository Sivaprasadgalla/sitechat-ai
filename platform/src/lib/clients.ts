import { and, asc, desc, eq, gte, isNull, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import { clients, usageDaily, usageMonthly, type Client } from "@/db/schema";
import { randomToken, sha256 } from "./crypto";
import { dayKey, monthKey, questionsThisMonth } from "./limits";

export function newLicense() {
  const key = `sc_${randomToken(30)}`;
  return { key, licenseHash: sha256(key), licenseHint: key.slice(-4) };
}

/** What the plugin is allowed to know about its own licence. */
export async function clientStatus(client: Client) {
  return {
    client: client.name,
    monthly_limit: client.monthlyLimit,
    used_this_month: await questionsThisMonth(client.id),
    month: monthKey(),
    expires_at: client.expiresAt?.toISOString() ?? null,
  };
}

export type ClientState = "active" | "suspended" | "expired" | "waiting";
export function clientState(client: Pick<Client, "active" | "expiresAt" | "lastSeenAt">): ClientState {
  if (!client.active) return "suspended";
  if (client.expiresAt && client.expiresAt < new Date()) return "expired";
  return client.lastSeenAt ? "active" : "waiting";
}

export async function listClients() {
  const db = await getDb();
  const rows = await db
    .select({ client: clients, used: sql<number>`coalesce(${usageMonthly.questions}, 0)`.mapWith(Number) })
    .from(clients)
    .leftJoin(usageMonthly, and(eq(usageMonthly.clientId, clients.id), eq(usageMonthly.month, monthKey())))
    .where(isNull(clients.removedAt))
    .orderBy(asc(clients.name));
  return rows.map(({ client, used }) => ({ ...client, used, state: clientState(client) }));
}

export async function getClient(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const [client] = await db.select().from(clients).where(eq(clients.id, id));
  return client ?? null;
}

const sum = (column: PgColumn) => sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number);

/** One entry per day for the last `days` days, with empty days filled in. */
export async function dailyUsage(days = 30, clientId?: string) {
  const db = await getDb();
  const start = dayKey(new Date(Date.now() - (days - 1) * 86_400_000));
  const rows = await db
    .select({
      day: usageDaily.day,
      questions: sum(usageDaily.questions),
      answered: sum(usageDaily.answered),
      errors: sum(usageDaily.errors),
      inputTokens: sum(usageDaily.inputTokens),
      outputTokens: sum(usageDaily.outputTokens),
    })
    .from(usageDaily)
    .where(and(gte(usageDaily.day, start), clientId ? eq(usageDaily.clientId, clientId) : undefined))
    .groupBy(usageDaily.day)
    .orderBy(desc(usageDaily.day));
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return Array.from({ length: days }, (_, i) => {
    const day = dayKey(new Date(Date.now() - (days - 1 - i) * 86_400_000));
    return byDay.get(day) ?? { day, questions: 0, answered: 0, errors: 0, inputTokens: 0, outputTokens: 0 };
  });
}
export type DailyUsage = Awaited<ReturnType<typeof dailyUsage>>;
