import Link from "next/link";
import {notFound} from "next/navigation";
import {commerceConfig,ownPaymentRecords} from "@/lib/academy/commerce-server";
import {requireAcademyUser} from "@/lib/academy/auth-server";
import {UUID} from "@/lib/academy/input";
import {commerceState,moneyLabel} from "@/lib/academy/commerce-contract";
import PrintPaymentRecord from "@/components/academy/PrintPaymentRecord";
export const dynamic="force-dynamic";
export default async function OrderPage({params,searchParams}:{params:Promise<{orderId:string}>;searchParams:Promise<{notice?:string}>}){
 const {orderId}=await params;if(!commerceConfig()||!UUID.test(orderId))notFound();
 const {client}=await requireAcademyUser(("/academy/orders/"+orderId) as `/academy/orders/${string}`);
 const records=await ownPaymentRecords(client,orderId);const record=records.find(r=>r.id===orderId);if(!record)notFound();
 const access=await client.rpc("academy_has_course_access",{p_course_id:record.course_id});
 const notice=(await searchParams).notice;
 return <div className="ac-wrap ac-page ac-workspace ac-payment-print"><Link className="ac-textlink ac-no-print" href="/academy/orders">← Order history</Link>
 <header className="ac-page-head"><span className="ac-kicker">Synthetic payment record / not a tax invoice</span><h1 className="ac-display">{commerceState[record.state]}.</h1><p>{record.title}</p></header>
 <div className="ac-detailgrid"><article className="ac-box"><h2>Payment details</h2><dl className="ac-commerce-details">
 <div><dt>Order reference</dt><dd className="ac-data">{record.id}</dd></div>
 <div><dt>Created</dt><dd>{new Date(record.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</dd></div>
 {record.paid_at&&<div><dt>Capture recorded</dt><dd>{new Date(record.paid_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</dd></div>}
 <div><dt>Course</dt><dd>{record.title}</dd></div>
 <div><dt>Access term</dt><dd>{record.access_days===null?"No fixed expiry (fixture)":record.access_days+" days"}</dd></div>
 </dl><p className="ac-small">This immutable payment record is for local development testing only. It is not a commercial receipt or a legal tax invoice.</p>
 {record.paid_at&&<PrintPaymentRecord/>}</article>
 <aside className="ac-box"><h2>Amount summary</h2><dl className="ac-commerce-details"><div><dt>Subtotal</dt><dd>{moneyLabel(record.subtotal_minor,record.currency)}</dd></div><div><dt>Test tax</dt><dd>{moneyLabel(record.tax_minor,record.currency)}</dd></div><div><dt>Order total</dt><dd className="ac-commerce-total">{moneyLabel(record.total_minor,record.currency)}</dd></div><div><dt>Verified refunds</dt><dd>{moneyLabel(record.refunded_minor,record.currency)}</dd></div></dl>
 {notice==="awaiting"&&<p role="status">The payment provider or reservation needs reconciliation. Do not assume that payment succeeded.</p>}
 {notice==="checked"&&<p role="status">Provider status checked against the server-side ledger.</p>}
 <div className="ac-commerce-actions ac-no-print">
 {access.data===true&&<Link className="ac-button ac-primary" href={"/academy/learn/"+record.course_id}>Continue learning</Link>}
 {record.managed&&<form method="post" action="/academy/commerce/reconcile"><input type="hidden" name="order" value={orderId}/><button className="ac-button ac-secondary">Check payment status</button></form>}
 {record.state==="pending"&&record.managed&&<Link className="ac-textlink" href={"/academy/checkout/"+record.course_id}>Resume test checkout</Link>}
 </div></aside></div></div>;
}
