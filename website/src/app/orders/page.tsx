import { notFound, redirect } from "next/navigation";
import { academyConfig } from "@/lib/academy/config";
import { academyAuthConfig } from "@/lib/academy/auth-config";
import { Orders } from "@/components/site/Preview";
export default function Page() {
  if (academyAuthConfig()) redirect("/academy/orders");
  if (!academyConfig().demoEnabled) notFound();
  return <Orders />;
}
