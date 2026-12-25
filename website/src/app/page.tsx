import { Home } from "@/components/site/Home";
import { academyConfig } from "@/lib/academy/config";
export default function Page() {
  const { demoEnabled, enabled } = academyConfig();
  return <Home preview={demoEnabled} enabled={enabled} />;
}
