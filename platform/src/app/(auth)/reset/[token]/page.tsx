import { ResetForm } from "../../forms";

export const metadata = { title: "Set a new password", referrer: "no-referrer" as const };
export default async function Reset({ params }: { params: Promise<{ token: string }> }) {
  return (<><h1 className="text-5xl font-extrabold">Set a new password</h1><div className="mt-8"><ResetForm token={(await params).token} /></div></>);
}
