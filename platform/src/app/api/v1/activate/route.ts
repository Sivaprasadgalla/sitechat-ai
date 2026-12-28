import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { clients } from "@/db/schema";
import { authenticate, handle, ok, readJson } from "@/lib/api";
import { clientStatus } from "@/lib/clients";

const input = z.object({
  site_url: z.string().max(300).regex(/^https?:\/\//i),
  site_name: z.string().max(200).default(""),
  wp_version: z.string().max(20).default(""),
  plugin_version: z.string().max(20).default(""),
});

export const POST = (request: Request) =>
  handle(async () => {
    const client = await authenticate(request);
    const body = await readJson(request, input);
    const db = await getDb();
    await db
      .update(clients)
      .set({
        siteUrl: body.site_url,
        siteName: body.site_name,
        wpVersion: body.wp_version,
        pluginVersion: body.plugin_version,
        lastSeenAt: new Date(),
      })
      .where(eq(clients.id, client.id));
    return ok(await clientStatus(client));
  });
