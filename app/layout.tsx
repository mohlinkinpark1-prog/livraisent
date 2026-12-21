import type { Metadata, Viewport } from "next";
import { Cairo, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { AppHeader, AppHeaderFallback } from "@/components/layout/AppHeader";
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

export const viewport: Viewport = { themeColor: "#1b2a4a" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${body.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] sm:pb-0">
        <Suspense fallback={<AppHeaderFallback />}>
          <AppHeader />
        </Suspense>
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
