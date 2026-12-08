import type { Metadata } from "next";
import { ForgotPasswordScreen } from "@/components/forgot-password-screen";

export const metadata: Metadata = {
  title: "Esqueci minha senha | FitLog",
  description: "Peça um link para escolher uma senha nova no FitLog.",
  alternates: { canonical: "/recuperar-senha" },
  robots: { index: false, follow: true },
};

export default function Page() {
  return <ForgotPasswordScreen />;
}
