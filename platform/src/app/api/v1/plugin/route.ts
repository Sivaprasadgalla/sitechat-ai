import release from "@/plugin-release.json";
import { authenticate, handle, ok } from "@/lib/api";
import { createDownload } from "@/lib/crypto";

/** Update information for the WordPress plugin, with a download link made for this licence. */
export const GET = (request: Request) =>
  handle(async () => {
    const client = await authenticate(request);
    const origin = process.env.APP_URL?.replace(/\/$/, "") || new URL(request.url).origin;
    return ok({ ...release, package: `${origin}/downloads/sitechat-ai.zip?pass=${createDownload(client.id)}` });
  });
