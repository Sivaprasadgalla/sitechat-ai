import { authenticate, handle, ok } from "@/lib/api";
import { clientStatus } from "@/lib/clients";

export const GET = (request: Request) => handle(async () => ok(await clientStatus(await authenticate(request))));
