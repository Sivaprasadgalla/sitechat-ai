import { ArrowUpRight, SendHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

/** Pieces of the chat window, drawn the way visitors see it. */
export function ChatFrame({ children, draft, className }: { children: React.ReactNode; draft?: string; className?: string }) {
  return (
    <div className={cn("flex flex-col overflow-hidden rounded-3xl bg-white shadow-[0_24px_60px_-20px_rgb(20_22_29/0.45)] ring-1 ring-ink/10", className)}>
      <div className="flex items-center gap-3 bg-ink px-5 py-4 text-white">
        <span className="size-2.5 rounded-full bg-[#4fd08b]" /><p className="font-semibold">Ask Your Shop</p>
      </div>
      <div className="flex flex-1 flex-col justify-end gap-3 p-4 sm:p-5">{children}</div>
      <div className="flex items-center gap-2 border-t border-line p-3 pl-5">
        <p className={cn("min-w-0 flex-1 truncate", draft ? "text-ink" : "text-soft")}>{draft || "Type a question"}{draft && <span className="ml-0.5 inline-block h-5 w-0.5 translate-y-1 bg-ink" />}</p>
        <span className={cn("grid size-10 place-items-center rounded-full transition-colors", draft ? "bg-sun" : "bg-paper")}><SendHorizontal size={18} /></span>
      </div>
    </div>
  );
}

export const Ask = ({ children }: { children: React.ReactNode }) => <p className="pop ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-white">{children}</p>;

export function Reply({ children, source }: { children: React.ReactNode; source: string }) {
  return (
    <div className="pop w-fit max-w-[92%] rounded-2xl rounded-bl-md bg-paper px-4 py-3">
      <p>{children}</p>
      <p className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-sm font-semibold ring-1 ring-line">{source}<ArrowUpRight size={15} /></p>
    </div>
  );
}

export const Thinking = () => <p className="pop flex w-fit gap-1.5 rounded-2xl rounded-bl-md bg-paper px-4 py-4">{[0, 1, 2].map((i) => <span key={i} className="dot size-2 rounded-full bg-soft" style={{ animationDelay: `${i * 140}ms` }} />)}</p>;
