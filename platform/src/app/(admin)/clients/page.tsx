import Link from "next/link";
import { PageHead, StateBadge, UsageMeter, date } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { listClients } from "@/lib/clients";

export const metadata = { title: "Clients" };
const STATES = ["active", "waiting", "suspended", "expired"];

export default async function Clients({ searchParams }: { searchParams: Promise<{ q?: string; state?: string }> }) {
  await requireAdmin();
  const params = await searchParams;
  const q = String(params.q ?? "").trim().toLowerCase();
  const state = STATES.includes(String(params.state)) ? String(params.state) : "";
  const all = await listClients();
  const rows = all.filter(
    (c) => (!state || c.state === state) && (!q || [c.name, c.contactEmail ?? "", ...c.domains].some((v) => v.toLowerCase().includes(q))),
  );
  return (
    <>
      <PageHead title="Clients" note="Each client has one licence key, tied to their website."><Link href="/clients/new" className="btn btn-main">Add client</Link></PageHead>
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Name, email or domain" aria-label="Search clients" className="field max-w-xs" />
        <select name="state" defaultValue={state} aria-label="Status" className="field w-auto">
          <option value="">All statuses</option><option value="active">Active</option><option value="waiting">Not connected yet</option>
          <option value="suspended">Suspended</option><option value="expired">Expired</option>
        </select>
        <button className="btn btn-plain">Search</button>
      </form>
      {rows.length === 0 ? (
        <p className="card p-8 text-center text-sm text-soft">{all.length ? "No client matches this search." : "No clients yet. Add one to create its licence key."}</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line text-soft">
              <tr>{["Client", "Status", "Questions this month", "Last seen", "Plugin"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-0 hover:bg-paper/60">
                  <td className="px-4 py-3">
                    <Link href={`/clients/${c.id}`} className="font-medium hover:underline">{c.name}</Link>
                    <p className="text-soft">{c.domains.join(", ")}</p>
                  </td>
                  <td className="px-4 py-3"><StateBadge state={c.state} /></td>
                  <td className="px-4 py-3"><UsageMeter used={c.used} limit={c.monthlyLimit} /></td>
                  <td className="whitespace-nowrap px-4 py-3 text-soft">{date(c.lastSeenAt)}</td>
                  <td className="px-4 py-3 text-soft">{c.pluginVersion ?? "None"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
