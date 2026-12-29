import { eq } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/db";
import { accounts, clients, plans, subscriptions, type Client } from "@/db/schema";
import { refreshOverdue } from "./billing";
import { sha256 } from "./crypto";
import { normalizeDomain } from "./domains";
import { AiError } from "./gemini";
import { hit, recordUsage } from "./limits";

const MAX_BODY_BYTES = 64_000;

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly retryAfter?: number) {
    super(message);
  }
}

export const clientIp = (headers: Headers) => headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

/** Finds the client for a licence key and checks that it may be used from this site. */
export async function authenticate(request: Request): Promise<Client & { free: boolean }> {
  const key = request.headers.get("authorization")?.match(/^Bearer (sc_[\w-]{20,100})$/)?.[1];
  const db = await getDb();
  const [row] = key
    ? await db
        .select({ client: clients, accountActive: accounts.active, price: plans.priceInr, paying: subscriptions })
        .from(clients)
        .leftJoin(accounts, eq(accounts.id, clients.accountId))
        .leftJoin(plans, eq(plans.id, accounts.planId))
        .leftJoin(subscriptions, eq(subscriptions.id, accounts.subscriptionId))
        .where(eq(clients.licenseHash, sha256(key)))
    : [];
  if (!row) {
    const guard = await hit(`bad-key:${sha256(clientIp(request.headers))}`, 60, 60);
    if (!guard.ok) throw new ApiError(429, "rate_limited", "Too many attempts. Try again shortly.", guard.retryAfter);
    throw new ApiError(401, "invalid_license", "This licence key is not valid.");
  }
  const { client } = row;
  if (!client.active || row.accountActive === false) throw new ApiError(403, "suspended", "This licence is suspended.");
  if (client.expiresAt && client.expiresAt < new Date()) throw new ApiError(403, "expired", "This licence has expired.");
  const domain = normalizeDomain(request.headers.get("x-sitechat-site") ?? "");
  if (!domain || !client.domains.includes(domain))
    throw new ApiError(403, "domain_mismatch", `This licence is not registered for ${domain ?? "this site"}.`);
  await refreshOverdue(row.paying);
  return { ...client, free: row.price === 0 };
}

export async function readJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) throw new ApiError(413, "too_large", "The request is too large.");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ApiError(400, "invalid_request", "The request is not valid JSON.");
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new ApiError(400, "invalid_request", "The request has missing or invalid fields.");
  return parsed.data;
}

export const ok = (body: unknown) => Response.json(body, { headers: { "cache-control": "no-store" } });

export async function handle(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    let known: ApiError;
    if (error instanceof ApiError) known = error;
    else if (error instanceof AiError) {
      const status = error.code === "ai_busy" || error.code === "ai_daily_limit" ? 429 : 503;
      known = new ApiError(status, error.code, error.message);
    } else {
      console.error("api_error", error instanceof Error ? error.message : "unknown");
      known = new ApiError(500, "server_error", "Something went wrong.");
    }
    const headers: Record<string, string> = { "cache-control": "no-store" };
    if (known.retryAfter) headers["retry-after"] = String(known.retryAfter);
    return Response.json({ error: { code: known.code, message: known.message } }, { status: known.status, headers });
  }
}

/** Runs an AI step and records its cost, including failed attempts. */
export async function metered<T extends { calls: number; inputTokens: number; outputTokens: number }>(
  clientId: string,
  run: () => Promise<T>,
): Promise<T> {
  try {
    const result = await run();
    await recordUsage(clientId, { aiCalls: result.calls, inputTokens: result.inputTokens, outputTokens: result.outputTokens });
    return result;
  } catch (error) {
    await recordUsage(clientId, { errors: 1, aiCalls: error instanceof AiError ? error.calls : 0 });
    throw error;
  }
}
