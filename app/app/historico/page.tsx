import type { Metadata } from "next";
import { HistoryPage } from "@/components/history-page";

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

export const metadata: Metadata = { title: "Histórico | FitLog" };

export default function Page() {
  return <HistoryPage />;
}
