import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { academyConfig } from "@/lib/academy/config";
import { academyAuthConfig } from "@/lib/academy/auth-config";
import { sandboxCommerceConfig } from "@/lib/academy/commerce-config";
import { academyProviderConfig } from "@/lib/academy/provider-config";
import { AcademyNav } from "@/components/academy/AcademyNav";
import { logoImage } from "@/lib/assets";
import "./academy.css";

// Explicitly unlisted until the owner approves public launch. Runtime flag, not middleware-only protection.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "The Academy",
  description: "The Realty by Rahul academy is in development. Courses are not yet confirmed.",
  robots: { index: false, follow: false, nocache: true },
  openGraph:{ title:"Realty by Rahul — The Academy",description:"Education by Realty by Rahul. In development." },
};
export default function AcademyLayout({children}:{children:React.ReactNode}) {
  const cfg=academyConfig();
  if(!cfg.enabled)notFound();
  const localTest = Boolean(academyProviderConfig(process.env)?.localTest);
  return <div className="academy-shell">
    <a className="skip-link" href="#academy-main">Skip to content</a>
    <AcademyNav logo={logoImage()} demoEnabled={cfg.demoEnabled} authEnabled={Boolean(academyAuthConfig())} commerceEnabled={Boolean(sandboxCommerceConfig(process.env))}/>
    {localTest && <div className="ac-wrap"><p className="ac-demo-banner">Local test environment — synthetic courses, accounts and transactions only. No commercial offer or real charges.</p></div>}
    <main id="academy-main">{children}</main>
    <footer className="ac-wrap ac-footer"><div><span className="ac-display">Realty by Rahul</span><p>The academy is in development.</p></div><nav aria-label="Footer navigation"><Link href="/academy/courses">Courses</Link><Link href="/#contact">Contact</Link><Link href="/">Portfolio</Link></nav><p>Course access, seller information and policies must be confirmed before enrolment opens.</p></footer>
  </div>;
}
