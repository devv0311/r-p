import { notFound } from "next/navigation";
import { academyConfig } from "@/lib/academy/config";
import { Lesson } from "@/components/site/Lesson";
export default function SamplePlayer() {
  if (!academyConfig().demoEnabled) notFound();
  return <Lesson player />;
}
