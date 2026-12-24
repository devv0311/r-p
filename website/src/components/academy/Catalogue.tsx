import Link from "next/link";
import type { CatalogueResult } from "@/lib/academy/catalogue";
import { academyConfig } from "@/lib/academy/config";

export function Catalogue({ result }: { result: CatalogueResult }) {
  const demo=academyConfig().demoEnabled;
  if(result.courses.length===0)return <div className="ac-empty"><div><span className="ac-kicker">Course library</span><h2 className="ac-display">{result.state==="unavailable"?"The catalogue is temporarily unavailable.":"The first course is taking shape."}</h2><p>{result.state==="unavailable"?"Please try again later. No purchases are available.":"The course topic, curriculum and release details are not yet confirmed. No enrolments or payments are open."}</p>{demo&&<Link className="ac-button ac-secondary" href="/academy/demo/course">Explore the illustrative course</Link>}</div><span className="ac-empty-mark" aria-hidden="true">R.</span></div>;
  return <div className="ac-catalog-grid">{result.courses.map((c,i)=><article className="ac-course-tile" key={c.id}><span className="ac-data">Course {String(i+1).padStart(2,"0")}</span><h2 className="ac-display">{c.title}</h2><p>{c.summary}</p><Link className="ac-button ac-secondary" href={`/academy/courses/${c.slug}`}>Explore course</Link></article>)}</div>;
}
