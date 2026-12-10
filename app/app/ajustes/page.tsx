import type { Metadata } from "next";
import { SettingsPage } from "@/components/settings-page";

// depende da sessão (veja app/app/layout.tsx)
export const instant = false;

export const metadata: Metadata = { title: "Ajustes | FitLog" };

export default function Page() {
  return <SettingsPage />;
}
