import type { Metadata } from "next";
import { WorkoutsPage } from "@/components/workouts-page";

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

export const metadata: Metadata = { title: "Treinos | FitLog" };

export default function Page() {
  return <WorkoutsPage />;
}
