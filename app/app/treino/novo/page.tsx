import type { Metadata } from "next";
import { WorkoutForm } from "@/components/workout-form";

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

export const metadata: Metadata = { title: "Novo treino | FitLog" };

export default function Page() {
  return <WorkoutForm />;
}
