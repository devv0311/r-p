"use client";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { usePathname } from "next/navigation";

export function AcademyNav({ logo, demoEnabled, authEnabled, commerceEnabled }: { logo: string|null; demoEnabled: boolean; authEnabled: boolean; commerceEnabled?: boolean }) {
  const [open,setOpen]=useState(false);
  const path=usePathname();
  return <header className="ac-header"><div className="ac-wrap ac-header-inner">
    <Link className="ac-brand" href="/academy" onClick={()=>setOpen(false)}>{logo&&<Image src={logo} alt="" width={42} height={42} unoptimized/>}<span><strong>Realty by Rahul</strong><small>The academy</small></span></Link>
    <button className="ac-menu" aria-expanded={open} aria-controls="academy-navigation" onClick={()=>setOpen(!open)}>{open?"Close":"Menu"} <span aria-hidden="true">{open?"×":"☰"}</span></button>
    <nav id="academy-navigation" className={open?"ac-nav is-open":"ac-nav"} aria-label="Academy navigation" onKeyDown={e=>{if(e.key==="Escape")setOpen(false)}}>
      <Link href="/academy/courses" aria-current={path.startsWith("/academy/courses")?"page":undefined} onClick={()=>setOpen(false)}>Courses</Link>
      <Link href="/academy#portfolio" onClick={()=>setOpen(false)}>Portfolio</Link>
      <Link href="/academy#about" onClick={()=>setOpen(false)}>About</Link>
      <Link href="/" onClick={()=>setOpen(false)}>Original portfolio</Link>
      {authEnabled&&<Link href="/academy/learn" aria-current={path.startsWith("/academy/learn")?"page":undefined} onClick={()=>setOpen(false)}>My learning</Link>}
      {commerceEnabled&&<Link href="/academy/orders" aria-current={path.startsWith("/academy/orders")?"page":undefined} onClick={()=>setOpen(false)}>Orders</Link>}
      {demoEnabled&&<Link className="ac-button ac-secondary" href="/academy/demo" onClick={()=>setOpen(false)}>Design preview</Link>}
    </nav>
  </div></header>;
}
