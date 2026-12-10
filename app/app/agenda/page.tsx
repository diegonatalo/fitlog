import type { Metadata } from "next";
import { SchedulePage } from "@/components/schedule-page";

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

export const metadata: Metadata = { title: "Agenda | FitLog" };

export default function Page() {
  return <SchedulePage />;
}
