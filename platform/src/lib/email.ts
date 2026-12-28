/** Emails go through Resend. Until both settings exist, links are made by an admin instead. */
export const emailReady = () => Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
export const supportEmail = () => process.env.SUPPORT_EMAIL?.trim() || null;
export const appUrl = () => (process.env.APP_URL?.trim() || "http://localhost:3100").replace(/\/$/, "");

export async function sendEmail(to: string, subject: string, text: string) {
  if (!emailReady()) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM!.trim(), to: [to], subject, text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) console.error("email_error", { status: response.status });
    return response.ok;
  } catch {
    console.error("email_error", { status: 0 });
    return false;
  }
}

export const sendVerifyLink = (to: string, token: string) =>
  sendEmail(to, "Confirm your email for SiteChat AI", `Confirm your email address to get your licence key:\n\n${appUrl()}/verify/${token}\n\nThe link works for 3 days. If you did not sign up, ignore this email.`);

export const sendResetLink = (to: string, token: string) =>
  sendEmail(to, "Set a new SiteChat AI password", `Set a new password here:\n\n${appUrl()}/reset/${token}\n\nThe link works once, for 1 hour. If you did not ask for it, ignore this email.`);
