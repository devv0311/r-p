import { Header } from "@/components/chrome/Header";
import { Footer } from "@/components/chrome/Footer";
import { JsonLd } from "@/components/seo/JsonLd";
import { SmoothScroll } from "@/components/providers/SmoothScroll";

/** The original portfolio chrome remains isolated from the academy UI. */
export default function PortfolioLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="horizon" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />
      <JsonLd />
      <SmoothScroll />
      <Header />
      <main id="main">{children}</main>
      <Footer />
    </>
  );
}
