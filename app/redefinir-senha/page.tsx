import type { Metadata } from "next";
import { ResetPasswordScreen } from "@/components/reset-password-screen";

export const metadata: Metadata = {
  title: "Senha nova | FitLog",
  description: "Escolha uma senha nova para a sua conta do FitLog.",
  alternates: { canonical: "/redefinir-senha" },
  robots: { index: false, follow: true },
};

export default function Page() {
  return <ResetPasswordScreen />;
}
