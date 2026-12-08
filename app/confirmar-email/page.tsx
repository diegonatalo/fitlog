import type { Metadata } from "next";
import { ConfirmEmailScreen } from "@/components/confirm-email-screen";

export const metadata: Metadata = {
  title: "Confirmar e-mail | FitLog",
  description: "Confirmação do e-mail da sua conta do FitLog.",
  alternates: { canonical: "/confirmar-email" },
  robots: { index: false, follow: true },
};

export default function Page() {
  return <ConfirmEmailScreen />;
}
