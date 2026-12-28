import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { clients } from "@/db/schema";
import { ApiError, authenticate, handle, metered, ok, readJson } from "@/lib/api";
import { findSearchTerms, searchInput } from "@/lib/chat";
import { createTurn } from "@/lib/crypto";
import { hit, recordUsage, returnQuestion, takeQuestion } from "@/lib/limits";

export const maxDuration = 30;

export const POST = (request: Request) =>
  handle(async () => {
    const client = await authenticate(request);
    const input = await readJson(request, searchInput);
    const rate = await hit(`client:${client.id}`, client.perMinuteLimit, 60);
    if (!rate.ok) throw new ApiError(429, "rate_limited", "Too many questions at once.", rate.retryAfter);
    if (!(await takeQuestion(client.id, client.monthlyLimit)))
      throw new ApiError(429, "quota_exceeded", "This month's question limit is used up.");
    try {
      const result = await metered(client.id, () => findSearchTerms(client, input));
      await recordUsage(client.id, { questions: 1, answered: result.data.kind === "smalltalk" ? 1 : 0 });
      const db = await getDb();
      await db.update(clients).set({ lastSeenAt: new Date() }).where(eq(clients.id, client.id));
      return ok({ ...result.data, turn: createTurn(client.id) });
    } catch (error) {
      await returnQuestion(client.id);
      throw error;
    }
  });
