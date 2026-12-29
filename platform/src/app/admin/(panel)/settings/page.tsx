import { PasswordForm } from "@/components/password-form";
import { PageHead } from "@/components/admin-ui";
import { requireAdmin } from "@/lib/auth";
import { billingReady, testMode } from "@/lib/billing";
import { appUrl, emailReady, supportEmail } from "@/lib/email";
import { availableModels, dailyCaps } from "@/lib/gemini";

export const metadata = { title: "Settings" };
export default async function SettingsPage() {
  await requireAdmin();
  const facts = [
    ["Shared Gemini key", process.env.GEMINI_API_KEY ? "Set on the server" : "Missing. Set GEMINI_API_KEY"],
    ["Models, in order", availableModels().join(", ")],
    ["Shared daily AI limit", `${dailyCaps().total} requests. A question uses up to two`],
    ["Part free accounts can use", `${dailyCaps().free} requests a day, all free accounts together`],
    ["Online payment", billingReady() ? (testMode() ? "Test mode. No real money" : "On, with live Razorpay keys") : `Off. Missing: ${["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"].filter((k) => !process.env[k]?.trim()).join(", ")}`],
    ["Webhook address for Razorpay", `${appUrl()}/api/billing/webhook`],
    ["Emails to clients", emailReady() ? "On" : "Off. Set RESEND_API_KEY and EMAIL_FROM to send confirmation and reset links"],
    ["Contact address on the site", supportEmail() ?? "Not set. Set SUPPORT_EMAIL"],
    ["Database", process.env.DATABASE_URL ? "Postgres" : "Local file, for testing only"],
    ["Public address", process.env.APP_URL ?? "Not set. Set APP_URL"],
  ];
  return (
    <>
      <PageHead title="Settings" />
      <h2 className="mb-3 text-lg font-semibold">Platform</h2>
      <dl className="card divide-y divide-line text-sm">
        {facts.map(([k, v]) => <div key={k} className="grid gap-1 px-5 py-3 sm:grid-cols-[220px_1fr]"><dt className="text-soft">{k}</dt><dd className="min-w-0 [overflow-wrap:anywhere]">{v}</dd></div>)}
      </dl>
      <p className="mt-2 text-sm text-soft">These come from the server’s environment variables and can’t be changed here.</p>
      <h2 className="mb-3 mt-10 text-lg font-semibold">Change password</h2>
      <PasswordForm />
    </>
  );
}
