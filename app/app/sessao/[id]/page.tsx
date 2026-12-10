import type { Metadata } from "next";
import { SessionScreen } from "@/components/session-screen";

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

// ids vêm do navegador: qualquer id responde 200, então fica fora do índice
export const metadata: Metadata = { title: "Sessão ativa | FitLog", robots: { index: false } };

export default function Page() {
  return <SessionScreen />;
}
