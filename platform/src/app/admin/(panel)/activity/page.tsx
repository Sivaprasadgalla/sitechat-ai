import { desc } from "drizzle-orm";
import { PageHead, dateTime } from "@/components/admin-ui";
import { getDb } from "@/db";
import { auditLog } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Activity" };
export default async function Activity() {
  await requireAdmin();
  const rows = await (await getDb()).select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(100);
  return (
    <>
      <PageHead title="Activity" note="The last 100 changes, by you and by people using the client portal." />
      <ul className="card divide-y divide-line text-sm">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap justify-between gap-x-6 gap-y-1 px-5 py-3.5">
            <span>{r.action}{r.target && <>: <b className="font-medium">{r.target}</b></>}</span>
            <span className="text-soft">{r.adminEmail} · {dateTime(r.createdAt)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
