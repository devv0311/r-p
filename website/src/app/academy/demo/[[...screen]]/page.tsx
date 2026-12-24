import { notFound } from "next/navigation";
import { DemoWorkspace } from "@/components/academy/DemoWorkspace";
import { demoScreens,type DemoScreen } from "@/lib/academy/demo-screens";
import { academyConfig } from "@/lib/academy/config";
export default async function DemoPage({params,searchParams}:{params:Promise<{screen?:string[]}>;searchParams:Promise<{mode?:string}>}){
  // Page-level guard in addition to layout, to avoid relying on shared layout auth.
  if(!academyConfig().demoEnabled)notFound();
  const {screen=[]}=await params;
  if(screen.length>1)notFound();
  const selected=screen[0]??"home";
  if(!demoScreens.includes(selected as DemoScreen))notFound();
  const q=await searchParams;
  return <DemoWorkspace screen={selected as DemoScreen} preview={q.mode==="preview"}/>;
}
