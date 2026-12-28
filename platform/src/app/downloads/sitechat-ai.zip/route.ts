import { readFile } from "node:fs/promises";
import path from "node:path";
import { currentAccount } from "@/lib/account-auth";
import { validDownload } from "@/lib/crypto";

/** The plugin file. Only for people signed in to the client portal, and for WordPress sites updating with a signed link. */
export async function GET(request: Request) {
  const pass = new URL(request.url).searchParams.get("pass");
  const allowed = pass ? validDownload(pass) : Boolean(await currentAccount());
  if (!allowed) return pass ? new Response("This link has expired.", { status: 403 }) : new Response(null, { status: 307, headers: { location: "/login" } });
  const file = await readFile(path.join(process.cwd(), "files", "sitechat-ai.zip"));
  return new Response(new Uint8Array(file), {
    headers: { "content-type": "application/zip", "content-disposition": 'attachment; filename="sitechat-ai.zip"', "cache-control": "private, no-store" },
  });
}
