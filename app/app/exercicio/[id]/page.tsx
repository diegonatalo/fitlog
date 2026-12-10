import type { Metadata } from "next";
import { ExerciseDetail } from "@/components/exercise-detail";

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

// ids vêm do navegador: qualquer id responde 200, então fica fora do índice
export const metadata: Metadata = { title: "Exercício | FitLog", robots: { index: false } };

export default function Page() {
  return <ExerciseDetail />;
}
