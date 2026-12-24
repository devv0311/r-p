import { notFound } from "next/navigation";
import { academyConfig } from "@/lib/academy/config";
import { DemoProvider } from "@/components/academy/DemoProvider";
export default function DemoLayout({children}:{children:React.ReactNode}){
  if(!academyConfig().demoEnabled)notFound();
  return <DemoProvider>{children}</DemoProvider>;
}
