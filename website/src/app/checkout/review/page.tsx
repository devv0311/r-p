import { notFound } from "next/navigation";
import { academyConfig } from "@/lib/academy/config";
import { Checkout } from "@/components/site/Preview";
export default function Page() {
  if (!academyConfig().demoEnabled) notFound();
  return <Checkout />;
}
