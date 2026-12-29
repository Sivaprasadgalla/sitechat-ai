import { handleWebhook } from "@/lib/billing";

export const dynamic = "force-dynamic";

/** Razorpay calls this after each payment, failure and cancellation. An error makes it try again later. */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 256_000) return new Response(null, { status: 413 });
  try {
    return new Response(null, { status: (await handleWebhook(raw, request.headers.get("x-razorpay-signature") ?? "")) ? 200 : 401 });
  } catch (error) {
    console.error("billing_event_error", error instanceof Error ? error.message : "unknown");
    return new Response(null, { status: 500 });
  }
}
