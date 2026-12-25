import Link from "next/link";
import {notFound} from "next/navigation";
import {commerceConfig,ownPaymentRecords} from "@/lib/academy/commerce-server";
import {requireAcademyUser} from "@/lib/academy/auth-server";
import {PaymentRecordCard} from "@/components/academy/PaymentRecordCard";
export const dynamic="force-dynamic";
export default async function OrdersPage(){
 if(!commerceConfig())notFound();
 const {client}=await requireAcademyUser("/academy/orders");
 const records=await ownPaymentRecords(client);
 return <div className="ac-wrap ac-page ac-workspace"><header className="ac-page-head"><span className="ac-kicker">Your academy</span><h1 className="ac-display">Order history</h1><p>Review your own synthetic transactions. No actual payment or tax invoice is generated.</p></header>
 <div className="ac-commerce-actions"><Link className="ac-button ac-secondary" href="/academy/learn">My learning</Link><Link className="ac-textlink" href="/academy/courses">Course library</Link></div>
 {records.length?<div className="ac-grid2">{records.map((r,index)=><PaymentRecordCard key={r.id+"-"+index} record={r}/>)}</div>:<div className="ac-empty"><h2>No orders on this account yet.</h2><Link className="ac-textlink" href="/academy/courses">Explore the course library</Link></div>}
 </div>;
}
