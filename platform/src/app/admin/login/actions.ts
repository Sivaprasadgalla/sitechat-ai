"use server";
import { redirect } from "next/navigation";
import { signIn } from "@/lib/auth";

export type LoginState = { error?: string; email?: string };

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const error = await signIn(email, String(form.get("password") ?? "").slice(0, 200));
  if (error) return { error, email };
  redirect("/admin");
}
