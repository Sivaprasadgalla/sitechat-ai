import { ClientForm } from "@/components/client-forms";
import { PageHead } from "@/components/admin-ui";
import { requireAdmin } from "@/lib/auth";
import { availableModels } from "@/lib/gemini";

export const metadata = { title: "Add client" };
export default async function NewClient() {
  await requireAdmin();
  return (<><PageHead title="Add client" note="Saving creates the licence key for their website." /><ClientForm models={availableModels()} /></>);
}
