import Link from "next/link";
import { PageHead, StateBadge, UsageMeter, date } from "@/components/admin-ui";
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
      <PageHead title="Clients" note="Each client has one licence key, tied to their website."><Link href="/admin/clients/new" className="btn btn-main">Add client</Link></PageHead>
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
        <>
        <ul className="space-y-3 md:hidden">
          {rows.map((c) => (
            <li key={c.id} className="card relative space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2"><Link href={`/admin/clients/${c.id}`} className="min-w-0 break-words font-semibold after:absolute after:inset-0">{c.name}</Link><StateBadge state={c.state} /></div>
              <p className="break-words text-sm text-soft">{c.domains.join(", ")}</p><UsageMeter used={c.used} limit={c.monthlyLimit} /><p className="text-sm text-soft">Last seen {date(c.lastSeenAt).toLowerCase() === "never" ? "never" : date(c.lastSeenAt)}</p>
            </li>
          ))}
        </ul>
        <div className="card hidden overflow-hidden md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-paper text-soft">
              <tr>{["Client", "Status", "Questions this month", "Last seen", "Plugin"].map((h) => <th key={h} scope="col" className={`px-4 py-3 font-medium ${h === "Plugin" ? "hidden xl:table-cell" : ""}`}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-0 relative transition-colors hover:bg-paper">
                  <td className="px-4 py-3">
                    <Link href={`/admin/clients/${c.id}`} className="text-[0.9375rem] font-semibold after:absolute after:inset-0">{c.name}</Link>
                    <p className="max-w-72 truncate text-soft">{c.domains.join(", ")}</p>
                  </td>
                  <td className="px-4 py-3"><StateBadge state={c.state} /></td>
                  <td className="px-4 py-3"><UsageMeter used={c.used} limit={c.monthlyLimit} /></td>
                  <td className="whitespace-nowrap px-4 py-3 text-soft">{date(c.lastSeenAt)}</td>
                  <td className="hidden px-4 py-3 text-soft xl:table-cell">{c.pluginVersion ?? "None"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </>
  );
}
