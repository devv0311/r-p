import Link from "next/link";
import { notFound } from "next/navigation";
import { commerceConfig } from "@/lib/academy/commerce-server";
import { getCourseOutline } from "@/lib/academy/catalogue";
export default async function CourseDetail({params}:{params:Promise<{slug:string}>}){
  const {slug}=await params;
  const data=await getCourseOutline(slug);
  if(!data)notFound();
  const {course,modules}=data;
  const testCheckout=Boolean(commerceConfig()&&course.slug.startsWith("synthetic-commerce-"));
  return <section className="ac-wrap ac-page"><Link href="/academy/courses" className="ac-textlink">← Course library</Link><div className="ac-detailgrid"><article><span className="ac-kicker">Course outline</span><h1 className="ac-display">{course.title}</h1><p className="ac-lede">{course.summary}</p>{course.description&&<p className="ac-preserve">{course.description}</p>}<h2 className="ac-display ac-section-title">Curriculum</h2>{modules.length===0?<p>Curriculum details are not available.</p>:modules.map(m=><details className="ac-module" key={m.id}><summary>{m.title}<span>{m.lessons.length} lessons</span></summary>{m.lessons.map(l=><div className="ac-lesson-row" key={l.id}><span>{l.title}{l.is_preview&&<small className="ac-accent"> · Preview planned</small>}</span><span className="ac-data">{l.duration_seconds===null?"—":`${Math.floor(l.duration_seconds/60)}:${String(l.duration_seconds%60).padStart(2,"0")}`}</span></div>)}</details>)}</article><aside className="ac-purchase"><span className="ac-kicker">Course access</span>{testCheckout?<><h2 className="ac-display">Test enrolment</h2><p>Isolated synthetic course and hosted test checkout. No real purchase or card information.</p><Link href={"/academy/checkout/"+course.id} className="ac-button ac-primary">Review test checkout</Link></>:<><h2 className="ac-display">Not open for enrolment</h2><p>Seller, price, access duration and checkout are not configured. No payment can be made.</p><button className="ac-button" disabled>Enrolment unavailable</button></>}<Link className="ac-textlink" href="/academy/courses">Browse course library</Link></aside></div></section>
}
