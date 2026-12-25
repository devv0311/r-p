import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { notFound } from "next/navigation";
import { academyConfig } from "@/lib/academy/config";
import { academyAuthConfig } from "@/lib/academy/auth-config";
import { academyProviderConfig } from "@/lib/academy/provider-config";
import { FieldFrame } from "@/components/academy/FieldFrame";
import "./academy.css";
import "./field.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--field-sans",
  display: "swap",
});
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "The Academy",
  description:
    "Selected property work and self-paced courses in preparation by Rahul Jakhar.",
  robots: { index: false, follow: false, nocache: true },
};
export default function AcademyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const config = academyConfig();
  if (!config.enabled) notFound();
  return (
    <div className={jakarta.variable}>
      <FieldFrame
        demoEnabled={config.demoEnabled}
        authEnabled={Boolean(academyAuthConfig())}
        localTest={Boolean(academyProviderConfig(process.env)?.localTest)}
      >
        {children}
      </FieldFrame>
    </div>
  );
}
