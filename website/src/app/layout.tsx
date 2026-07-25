import type { Metadata, Viewport } from "next";
import { Archivo, JetBrains_Mono, Newsreader } from "next/font/google";
import { site } from "@/content/site";
import { Analytics } from "@vercel/analytics/next";
import { Header } from "@/components/chrome/Header";
import { Footer } from "@/components/chrome/Footer";
import { JsonLd } from "@/components/seo/JsonLd";
import { SmoothScroll } from "@/components/providers/SmoothScroll";
import "./globals.css";

/**
 * Three voices.
 *
 *  Newsreader   — display. Bodoni was replaced here: a didone's
 *                 hairlines thin out badly on a dark background and
 *                 cost real legibility at the mid sizes this page
 *                 leans on (card titles, the profile lede, the fact
 *                 ledger). Newsreader keeps the editorial, cinematic
 *                 register and a genuinely elegant italic, but with
 *                 sturdier strokes and an optical-size axis tuned for
 *                 screens.
 *  Archivo      — body and UI. A quiet grotesque that sits under a
 *                 serif without competing with it.
 *  JetBrains Mono — data. Metrics, formats, slate lines, labels.
 */
const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-newsreader",
  display: "swap",
});

const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

const SITE_URL = site.url; // env-driven (NEXT_PUBLIC_SITE_URL)

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${site.name} — ${site.role}`,
    template: `%s — ${site.name}`,
  },
  description: `${site.name} — cinematic content for luxury real estate. Property films, personal branding, and short-form storytelling that builds audiences and drives enquiries. ${site.proofLine}.`,
  applicationName: site.name,
  authors: [{ name: site.name }],
  creator: site.name,
  keywords: [
    "luxury real estate content creator",
    "cinematic property films",
    "real estate videographer",
    "real estate personal branding",
    "luxury real estate marketing",
    "real estate content creator Dubai",
  ],
  openGraph: {
    type: "website",
    title: `${site.name} — ${site.role}`,
    description: `${site.positioning} ${site.proofLine}.`,
    siteName: site.name,
    url: SITE_URL,
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: `${site.name} — ${site.role}`,
    description: `${site.positioning} ${site.proofLine}.`,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#08080a",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      // The pre-paint script below adds `.js` before hydration, so React
      // must not compare the server and client class lists.
      suppressHydrationWarning
      className={`${newsreader.variable} ${archivo.variable} ${jetbrains.variable}`}
    >
      <head>
        {/* Motion serialises its hidden `initial` state into the SSR
            HTML, which means every reveal on the page would stay at
            opacity 0 forever if JS never runs. This restores them, and
            hands scrolling back to the browser. */}
        {/* Static literal — no interpolation, no user input. */}
        <noscript
          dangerouslySetInnerHTML={{
            __html:
              "<style>[data-anim]{opacity:1!important;transform:none!important}" +
              "html{scroll-behavior:smooth}</style>",
          }}
        />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <div className="horizon" aria-hidden="true" />
        <div className="grain" aria-hidden="true" />
        <JsonLd />
        <SmoothScroll />
        <Header />
        <main id="main">{children}</main>
        <Footer />
        {/* Privacy-respecting, cookieless analytics (active on Vercel) */}
        <Analytics />
      </body>
    </html>
  );
}
