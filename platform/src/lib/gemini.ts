import { z } from "zod";
import type { Client } from "@/db/schema";
import { decrypt } from "./crypto";
import { hit } from "./limits";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const ATTEMPT_TIMEOUT_MS = 12_000;
const DEFAULT_MODELS = "gemini-3.1-flash-lite,gemini-3.5-flash-lite";

export type AiErrorCode = "ai_unavailable" | "ai_busy" | "ai_misconfigured" | "ai_blocked" | "ai_daily_limit";
export class AiError extends Error {
  constructor(readonly code: AiErrorCode, message: string, readonly calls = 0) {
    super(message);
  }
}

export function availableModels() {
  const models = (process.env.GEMINI_MODELS?.trim() || DEFAULT_MODELS).split(",").map((m) => m.trim());
  return models.filter((m) => /^[a-z0-9.-]+$/.test(m));
}

/** Daily calls allowed on the shared key, and the part of it that free accounts may use. */
export function dailyCaps() {
  const number = (value: string | undefined, fallback: number) => (value?.trim() && Number.isFinite(Number(value)) ? Number(value) : fallback);
  const total = number(process.env.DAILY_AI_REQUEST_LIMIT, 400);
  return { total, free: Math.min(total, number(process.env.FREE_DAILY_AI_REQUEST_LIMIT, Math.floor(total / 2))) };
}

const responseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string().optional() })).optional() }).optional(),
        finishReason: z.string().optional(),
      }),
    )
    .optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
  usageMetadata: z
    .object({
      promptTokenCount: z.number().optional(),
      candidatesTokenCount: z.number().optional(),
      thoughtsTokenCount: z.number().optional(),
    })
    .optional(),
});

type Request<T extends z.ZodType> = {
  client: Pick<Client, "model" | "geminiKeyEncrypted"> & { free?: boolean };
  system: string;
  prompt: string;
  schema: T;
  maxOutputTokens: number;
};

export type AiResult<T> = { data: T; calls: number; inputTokens: number; outputTokens: number; model: string };

/** One structured Gemini call. Moves to the next model when one is busy, missing or returns bad JSON. */
export async function generate<T extends z.ZodType>(request: Request<T>): Promise<AiResult<z.infer<T>>> {
  const ownKey = request.client.geminiKeyEncrypted;
  let key: string;
  try {
    key = ownKey ? decrypt(ownKey) : (process.env.GEMINI_API_KEY?.trim() ?? "");
  } catch {
    throw new AiError("ai_misconfigured", "The stored Gemini key could not be read. Save it again.");
  }
  if (!key) throw new AiError("ai_misconfigured", "No Gemini key is configured.");

  const all = availableModels();
  const first = request.client.model && all.includes(request.client.model) ? request.client.model : all[0];
  const models = [first, ...all.filter((m) => m !== first)].filter((m): m is string => Boolean(m)).slice(0, 2);
  const { $schema: _drop, ...jsonSchema } = z.toJSONSchema(request.schema) as Record<string, unknown>;

  let calls = 0;
  let busy = false;
  for (const model of models) {
    if (!ownKey) {
      const { total, free } = dailyCaps();
      // Free sign-ups have their own smaller pool, so they can't use up what paying clients need.
      if ((request.client.free && !(await hit("free-ai", free, 86_400)).ok) || !(await hit("shared-ai", total, 86_400)).ok)
        throw new AiError("ai_daily_limit", "The shared daily AI limit is used up.", calls);
    }
    calls++;
    let response: Response;
    let body: unknown;
    try {
      response = await fetch(`${ENDPOINT}/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: request.system }] },
          contents: [{ role: "user", parts: [{ text: request.prompt }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: request.maxOutputTokens,
            responseMimeType: "application/json",
            responseJsonSchema: jsonSchema,
            thinkingConfig: { thinkingLevel: "minimal" },
          },
        }),
        signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
        cache: "no-store",
      });
      body = await response.json().catch(() => null);
    } catch {
      continue; // network failure or timeout
    }

    if (!response.ok) {
      const reason = JSON.stringify(body ?? "").slice(0, 2000);
      console.error("gemini_error", { model, status: response.status });
      if (response.status === 401 || response.status === 403 || /API_KEY_INVALID|API key not valid/i.test(reason))
        throw new AiError("ai_misconfigured", "Google rejected the Gemini key.", calls);
      busy ||= response.status === 429;
      continue;
    }

    const parsed = responseSchema.safeParse(body);
    if (!parsed.success) continue;
    const candidate = parsed.data.candidates?.[0];
    if (parsed.data.promptFeedback?.blockReason || ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST"].includes(candidate?.finishReason ?? ""))
      throw new AiError("ai_blocked", "The model declined this message.", calls);
    const text = candidate?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      continue;
    }
    const data = request.schema.safeParse(json);
    if (!data.success) continue;
    const usage = parsed.data.usageMetadata;
    return {
      data: data.data,
      calls,
      model,
      inputTokens: usage?.promptTokenCount ?? 0,
      outputTokens: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
    };
  }
  throw new AiError(busy ? "ai_busy" : "ai_unavailable", "The AI service did not answer.", calls);
}
