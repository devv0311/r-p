import { notFound, redirect } from "next/navigation";
import { academyConfig } from "@/lib/academy/config";
import { academyAuthConfig } from "@/lib/academy/auth-config";
import { Authoring } from "@/components/site/Preview";
export default function Page() {
  if (academyAuthConfig()) redirect("/academy/admin");
  if (!academyConfig().demoEnabled) notFound();
  return <Authoring />;
}
