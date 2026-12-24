import Link from "next/link";
import {notFound} from "next/navigation";
import {commerceConfig} from "@/lib/academy/commerce-server";
import {requireAcademyUser} from "@/lib/academy/auth-server";
import {UUID} from "@/lib/academy/input";
import {moneyLabel,obj} from "@/lib/academy/commerce-contract";

export const dynamic="force-dynamic";
export default async function CheckoutPage({params,searchParams}:{params:Promise<{courseId:string}>;searchParams:Promise<{notice?:string}>}){
 const {courseId}=await params;
 const cfg=commerceConfig();if(!cfg||!UUID.test(courseId))notFound();
 const {client}=await requireAcademyUser("/academy/checkout/"+courseId as `/academy/checkout/${string}`);
 const result=await client.from("academy_courses").select("id,slug,title,summary").eq("id",courseId).eq("status","published").maybeSingle();
 if(result.error||!result.data||!String(result.data.slug).startsWith("synthetic-commerce-"))notFound();
 const course=result.data;
 const access=await client.rpc("academy_has_course_access",{p_course_id:courseId});
 if(access.error)throw Error("Could not verify course access.");
 const price=await client.from("academy_prices").select("id").eq("course_id",courseId).eq("active",true).limit(20);
 const quotes=[];
 if(!access.data&&!price.error)for(const p of price.data??[]){
   const quote=await client.rpc("academy_checkout_quote",{p_course_id:courseId,p_price_id:p.id});
   if(!quote.error&&obj(quote.data)&&quote.data.course_id===courseId&&quote.data.price_id===p.id&&
      typeof quote.data.amount_minor==="number"&&Number.isSafeInteger(quote.data.amount_minor)&&quote.data.amount_minor>0&&
      typeof quote.data.currency==="string"&&["INR","AED","USD"].includes(quote.data.currency)&&
      (quote.data.access_days===null||typeof quote.data.access_days==="number"&&quote.data.access_days>0))quotes.push(quote.data);
 }
 return <div className="ac-wrap ac-page ac-workspace">
  <Link className="ac-textlink" href={"/academy/courses/"+course.slug}>← Course overview</Link>
  <header className="ac-page-head"><span className="ac-kicker">Isolated checkout / no real payment</span><h1 className="ac-display">Review enrolment.</h1><p>{course.title}</p></header>
  <div className="ac-detailgrid"><article className="ac-box"><h2>{course.title}</h2><p>{course.summary}</p><hr className="ac-divider"/><h3>Before you continue</h3><p>This is a synthetic payment test. The final price is read from the server; {cfg.provider==="stripe-test"?"Stripe-hosted test Checkout will open in its sandbox.":cfg.provider==="razorpay-test"?"Razorpay’s hosted test payment link opens in a new tab. Return to the Academy’s order history to check verified status.":"A hosted simulator will open on a separate local origin."} Never enter real payment or customer details.</p><p>Course access appears only after backend verification confirms a captured test payment.</p></article>
  <aside className="ac-box">
   <span className="ac-kicker">Order summary</span>
   {access.data?<><h2>Already enrolled</h2><Link className="ac-button ac-primary" href={"/academy/learn/"+courseId}>Continue learning</Link></>:quotes.length?quotes.map(q=><form className="ac-commerce-quote" method="post" action="/academy/commerce/checkout" target={cfg.provider==="razorpay-test"?"_blank":undefined} rel={cfg.provider==="razorpay-test"?"noopener":undefined} key={String(q.price_id)}>
    <p className="ac-commerce-total">{moneyLabel(Number(q.amount_minor),String(q.currency))}</p>
    <p>{q.access_days===null?"No fixed access expiry (test term)":String(q.access_days)+" days access (test term)"}</p>
    <p className="ac-small">Synthetic tax: 0. Not a commercial offer.</p>
    <input type="hidden" name="course" value={courseId}/><input type="hidden" name="price" value={String(q.price_id)}/>
    <button className="ac-button ac-primary" type="submit">Continue to test payment</button>
   </form>):<p>Test checkout is unavailable. An existing order or disabled test control may require review.</p>}
   {(await searchParams).notice==="unavailable"&&<p role="alert">Checkout could not be started. No payment has been taken. Check order history before retrying.</p>}
   <Link className="ac-textlink" href="/academy/orders">View order history</Link>
  </aside></div>
 </div>;
}
