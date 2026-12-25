import { notFound } from "next/navigation";
import { DemoWorkspace } from "@/components/academy/DemoWorkspace";
import { demoScreens, type DemoScreen } from "@/lib/academy/demo-screens";
import { academyConfig } from "@/lib/academy/config";
export default async function DemoPage({
  params,
  searchParams,
}: {
  params: Promise<{ screen?: string[] }>;
  searchParams: Promise<{ mode?: string; item?: string; topic?: string }>;
}) {
  if (!academyConfig().demoEnabled) notFound();
  const { screen = [] } = await params;
  const selected = screen[0] ?? "home";
  if (screen.length > 1 || !demoScreens.includes(selected as DemoScreen))
    notFound();
  const q = await searchParams;
  return (
    <DemoWorkspace
      screen={selected as DemoScreen}
      preview={q.mode === "preview"}
      item={q.item === "1" ? 1 : q.item === "2" ? 2 : 0}
      topic={q.topic ?? ""}
    />
  );
}
