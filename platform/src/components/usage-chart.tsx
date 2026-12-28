import type { DailyUsage } from "@/lib/clients";
import { number } from "./admin-ui";

const label = (day: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** Questions per day. One series, so the heading names it and no legend is needed. */
export function UsageChart({ data }: { data: DailyUsage }) {
  const total = data.reduce((n, d) => n + d.questions, 0);
  const max = Math.max(4, ...data.map((d) => d.questions));
  return (
    <section className="card p-5" aria-labelledby="usage-title">
      <h2 id="usage-title" className="text-lg font-semibold">Questions per day</h2>
      <p className="text-sm text-soft">Last {data.length} days, {number(total)} in total</p>
      {total === 0 ? (
        <p className="py-14 text-center text-sm text-soft">No questions yet. They appear here once a connected site gets its first chat.</p>
      ) : (
        <div aria-hidden className="mt-5">
          <div className="relative flex h-48 items-end gap-0.5 border-b border-line">
            <span className="absolute -top-2 left-0 bg-white pr-2 text-xs tabular-nums text-soft">{number(max)}</span>
            <span className="absolute inset-x-0 top-0 -z-0 border-t border-line/70" />
            {data.map((d, i) => (
              <div key={d.day} className="group relative flex h-full flex-1 items-end justify-center">
                <div className="grow w-full max-w-5 rounded-t bg-brand group-hover:bg-brand-dark" style={{ height: `${(d.questions / max) * 100}%`, animationDelay: `${i * 14}ms` }} />
                <div className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-md bg-ink px-2.5 py-1.5 text-xs text-white group-hover:block ${i < 4 ? "left-0" : i > data.length - 5 ? "right-0" : ""}`}>
                  <b>{number(d.questions)}</b> on {label(d.day)}, {number(d.answered)} answered
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-soft">
            <span>{label(data[0]!.day)}</span>
            <span>{label(data[data.length - 1]!.day)}</span>
          </div>
        </div>
      )}
      <details className="mt-4 text-sm">
        <summary className="min-h-8 w-fit py-1 text-soft">Show as table</summary>
        <div className="mt-3 max-h-72 overflow-auto" tabIndex={0} role="region" aria-label="Questions per day, table">
          <table className="w-full text-left tabular-nums">
            <thead className="text-soft"><tr>{["Day", "Questions", "Answered", "Errors", "Tokens"].map((h) => <th key={h} className="py-1.5 pr-4 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.day} className="border-t border-line">
                  <td className="py-1.5 pr-4">{label(d.day)}</td><td>{number(d.questions)}</td><td>{number(d.answered)}</td><td>{number(d.errors)}</td>
                  <td>{number(d.inputTokens + d.outputTokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
