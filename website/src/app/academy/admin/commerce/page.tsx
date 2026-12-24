import Link from "next/link";
import {notFound} from "next/navigation";
import {randomUUID} from "node:crypto";
import {commerceConfig} from "@/lib/academy/commerce-server";
import {requireAcademyUser} from "@/lib/academy/auth-server";
import {commerceState,moneyLabel,obj} from "@/lib/academy/commerce-contract";
import {UUID} from "@/lib/academy/input";
export const dynamic="force-dynamic";
const issueLabels:Record<string,string>={amount_or_currency_mismatch:"Provider amount/currency mismatch",late_capture:"Late capture requires operator review",disputed:"Disputed payment",payment_identity_mismatch:"Payment identity mismatch"};
export default async function CommerceStudio({searchParams}:{searchParams:Promise<{notice?:string}>}){
 if(!commerceConfig())notFound();
 const {client}=await requireAcademyUser("/academy/admin/commerce");
 const status=await client.rpc("academy_staff_commerce_status");if(status.error||!obj(status.data)||!Array.isArray(status.data.orders))notFound();
 const canRefund=status.data.can_refund===true;
 const rows=status.data.orders.filter((r:unknown)=>obj(r)&&typeof r.id==="string"&&UUID.test(r.id)&&typeof r.title==="string"&&typeof r.total_minor==="number"&&typeof r.currency==="string"&&typeof r.state==="string"&&commerceState[r.state]&&Array.isArray(r.issues)) as Array<{id:string;title:string;total_minor:number;currency:string;state:string;issues:string[];bound:boolean;refund_pending:boolean;refunded_minor:number}>;
 const notice=(await searchParams).notice;
 return <div className="ac-wrap ac-page ac-workspace">
 <Link className="ac-textlink" href="/academy/admin">← Staff workspace</Link>
 <header className="ac-page-head"><span className="ac-kicker">Local commerce operations</span><h1 className="ac-display">Reconciliation.</h1><p>Only synthetic orders. Compare the authoritative provider state with the immutable order ledger; ordinary staff cannot initiate a refund.</p></header>
 {notice==="checked"&&<p role="status">Provider checked. The verified ledger is shown below.</p>}{notice==="awaiting"&&<p role="status">Operation needs reconciliation; no client-side success assumed.</p>}
 <p className="ac-demo-banner">{canRefund?"Synthetic refund approver gate enabled. Only test refunds are possible.":"Refund initiation is locked for this account."}</p>
 {rows.length?<div className="ac-grid2">{rows.map(r=><article className="ac-box ac-payment-card" key={r.id}><span className="ac-kicker">{commerceState[r.state]}</span><h2>{r.title}</h2><p className="ac-commerce-total">{moneyLabel(r.total_minor,r.currency)}</p><p className="ac-small ac-data">{r.id}</p>
 {r.issues.length?<ul className="ac-reconciliation-list">{r.issues.map(x=><li key={x}>{issueLabels[x]??"Manual review required"}</li>)}</ul>:<p className="ac-small">No reconciliation exceptions recorded.</p>}
 {r.refunded_minor>0&&<p>Verified refunds: {moneyLabel(r.refunded_minor,r.currency)}</p>}{r.refund_pending&&<p role="status">Refund request awaits reconciliation.</p>}
 {!r.bound&&<p>Order reserved; provider binding not yet complete. Learner must resume checkout.</p>}
 {r.bound&&<form method="post" action="/academy/commerce/reconcile"><input name="order" type="hidden" value={r.id}/><input name="from" type="hidden" value="staff"/><button className="ac-button ac-secondary">Reconcile verified status</button></form>}
 {canRefund&&(r.state==="paid"||r.refund_pending)&&r.bound&&<form className="ac-commerce-refund" method="post" action="/academy/commerce/refund"><input name="order" type="hidden" value={r.id}/><input name="request" type="hidden" value={randomUUID()}/><label><input type="checkbox" name="confirm" value="synthetic-only" required/> Confirm remaining synthetic refund only.</label><button className="ac-button ac-secondary">Request test refund</button></form>}
 </article>)}</div>:<div className="ac-empty"><h2>No test orders yet.</h2></div>}
 </div>;
}
