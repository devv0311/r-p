import { notFound } from "next/navigation";
import { academyConfig } from "@/lib/academy/config";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default function AcademyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!academyConfig().enabled) notFound();
  return <div className="workspace">{children}</div>;
}
