import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { site } from "@/content/site";
import { academyConfig } from "@/lib/academy/config";
import {
  Navigation,
  Footer,
  AudienceProvider,
} from "@/components/site/Navigation";
import "./globals.css";
const body = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--body",
  display: "swap",
});
const display = localFont({
  src: [
    { path: "./fonts/clash-semibold.woff2", weight: "600" },
    { path: "./fonts/clash-bold.woff2", weight: "700" },
  ],
  variable: "--display",
  display: "swap",
});
export const viewport: Viewport = {
  themeColor: "#1432ff",
  colorScheme: "light",
};
export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: "Realty by Rahul | Property storytelling",
    template: "%s · Realty by Rahul",
  },
  description:
    "Rahul Jakhar’s property media, sales experience and course previews from Gurgaon to Dubai.",
  robots: academyConfig().demoEnabled
    ? { index: false, follow: false }
    : undefined,
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const config = academyConfig();
  return (
    <html lang="en" className={body.variable + " " + display.variable}>
      <body>
        <AudienceProvider>
          <a className="skip" href="#main">
            Skip to content
          </a>
          <Navigation preview={config.demoEnabled} enabled={config.enabled} />
          <main id="main" tabIndex={-1}>
            {children}
          </main>
          <Footer preview={config.demoEnabled} />
        </AudienceProvider>
        {process.env.VERCEL === "1" && !config.demoEnabled && (
          <>
            <Analytics />
            <SpeedInsights />
          </>
        )}
      </body>
    </html>
  );
}
