import type { Metadata } from "next";
import { Geist_Mono, Instrument_Sans } from "next/font/google";
import "./globals.css";
import { DatabaseFeaturesProvider } from "@/components/database-features-provider";
import { PageSwipeArrival } from "@/components/page-swipe-arrival";
import { SeenPagesTracker } from "@/components/seen-pages-tracker";
import { SessionProvider } from "@/components/session-provider";
import { SpaceMode } from "@/components/space-mode";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { isDatabaseAvailable } from "@/lib/database-availability";
import { cn } from "@/lib/utils";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Jaedon Spurlock",
  description: "Jaedon Spurlock's Portfolio",
};

/** DB health is checked per request so nav and guestbook reflect runtime availability. */
export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const databaseAvailable = await isDatabaseAvailable();

  return (
    <html
      lang="en"
      className={cn("font-sans", instrumentSans.variable)}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                try {
                  var stored = localStorage.getItem("theme");
                  var theme =
                    stored === "dark" || stored === "light"
                      ? stored
                      : (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
                  document.documentElement.classList.toggle("dark", theme === "dark");
                } catch (_) {}
              })();
            `,
          }}
        />
        <noscript>
          <style>
            {".reveal{opacity:1!important;transform:none!important}"}
          </style>
        </noscript>
      </head>
      <body
        className={`${geistMono.variable} antialiased dark:bg-neutral-900 bg-white font-sans`}
      >
        <ThemeProvider>
          <SessionProvider>
            <DatabaseFeaturesProvider databaseAvailable={databaseAvailable}>
              <PageSwipeArrival />
              <SeenPagesTracker />
              <TooltipProvider>{children}</TooltipProvider>
              <SpaceMode />
            </DatabaseFeaturesProvider>
          </SessionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
