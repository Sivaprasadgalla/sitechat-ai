"use client";
import { Toaster as Sonner } from "sonner";

export const Toaster = () => <Sonner position="bottom-center" theme="light" style={{ fontFamily: "inherit" }} toastOptions={{ classNames: { toast: "!rounded-xl !border-ink !bg-ink !text-white !text-base !font-medium" } }} />;
