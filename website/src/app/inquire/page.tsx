import { academyConfig } from "@/lib/academy/config";
import { Inquiry } from "@/components/site/Inquiry";
export default function Page() {
  return <Inquiry preview={academyConfig().demoEnabled} />;
}
