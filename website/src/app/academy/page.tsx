import Link from "next/link";
import Image from "next/image";
import { Catalogue } from "@/components/academy/Catalogue";
import { getCatalogue } from "@/lib/academy/catalogue";
import { academyConfig } from "@/lib/academy/config";
import { portraitImage,resolveWorkItems } from "@/lib/assets";

export default async function AcademyHome(){
  const result=await getCatalogue();
  const demo=academyConfig().demoEnabled;
  const portrait=portraitImage();
  const works=resolveWorkItems();
  return <>
    <section className="ac-wrap ac-hero"><div className="ac-hero-copy"><span className="ac-kicker">Education by Realty by Rahul</span><h1 className="ac-display">Build the craft.<br/>Make your next move.</h1><p>Practical learning at the intersection of creative work, real estate and international careers. Start with the skills, then put them to work.</p><div className="ac-actions"><Link className="ac-button" href="/academy/courses">Explore courses</Link>{demo?<Link className="ac-button ac-secondary" href="/academy/demo/lesson?mode=preview">View sample lesson</Link>:<Link className="ac-button ac-secondary" href="/#work">View professional work</Link>}</div></div><figure className="ac-hero-image"><Image src="/assets/images/academy/hero-dusk.jpg" width={1200} height={676} alt="A cinematic portfolio still overlooking a city skyline at dusk" loading="eager" fetchPriority="high" unoptimized/><figcaption><span className="ac-display">The work is the proof.</span><small>Portfolio still · Realty by Rahul</small></figcaption></figure></section>
    <section className="ac-wrap ac-section" id="catalogue"><div className="ac-section-head"><h2 className="ac-display">Learn by making.</h2><p>Clear learning outcomes, practical projects and an accessible learning experience. Details will be announced once approved.</p></div><Catalogue result={result}/></section>
    <section className="ac-wrap ac-section" id="portfolio"><div className="ac-section-head"><div><span className="ac-kicker">Selected work</span><h2 className="ac-display">Before the lesson,<br/>the work.</h2></div><p>Existing professional campaigns from Rahul’s portfolio, not student results or approved teaching materials.</p></div><div className="ac-proof-grid">{works.map(work=><article className="ac-proof-card" key={work.id}><Link href="/#work" aria-label={`See ${work.title} on the original portfolio`}>{work.coverUrl?<Image src={work.coverUrl} alt={`${work.title} campaign cover`} width={336} height={486} loading="lazy" unoptimized/>:<div className="ac-proof-placeholder" style={{background:work.poster}}/>}<div className="ac-proof-caption"><span>{work.developer}</span><h3>{work.title}</h3></div></Link></article>)}</div><div className="ac-actions ac-proof-tail"><Link href="/#work" className="ac-button ac-secondary">See original portfolio</Link><Link className="ac-textlink" href="/#contact">Contact Rahul</Link></div></section>
    <section className="ac-wrap ac-section ac-about" id="about">{portrait&&<figure><Image src={portrait} alt="Portrait of Rahul Jakhar" loading="lazy" width={1173} height={1606} unoptimized/><figcaption>Rahul Jakhar · Portfolio portrait</figcaption></figure>}<div><span className="ac-kicker">Your instructor</span><h2 className="ac-display">From the work<br/>to the classroom.</h2><p>Rahul’s real estate and filmmaking portfolio anchors the learning concept. Explore his professional story alongside the academy development.</p><Link className="ac-button ac-secondary" href="/#profile">Meet Rahul</Link></div></section>
  </>;
}
