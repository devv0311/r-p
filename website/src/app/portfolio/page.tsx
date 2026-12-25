import { Portfolio } from "@/components/site/Views";
import { academyConfig } from "@/lib/academy/config";
export const metadata = { title: "Portfolio" };
export default function Page() {
  return <Portfolio preview={academyConfig().demoEnabled} />;
}
