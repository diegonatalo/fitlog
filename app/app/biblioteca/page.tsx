import type { Metadata } from "next";
import { LibraryPage } from "@/components/library-page";

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

export const metadata: Metadata = { title: "Biblioteca | FitLog" };

export default function Page() {
  return <LibraryPage />;
}
