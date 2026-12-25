import { notFound, redirect } from "next/navigation";
import { academyConfig } from "@/lib/academy/config";
import { academyAuthConfig } from "@/lib/academy/auth-config";
import { Login } from "@/components/site/Preview";
export default function Page() {
  if (academyAuthConfig()) redirect("/academy/sign-in");
  if (!academyConfig().demoEnabled) notFound();
  return <Login />;
}
