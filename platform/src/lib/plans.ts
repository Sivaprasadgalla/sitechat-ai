import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { plans, type Plan } from "@/db/schema";

export async function listPlans(all = false): Promise<Plan[]> {
  const db = await getDb();
  return db.select().from(plans).where(all ? undefined : eq(plans.visible, true)).orderBy(asc(plans.sort), asc(plans.name));
}

export async function getPlan(id: string) {
  const [plan] = await (await getDb()).select().from(plans).where(eq(plans.id, id));
  return plan ?? null;
}

export const rupees = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
export const priceLabel = (plan: Pick<Plan, "priceInr">) => (plan.priceInr === null ? "Ask us" : plan.priceInr === 0 ? "Free" : rupees(plan.priceInr));
