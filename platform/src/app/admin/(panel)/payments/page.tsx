import { PageHead, date, number } from "@/components/admin-ui";
import { listAccounts } from "@/lib/accounts";
import { requireAdmin } from "@/lib/auth";
import { billingReady, listPayments, testMode } from "@/lib/billing";
import { monthKey } from "@/lib/limits";
import { rupees } from "@/lib/plans";

export const metadata = { title: "Payments" };
export default async function Payments() {
  await requireAdmin();
  const [rows, accounts] = await Promise.all([listPayments(undefined, 500), listAccounts()]);
  const thisMonth = rows.filter((p) => !p.test && monthKey(p.paidAt) === monthKey());
  const paying = accounts.filter((a) => a.paying && !a.paying.test);
  const stats = [
    ["Received this month", rupees(thisMonth.reduce((n, p) => n + p.amountPaise, 0) / 100), "Before Razorpay’s fees and refunds"],
    ["Paying every month", number(paying.filter((a) => a.paying!.status === "active" && !a.paying!.cancelAtEnd).length), `${number(paying.filter((a) => a.paying!.cancelAtEnd).length)} ending soon`],
    ["Payment failed", number(paying.filter((a) => a.paying!.status === "pending").length), "Razorpay is trying again"],
  ];
  return (
    <>
      <PageHead title="Payments" note="Money received online. Refunds are made in your Razorpay dashboard." />
      {!billingReady() ? <p className="mb-6 rounded-xl bg-sun px-5 py-4 font-semibold">Online payment is off. Settings shows what is missing.</p>
        : testMode() && <p className="mb-6 rounded-xl bg-sun px-5 py-4 font-semibold">Test mode. Only someone signed in to this admin panel can try the payment page, and no real money is taken.</p>}
      <dl className="card mb-6 grid sm:grid-cols-3 [&>div]:border-line max-sm:[&>div+div]:border-t sm:[&>div+div]:border-l">
        {stats.map(([label, value, note]) => <div key={label} className="p-5"><dt className="text-sm text-soft">{label}</dt><dd className="mt-2 text-3xl font-semibold tracking-tight">{value}</dd><dd className="mt-1 text-sm text-soft">{note}</dd></div>)}
      </dl>
      {rows.length === 0 ? <p className="card p-8 text-center text-sm text-soft">No payments yet.</p> : (
        <ul className="card divide-y divide-line text-sm">
          {rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-3.5">
              <div className="min-w-0"><p className="break-words font-medium">{p.email}</p><p className="break-all text-soft">{p.planName}, {date(p.paidAt)}, {p.id}{p.method && `, ${p.method}`}</p></div>
              <p className="font-semibold">{rupees(p.amountPaise / 100)}{p.test && <span className="ml-2 rounded-full bg-paper px-2 py-0.5 text-xs font-medium text-soft">Test</span>}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
