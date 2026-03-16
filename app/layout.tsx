import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/app-shell";
import { AppProviders } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  applicationName: "Fit App",
  title: {
    default: "Fit App",
    template: "%s | Fit App"
  },
  description: "PWA and Telegram companion for exercises, workouts, and AI planning.",
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
    apple: "/icon.svg"
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Fit App"
  }
};

export const viewport: Viewport = {
  themeColor: "#f6f1e8"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body>
        <AppProviders>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
