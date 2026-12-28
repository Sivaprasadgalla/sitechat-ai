import "./env";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { admins, sessions } from "../src/db/schema";
import { hashPassword } from "../src/lib/crypto";

// Usage: pnpm admin:create you@example.com   (asks for the password, or reads ADMIN_PASSWORD)
const email = (process.argv[2] ?? process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
if (!/^\S+@\S+\.\S+$/.test(email)) fail("Give an email address: pnpm admin:create you@example.com");

let password = process.env.ADMIN_PASSWORD ?? "";
if (!password) {
  process.stdout.write("Password (12+ characters, hidden): ");
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const prompt = createInterface({ input: process.stdin, output: silent, terminal: true });
  password = await prompt.question("");
  prompt.close();
  console.log();
}
if (password.length < 12) fail("Use at least 12 characters.");

const db = await getDb();
const passwordHash = await hashPassword(password);
const [admin] = await db
  .insert(admins)
  .values({ email, passwordHash })
  .onConflictDoUpdate({ target: admins.email, set: { passwordHash } })
  .returning({ id: admins.id });
if (admin) await db.delete(sessions).where(eq(sessions.adminId, admin.id));
console.log(`Admin ready: ${email}`);
process.exit(0);

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
