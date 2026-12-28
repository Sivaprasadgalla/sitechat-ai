import { DeleteAccount, PasswordChange } from "@/components/site/portal-forms";
import { PortalHead } from "@/components/site/portal-ui";
import { requireAccount } from "@/lib/account-auth";

export const metadata = { title: "Account" };
export default async function Account() {
  const account = await requireAccount();
  return (
    <>
      <PortalHead title="Account" />
      <div className="max-w-2xl space-y-6">
        <section className="card p-6 sm:p-8"><h2 className="mb-5 text-2xl font-bold">Your details</h2>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[120px_1fr]"><dt className="text-soft">Name</dt><dd className="break-words font-medium">{account.name}</dd><dt className="text-soft">Email</dt><dd className="break-words font-medium">{account.email}</dd></dl></section>
        <section className="card p-6 sm:p-8"><h2 className="mb-5 text-2xl font-bold">Change password</h2><PasswordChange /></section>
        <section className="card p-6 sm:p-8"><h2 className="mb-5 text-2xl font-bold">Delete account</h2><DeleteAccount /></section>
      </div>
    </>
  );
}
