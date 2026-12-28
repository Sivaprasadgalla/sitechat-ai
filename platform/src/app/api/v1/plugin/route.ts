import release from "@/plugin-release.json";
import { handle, ok } from "@/lib/api";

/** Update information for the WordPress plugin. The ZIP holds no secrets. */
export const GET = (request: Request) =>
  handle(async () => {
    const origin = process.env.APP_URL?.replace(/\/$/, "") || new URL(request.url).origin;
    return ok({ ...release, package: `${origin}/downloads/sitechat-ai.zip` });
  });
