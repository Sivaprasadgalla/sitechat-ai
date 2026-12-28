import { PasswordForm } from "@/components/password-form";
import { PageHead } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { availableModels } from "@/lib/gemini";

export const metadata = { title: "Settings" };
export default async function SettingsPage() {
  await requireAdmin();
  const facts = [
    ["Shared Gemini key", process.env.GEMINI_API_KEY ? "Set on the server" : "Missing. Set GEMINI_API_KEY"],
    ["Models, in order", availableModels().join(", ")],
    ["Shared daily AI limit", `${process.env.DAILY_AI_REQUEST_LIMIT ?? 400} requests. A question uses up to two`],
    ["Database", process.env.DATABASE_URL ? "Postgres" : "Local file, for testing only"],
    ["Public address", process.env.APP_URL ?? "Not set. Set APP_URL"],
  ];
  return (
    <>
      <PageHead title="Settings" />
      <h2 className="mb-3 font-medium">Platform</h2>
      <dl className="card divide-y divide-line text-sm">
        {facts.map(([k, v]) => <div key={k} className="grid gap-1 px-5 py-3 sm:grid-cols-[220px_1fr]"><dt className="text-soft">{k}</dt><dd className="break-words">{v}</dd></div>)}
      </dl>
      <p className="mt-2 text-sm text-soft">These come from the server’s environment variables and can’t be changed here.</p>
      <h2 className="mb-3 mt-8 font-medium">Change password</h2>
      <PasswordForm />
    </>
  );
}
