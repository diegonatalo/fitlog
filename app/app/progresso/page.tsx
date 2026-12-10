import type { Metadata } from "next";
import { ProgressPage } from "@/components/progress-page";

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

export const metadata: Metadata = { title: "Progresso | FitLog" };

export default function Page() {
  return <ProgressPage />;
}
