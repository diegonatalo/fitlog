import type { Metadata } from "next";
import { CardioPage } from "@/components/cardio-page";

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

export const metadata: Metadata = { title: "Cardio | FitLog" };

export default function Page() {
  return <CardioPage />;
}
