import type { Metadata, Viewport } from "next";
import { Cairo, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { AppHeader, AppHeaderFallback } from "@/components/layout/AppHeader";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { LOCALE_COOKIE } from "@/lib/i18n/core";
import { getLocale } from "@/lib/i18n/server";
import { RegisterSW } from "@/components/notifications/RegisterSW";
import "./globals.css";

// Cairo écrit le français et l'arabe (وصّلي)
const body = Cairo({
  variable: "--font-cairo",
  subsets: ["latin", "arabic"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Wassalli",
  description: "Wassalli (وصّلي) : livraison locale depuis les boutiques de votre quartier",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e9eef5" },
    { media: "(prefers-color-scheme: dark)", color: "#12171f" },
  ],
};

/** Langue lue dans le cookie : donnée aux composants client et serveur. */
async function LocaleRoot({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return <LocaleProvider locale={locale}>{children}</LocaleProvider>;
}

// Avant le premier affichage : sens de lecture (arabe = droite à gauche) selon le cookie
const setDir = `try{var m=document.cookie.match(/(?:^|; )${LOCALE_COOKIE}=(ar|fr)/);if(m){document.documentElement.lang=m[1];document.documentElement.dir=m[1]==="ar"?"rtl":"ltr"}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      dir="ltr"
      suppressHydrationWarning
      className={`${body.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: setDir }} />
      </head>
      <body className="min-h-full flex flex-col pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0 print:pb-0">
        <Suspense fallback={<AppHeaderFallback />}>
          <LocaleRoot>
            <Suspense fallback={<AppHeaderFallback />}>
              <AppHeader />
            </Suspense>
            {children}
          </LocaleRoot>
        </Suspense>
        <RegisterSW />
      </body>
    </html>
  );
}
