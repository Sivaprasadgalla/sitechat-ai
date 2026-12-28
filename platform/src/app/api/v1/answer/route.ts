import { ApiError, authenticate, handle, metered, ok, readJson } from "@/lib/api";
import { answerInput, writeAnswer } from "@/lib/chat";
import { readTurn } from "@/lib/crypto";
import { recordUsage, useOnce } from "@/lib/limits";

export const maxDuration = 30;

export const POST = (request: Request) =>
  handle(async () => {
    const client = await authenticate(request);
    const input = await readJson(request, answerInput);
    const turn = readTurn(input.turn, client.id);
    if (!turn || !(await useOnce(turn, 180))) throw new ApiError(409, "invalid_turn", "Ask the question again.");
    const result = await metered(client.id, () => writeAnswer(client, input));
    if (result.data.answered) await recordUsage(client.id, { answered: 1 });
    return ok(result.data);
  });
