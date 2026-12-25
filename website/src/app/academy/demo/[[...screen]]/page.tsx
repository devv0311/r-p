import { notFound, redirect } from "next/navigation";
import { academyConfig } from "@/lib/academy/config";
const routes: Record<string, string> = {
  home: "/",
  work: "/portfolio",
  project: "/portfolio/marina-light",
  about: "/story",
  courses: "/courses",
  course: "/courses/property-reels",
  contact: "/inquire",
  privacy: "/policies",
  terms: "/policies",
  refund: "/policies",
  accessibility: "/policies",
  auth: "/login",
  account: "/dashboard",
  dashboard: "/dashboard",
  lesson: "/sample-lesson",
  checkout: "/checkout/review",
  return: "/orders",
  orders: "/orders",
  admin: "/ops/authoring",
  operations: "/ops",
  launch: "/",
};
export default async function LegacyPreview({
  params,
}: {
  params: Promise<{ screen?: string[] }>;
}) {
  const { screen = [] } = await params;
  if (!academyConfig().demoEnabled || screen.length > 1) notFound();
  const key = screen[0] ?? "home";
  if (!Object.hasOwn(routes, key)) notFound();
  redirect(routes[key]);
}
