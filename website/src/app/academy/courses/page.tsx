import Link from "next/link";
import { Catalogue } from "@/components/academy/Catalogue";
import { getCatalogue } from "@/lib/academy/catalogue";
export default async function CourseCatalogue(){return <section className="ac-wrap ac-page"><Link className="ac-textlink" href="/academy">← Academy</Link><header className="ac-page-head"><span className="ac-kicker">The course library</span><h1 className="ac-display">Choose what to make.</h1><p>Published courses will appear here. Every programme is intended to have clear outcomes, access terms and a defined curriculum.</p></header><Catalogue result={await getCatalogue()}/></section>}
