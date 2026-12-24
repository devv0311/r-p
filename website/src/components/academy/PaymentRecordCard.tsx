import Link from "next/link";
import {commerceState,moneyLabel,type PaymentRecord} from "@/lib/academy/commerce-contract";
export function PaymentRecordCard({record}:{record:PaymentRecord}){
 return <article className="ac-box ac-payment-card">
  <div className="ac-commerce-actions"><span className="ac-kicker">Synthetic payment record</span><span className="ac-commerce-status">{commerceState[record.state]}</span></div>
  <h2>{record.title}</h2><p className="ac-commerce-total">{moneyLabel(record.total_minor,record.currency)}</p>
  <p className="ac-small">Created {new Date(record.created_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</p>
  {record.refunded_minor>0&&<p>Returned: {moneyLabel(record.refunded_minor,record.currency)}</p>}
  <Link className="ac-button ac-secondary" href={"/academy/orders/"+record.id}>View payment record</Link>
 </article>;
}
