// Razorpay Standard Payment Links, fixed test-key transport only. Raw provider
// objects have no reliable livemode field; require our exact synthetic
// reference and marker, and reject explicit live values if present.
import {UUID} from "./input";
import {obj,razorpayCheckoutPattern,razorpayPaymentPattern,razorpayRefundPattern,type CommerceOrder,type SandboxSnapshot} from "./commerce-contract";
const orderPattern=/^order_[A-Za-z0-9]{8,120}$/;
const disputePattern=/^disp_[A-Za-z0-9]{8,120}$/;
const match=(v:unknown,p:RegExp):v is string=>typeof v==="string"&&p.test(v);
const money=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=1000000000;
const currencies=["INR","USD","AED"];
const testObject=(v:Record<string,unknown>)=>v.livemode!==true;
type Link={id:string;reference:string;amount:number;currency:string;status:"created"|"paid"|"expired"|"cancelled";url:string;orderId:string|null;payments:string[];amountPaid:number};
type Capture={id:string;refunded:number};
export function razorpayLinkCreate(order:CommerceOrder){
 return {amount:order.amount_minor,currency:order.currency,accept_partial:false,description:"Synthetic Academy Checkout Test",reference_id:order.order_id,expire_by:Math.floor(Date.parse(order.created_at)/1000)+24*60*60,notify:{sms:false,email:false},reminder_enable:false,notes:{academy_reference:order.order_id,academy_test:"1"}};
}
export function safeRazorpayCheckoutUrl(input:unknown){
 if(typeof input!=="string"||input.length>512)return null;
 try{const u=new URL(input);return u.origin==="https://rzp.io"&&/^\/i\/[A-Za-z0-9_-]{4,120}$/.test(u.pathname)&&!u.username&&!u.password&&!u.search&&!u.hash?u.toString():null;}catch{return null;}
}
export function razorpayLink(raw:unknown):Link|null{
 if(!obj(raw)||!testObject(raw)||!match(raw.id,razorpayCheckoutPattern)||typeof raw.reference_id!=="string"||!UUID.test(raw.reference_id)||
 !obj(raw.notes)||raw.notes.academy_reference!==raw.reference_id||raw.notes.academy_test!=="1"||raw.accept_partial!==false||raw.upi_link===true||
 !money(raw.amount)||raw.amount<1||!money(raw.amount_paid)||typeof raw.currency!=="string"||!currencies.includes(raw.currency)||
 !["created","paid","expired","cancelled"].includes(String(raw.status))||!safeRazorpayCheckoutUrl(raw.short_url)||!obj(raw.notify)||raw.notify.sms!==false||raw.notify.email!==false||raw.reminder_enable!==false)return null;
 if(raw.amount_paid!==(raw.status==="paid"?raw.amount:0))return null;
 const orderId=match(raw.order_id,orderPattern)?raw.order_id:null;
 if(raw.order_id!==undefined&&raw.order_id!==null&&raw.order_id!==""&&!orderId)return null;
 const payments:string[]=[];
 if(raw.payments!==null&&raw.payments!==undefined){
  if(!Array.isArray(raw.payments)||raw.payments.length>1)return null;
  for(const p of raw.payments){
   if(!obj(p)||!testObject(p)||!match(p.payment_id,razorpayPaymentPattern)||p.status!=="captured"||p.amount!==raw.amount||(p.plink_id!==undefined&&p.plink_id!==raw.id))return null;
   payments.push(p.payment_id);
  }
 }
 if(raw.status==="paid"){if(!payments.length&&!orderId)return null;}else if(payments.length)return null;
 return {id:raw.id,reference:raw.reference_id,amount:raw.amount,currency:raw.currency,status:raw.status as Link["status"],url:safeRazorpayCheckoutUrl(raw.short_url)!,orderId,payments,amountPaid:raw.amount_paid};
}
export function razorpayLinkList(raw:unknown):Link[]|null{
 if(!obj(raw)||!testObject(raw)||!Array.isArray(raw.payment_links)||raw.payment_links.length>1)return null;
 const links:Link[]=[];for(const x of raw.payment_links){const link=razorpayLink(x);if(!link)return null;links.push(link);}return links;
}
// Paid link can return payments:[] in list responses. Use the exact linked
// order's authoritative payment collection only as a fallback. Refuse
// ambiguous/multiple captures, never sum separate customer payments.
export function razorpayOrderCaptureId(raw:unknown,link:Link):string|null{
 if(!link.orderId||!obj(raw)||!testObject(raw)||raw.entity!=="collection"||!Array.isArray(raw.items)||raw.items.length>50||raw.count!==raw.items.length)return null;
 const captures=raw.items.filter(p=>obj(p)&&p.captured===true&&["captured","refunded"].includes(String(p.status)));
 if(captures.length!==1||!obj(captures[0])||!match(captures[0].id,razorpayPaymentPattern)||captures[0].order_id!==link.orderId)return null;
 return captures[0].id;
}
export function razorpayCapture(raw:unknown,link:Link,paymentId:string):Capture|null{
 if(!obj(raw)||!testObject(raw)||raw.entity!=="payment"||raw.id!==paymentId||!match(raw.id,razorpayPaymentPattern)||raw.captured!==true||
 !["captured","refunded"].includes(String(raw.status))||raw.amount!==link.amount||raw.currency!==link.currency||!money(raw.amount_refunded)||raw.amount_refunded>link.amount||
 (link.orderId!==null&&raw.order_id!==link.orderId)||(!link.payments.includes(paymentId)&&!link.orderId))return null;
 return {id:raw.id,refunded:raw.amount_refunded};
}
export function razorpayRefundList(raw:unknown,link:Link,payment:Capture):SandboxSnapshot["refunds"]|null{
 if(!obj(raw)||!testObject(raw)||raw.entity!=="collection"||!Array.isArray(raw.items)||raw.items.length>50||raw.count!==raw.items.length)return null;
 const result:SandboxSnapshot["refunds"]=[],seen=new Set<string>();
 for(const r of raw.items){
  if(!obj(r)||!testObject(r)||r.entity!=="refund"||!match(r.id,razorpayRefundPattern)||seen.has(r.id)||r.payment_id!==payment.id||r.currency!==link.currency||!money(r.amount)||r.amount<1||r.amount>link.amount||!["processed","pending","failed"].includes(String(r.status)))return null;
  seen.add(r.id);result.push({id:r.id,amount_minor:r.amount,state:r.status==="processed"?"succeeded":r.status==="failed"?"failed":"pending"});
 }
 if(result.filter(r=>r.state==="succeeded").reduce((n,r)=>n+r.amount_minor,0)!==payment.refunded)return null;
 return result.sort((a,b)=>a.id.localeCompare(b.id));
}
// The documented disputes endpoint has time/pagination filters, not a
// payment-id filter. Use a bounded test-only window; any matching dispute
// pauses access until operator review. Incomplete lists fail closed.
export function razorpayHasDispute(raw:unknown,paymentId:string):boolean|null{
 if(!obj(raw)||!testObject(raw)||raw.has_more!==false)return null;
 if((raw.items===undefined||(Array.isArray(raw.items)&&raw.items.length===0))&&(raw.count===undefined||raw.count===0||raw.count==="0"))return false;
 if(!Array.isArray(raw.items)||raw.items.length>100||Number(raw.count)!==raw.items.length)return null;
 for(const d of raw.items)if(!obj(d)||!testObject(d)||d.entity!=="dispute"||!match(d.id,disputePattern)||!match(d.payment_id,razorpayPaymentPattern))return null;
 return raw.items.some(d=>obj(d)&&d.payment_id===paymentId);
}
export function razorpaySnapshot(link:Link,capture:Capture|null=null,refunds:SandboxSnapshot["refunds"]=[],disputed=false):SandboxSnapshot|null{
 if(link.status==="paid"&&!capture)return null;
 if(link.status!=="paid"&&(capture||refunds.length||disputed))return null;
 return {checkout_id:link.id,reference:link.reference,test:true,amount_minor:link.amount,currency:link.currency,state:link.status==="paid"?(disputed?"disputed":"paid"):link.status==="expired"?"expired":link.status==="cancelled"?"failed":"pending",payment_id:capture?.id??null,refunds};
}
export function parseRazorpayEvent(raw:unknown):{checkout:string|null;payment:string|null}|null{
 if(!obj(raw)||!testObject(raw)||raw.entity!=="event"||typeof raw.event!=="string"||!obj(raw.payload))return null;
 const entity=(key:string)=>{const x=raw.payload as Record<string,unknown>;const p=x[key];return obj(p)&&obj(p.entity)&&testObject(p.entity)?p.entity:null;};
 if(["payment_link.paid","payment_link.expired","payment_link.cancelled","payment_link.partially_paid"].includes(raw.event)){
  const link=entity("payment_link");if(link&&match(link.id,razorpayCheckoutPattern))return {checkout:link.id,payment:null};
 }
 if(["payment.captured","payment.failed","payment.authorized"].includes(raw.event)){
  const p=entity("payment");if(p&&match(p.id,razorpayPaymentPattern))return {checkout:null,payment:p.id};
 }
 if(["refund.created","refund.processed","refund.failed"].includes(raw.event)){
  const r=entity("refund");if(r&&match(r.payment_id,razorpayPaymentPattern))return {checkout:null,payment:r.payment_id};
 }
 if(["payment.dispute.created","payment.dispute.won","payment.dispute.lost","payment.dispute.closed","payment.dispute.under_review","payment.dispute.action_required"].includes(raw.event)){
  const d=entity("dispute");if(d&&match(d.payment_id,razorpayPaymentPattern))return {checkout:null,payment:d.payment_id};
 }
 return null;
}
export function razorpayRefundRequest(amount:number,requestId:string,orderId:string){
 return {amount,speed:"normal",receipt:requestId,notes:{academy_reference:orderId,academy_refund_request:requestId,academy_test:"1"}};
}
export function validateRazorpayRefundCreated(raw:unknown,paymentId:string,amount:number,requestId:string,orderId:string,currency:string){
 if(!obj(raw)||!testObject(raw)||raw.entity!=="refund"||!match(raw.id,razorpayRefundPattern)||raw.payment_id!==paymentId||raw.amount!==amount||raw.currency!==currency||raw.receipt!==requestId||!obj(raw.notes)||raw.notes.academy_reference!==orderId||raw.notes.academy_refund_request!==requestId||raw.notes.academy_test!=="1")return null;
 return raw.id;
}
