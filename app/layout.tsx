import type { Metadata, Viewport } from "next";
import { Archivo, JetBrains_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { THEME_COLORS, THEME_KEY } from "@/lib/storage";
import { themeScript } from "@/lib/theme";
import { SkipLink } from "@/components/skip-link";

// "wdth" deixa usar a largura expandida nos títulos e na marca
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--nf-archivo", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--nf-mono", display: "swap" });

const TITLE = "FitLog | Monitore sua evolução";
const DESCRIPTION_OG =
  "Registre séries, monte treinos, bata recordes, calcule o gasto do cardio na esteira e acompanhe sua evolução. Grátis e em qualquer aparelho.";
const DESCRIPTION_TWITTER =
  "Registre séries, monte treinos, bata recordes, calcule o gasto do cardio na esteira e acompanhe sua evolução.";
const IMAGE_ALT = "FitLog: monitore sua evolução na academia";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: SITE_DESCRIPTION,
  authors: [{ name: "Diego" }],
  robots: { index: true, follow: true, "max-image-preview": "large" },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "FitLog",
    statusBarStyle: "black-translucent",
  },
  other: { "mobile-web-app-capable": "yes" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "pt_BR",
    title: TITLE,
    description: DESCRIPTION_OG,
    images: [
      {
        url: "/og-image.png",
        type: "image/png",
        width: 1200,
        height: 630,
        alt: IMAGE_ALT,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION_TWITTER,
    images: [{ url: "/og-image.png", alt: IMAGE_ALT }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: THEME_COLORS.dark,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    // a classe "dark" é aplicada pelo script abaixo, antes da hidratação
    <html lang="pt-BR" className={`${archivo.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <Script id="tema" strategy="beforeInteractive">
          {themeScript(THEME_KEY, THEME_COLORS)}
        </Script>
        <noscript>O FitLog precisa de JavaScript para funcionar.</noscript>
        <SkipLink className="sr-only rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50" />
        {children}
      </body>
    </html>
  );
}
