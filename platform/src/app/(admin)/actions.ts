"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { admins, clients, sessions } from "@/db/schema";
import { audit, requireAdmin, signOut } from "@/lib/auth";
import { getClient, newLicense } from "@/lib/clients";
import { encrypt, hashPassword, verifyPassword } from "@/lib/crypto";
import { parseDomains } from "@/lib/domains";
import { availableModels } from "@/lib/gemini";

export type FormState = {
  error?: string;
  fields?: Record<string, string>;
  saved?: boolean;
  license?: { key: string; clientId: string; name: string };
};

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

const clientSchema = z.object({
  name: z.string().min(1, "Enter the client's name.").max(120, "Keep the name under 120 characters."),
  contactEmail: z.union([z.literal(""), z.email("Enter a valid email address.")]),
  monthlyLimit: z.coerce.number("Enter a number.").int("Use a whole number.").min(0, "Use 0 or more.").max(1_000_000, "Use 1,000,000 or less."),
  perMinuteLimit: z.coerce.number("Enter a number.").int("Use a whole number.").min(1, "Use 1 or more.").max(600, "Use 600 or less."),
  expiresOn: z.union([z.literal(""), z.iso.date("Enter a valid date.")]),
  notes: z.string().max(2000, "Keep notes under 2,000 characters."),
});

function readClient(form: FormData) {
  const parsed = clientSchema.safeParse(
    Object.fromEntries(["name", "contactEmail", "monthlyLimit", "perMinuteLimit", "expiresOn", "notes"].map((k) => [k, text(form, k)])),
  );
  const fields: Record<string, string> = {};
  if (!parsed.success) for (const issue of parsed.error.issues) fields[String(issue.path[0])] ??= issue.message;
  const { domains, invalid } = parseDomains(text(form, "domains"));
  if (invalid.length) fields.domains = `Not a valid domain: ${invalid.join(", ")}`;
  else if (!domains.length) fields.domains = "Enter at least one website domain.";
  const model = text(form, "model");
  if (model && !availableModels().includes(model)) fields.model = "Choose a model from the list.";
  const key = text(form, "geminiKey");
  if (key && !/^[\w.-]{20,200}$/.test(key)) fields.geminiKey = "This does not look like a Gemini key.";
  if (!parsed.success || Object.keys(fields).length) return { fields };
  const { expiresOn, contactEmail, notes, ...rest } = parsed.data;
  return {
    values: {
      ...rest,
      domains,
      model: model || null,
      contactEmail: contactEmail || null,
      notes: notes || null,
      expiresAt: expiresOn ? new Date(`${expiresOn}T23:59:59Z`) : null,
      ...(key ? { geminiKeyEncrypted: encrypt(key) } : form.get("removeKey") ? { geminiKeyEncrypted: null } : {}),
    },
  };
}

export async function createClient(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const { values, fields } = readClient(form);
  if (!values) return { fields, error: "Check the marked fields." };
  const { key, ...license } = newLicense();
  const db = await getDb();
  const [client] = await db.insert(clients).values({ ...values, ...license }).returning({ id: clients.id });
  await audit(admin.email, "Added client", values.name);
  revalidatePath("/", "layout");
  return { license: { key, clientId: client!.id, name: values.name } };
}

export async function updateClient(id: string, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  if (!(await getClient(id))) return { error: "This client no longer exists." };
  const { values, fields } = readClient(form);
  if (!values) return { fields, error: "Check the marked fields." };
  const db = await getDb();
  await db.update(clients).set(values).where(eq(clients.id, id));
  await audit(admin.email, "Edited client", values.name);
  revalidatePath("/", "layout");
  return { saved: true };
}

export async function setClientActive(id: string, active: boolean) {
  const admin = await requireAdmin();
  const client = await getClient(id);
  if (!client) return;
  await (await getDb()).update(clients).set({ active }).where(eq(clients.id, id));
  await audit(admin.email, active ? "Reactivated client" : "Suspended client", client.name);
  revalidatePath("/", "layout");
}

export async function replaceLicense(id: string, _: FormState): Promise<FormState> {
  const admin = await requireAdmin();
  const client = await getClient(id);
  if (!client) return { error: "This client no longer exists." };
  const { key, ...license } = newLicense();
  await (await getDb()).update(clients).set(license).where(eq(clients.id, id));
  await audit(admin.email, "Replaced licence key", client.name);
  revalidatePath("/", "layout");
  return { license: { key, clientId: id, name: client.name } };
}

export async function deleteClient(id: string, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const client = await getClient(id);
  if (!client) redirect("/clients");
  if (text(form, "confirm") !== client.name) return { error: "Type the client's name exactly to delete it." };
  await (await getDb()).delete(clients).where(eq(clients.id, id));
  await audit(admin.email, "Deleted client", client.name);
  revalidatePath("/", "layout");
  redirect("/clients");
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const db = await getDb();
  const [row] = await db.select().from(admins).where(eq(admins.id, admin.id));
  if (!row || !(await verifyPassword(String(form.get("current") ?? ""), row.passwordHash)))
    return { fields: { current: "This is not your current password." } };
  const next = String(form.get("next") ?? "");
  if (next.length < 12 || next.length > 200) return { fields: { next: "Use 12 to 200 characters." } };
  await db.update(admins).set({ passwordHash: await hashPassword(next) }).where(eq(admins.id, admin.id));
  await db.delete(sessions).where(eq(sessions.adminId, admin.id));
  await audit(admin.email, "Changed password");
  redirect("/login?changed=1");
}

export async function logout() {
  await signOut();
  redirect("/login");
}
