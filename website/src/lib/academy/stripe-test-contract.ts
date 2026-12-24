// Stripe Checkout test-only adapter contract. Pinned to the documented
// 2026-11-18.endive REST API; never accepts live objects/credentials.
import {UUID} from "./input";
import {obj,stripeCheckoutPattern,stripePaymentPattern,stripeRefundPattern,type CommerceOrder,type SandboxSnapshot} from "./commerce-contract";
export const STRIPE_VERSION="2026-11-18.endive";
const stripeChargePattern=/^ch_[A-Za-z0-9]{8,180}$/;
const testId=(x:unknown,p:RegExp):x is string=>typeof x==="string"&&p.test(x);
// Stripe Refund objects can omit livemode. The enclosing event or bound
// PaymentIntent and Charge must establish test mode before using a refund.
const refundMode=(value:unknown)=>value===undefined||value===false;
const int=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0&&x<=1000000000;
const currency=(x:unknown)=>typeof x==="string"&&["inr","usd","aed"].includes(x);
type Session={id:string;reference:string;amount:number;currency:string;status:"open"|"complete"|"expired";paymentStatus:"paid"|"unpaid";paymentId:string|null;url:string|null};
export function stripeCheckoutCreate(order:CommerceOrder,origin:string){
 const params=new URLSearchParams({
 mode:"payment",ui_mode:"hosted_page",client_reference_id:order.order_id,
 "line_items[0][price_data][currency]":order.currency.toLowerCase(),
 "line_items[0][price_data][unit_amount]":String(order.amount_minor),
 "line_items[0][price_data][product_data][name]":"Synthetic Academy Checkout Test",
 "line_items[0][quantity]":"1","metadata[academy_reference]":order.order_id,
 "payment_intent_data[metadata][academy_reference]":order.order_id,
 "allowed_payment_method_types[0]":"card","automatic_tax[enabled]":"false",
 "adaptive_pricing[enabled]":"false",
 success_url:origin+"/academy/orders/"+order.order_id,
 cancel_url:origin+"/academy/orders/"+order.order_id,
 });
 return params;
}
export function stripeSession(x:unknown):Session|null{
 if(!obj(x)||x.object!=="checkout.session"||x.livemode!==false||!testId(x.id,stripeCheckoutPattern)||typeof x.client_reference_id!=="string"||!UUID.test(x.client_reference_id)||x.mode!=="payment"||x.ui_mode!=="hosted_page"||!obj(x.metadata)||x.metadata.academy_reference!==x.client_reference_id||
 !int(x.amount_total)||x.amount_total<1||x.amount_subtotal!==x.amount_total||!currency(x.currency)||
 !["open","complete","expired"].includes(String(x.status))||!["paid","unpaid"].includes(String(x.payment_status))||
 !(x.payment_intent===null||testId(x.payment_intent,stripePaymentPattern))||!(x.url===null||typeof x.url==="string"))return null;
 if(x.payment_status==="paid"&&(x.status!=="complete"||x.payment_intent===null))return null;
 return {id:x.id,reference:x.client_reference_id,amount:x.amount_total,currency:String(x.currency).toUpperCase(),status:x.status as Session["status"],paymentStatus:x.payment_status as Session["paymentStatus"],paymentId:x.payment_intent as string|null,url:x.url as string|null};
}
export function safeStripeCheckoutUrl(value:unknown,sessionId:string){
 if(typeof value!=="string"||value.length>8192||!stripeCheckoutPattern.test(sessionId))return null;
 try{
  const url=new URL(value);
  const validPath=url.pathname==="/c/pay/"+sessionId||url.pathname==="/g/pay/"+sessionId;
  return url.origin==="https://checkout.stripe.com"&&validPath&&!url.username&&!url.password&&!url.port&&!url.search?url.toString():null;
 }catch{return null;}
}
export function stripeCheckoutSnapshot(session:Session,pi:unknown=null,charge:unknown=null,refundList:unknown=null):SandboxSnapshot|null{
 const shape:SandboxSnapshot={checkout_id:session.id,reference:session.reference,amount_minor:session.amount,currency:session.currency,test:true,state:session.status==="expired"?"expired":"pending",payment_id:null,refunds:[]};
 if(session.paymentStatus!=="paid"){
   // Card decline stays retryable on open Checkout. Only terminal failed
   // PaymentIntent on completed/unpaid session is considered failed.
   if(session.status==="complete"&&obj(pi)&&pi.object==="payment_intent"&&pi.id===session.paymentId&&pi.livemode===false&&obj(pi.metadata)&&pi.metadata.academy_reference===session.reference&&["requires_payment_method","canceled"].includes(String(pi.status)))shape.state="failed";
   return shape;
 }
 if(!obj(pi)||pi.object!=="payment_intent"||pi.livemode!==false||pi.id!==session.paymentId||pi.status!=="succeeded"||
   pi.amount!==session.amount||pi.amount_received!==session.amount||pi.currency!==session.currency.toLowerCase()||!obj(pi.metadata)||pi.metadata.academy_reference!==session.reference||!testId(pi.latest_charge,stripeChargePattern))return null;
 if(!obj(charge)||charge.id!==pi.latest_charge||charge.object!=="charge"||charge.livemode!==false||charge.payment_intent!==pi.id||
 charge.paid!==true||charge.captured!==true||charge.amount!==session.amount||charge.amount_captured!==session.amount||charge.currency!==session.currency.toLowerCase()||
 typeof charge.disputed!=="boolean"||!int(charge.amount_refunded)||charge.amount_refunded>session.amount)return null;
 if(!obj(refundList)||refundList.object!=="list"||refundList.has_more!==false||!Array.isArray(refundList.data)||refundList.data.length>50)return null;
 const refs:SandboxSnapshot["refunds"]=[],seen=new Set<string>();
 for(const r of refundList.data){
  if(!obj(r)||r.object!=="refund"||!refundMode(r.livemode)||!testId(r.id,stripeRefundPattern)||seen.has(r.id)||r.payment_intent!==pi.id||r.charge!==charge.id||
    r.currency!==session.currency.toLowerCase()||!int(r.amount)||r.amount<=0||r.amount>session.amount||!["pending","requires_action","succeeded","failed","canceled"].includes(String(r.status)))return null;
  seen.add(r.id);refs.push({id:r.id,amount_minor:r.amount,state:r.status==="succeeded"?"succeeded":["failed","canceled"].includes(String(r.status))?"failed":"pending"});
 }
 if(refs.filter(r=>r.state==="succeeded").reduce((sum,r)=>sum+r.amount_minor,0)!==charge.amount_refunded)return null;
 return {...shape,state:charge.disputed?"disputed":"paid",payment_id:session.paymentId,refunds:refs.sort((a,b)=>a.id.localeCompare(b.id))};
}
export function parseStripeEvent(raw:unknown):{id:string;checkout:string|null;payment:string|null;charge:string|null}|null{
 if(!obj(raw)||raw.object!=="event"||raw.livemode!==false||raw.account||typeof raw.id!=="string"||!/^evt_[A-Za-z0-9]{8,160}$/.test(raw.id)||typeof raw.type!=="string"||!obj(raw.data)||!obj(raw.data.object))return null;
 const o=raw.data.object;
 const refundEvent=["refund.created","refund.updated","refund.failed"].includes(raw.type);
 if(refundEvent?o.object!=="refund"||!refundMode(o.livemode):o.livemode!==false)return null;
 if(["checkout.session.completed","checkout.session.async_payment_succeeded","checkout.session.async_payment_failed","checkout.session.expired"].includes(raw.type)&&o.object==="checkout.session"&&testId(o.id,stripeCheckoutPattern))return {id:raw.id,checkout:o.id,payment:null,charge:null};
 if(["payment_intent.succeeded","payment_intent.payment_failed","payment_intent.canceled"].includes(raw.type)&&o.object==="payment_intent"&&testId(o.id,stripePaymentPattern))return {id:raw.id,checkout:null,payment:o.id,charge:null};
 if(["charge.refunded","charge.dispute.created","charge.dispute.updated","charge.dispute.closed","refund.created","refund.updated","refund.failed"].includes(raw.type)){
  if(testId(o.payment_intent,stripePaymentPattern))return {id:raw.id,checkout:null,payment:o.payment_intent,charge:null};
  if(testId(o.charge,stripeChargePattern))return {id:raw.id,checkout:null,payment:null,charge:o.charge};
 }
 return null;
}
export function stripeRefundRequest(paymentId:string,amount:number,requestId:string,orderId:string){
 return new URLSearchParams({payment_intent:paymentId,amount:String(amount),"metadata[academy_reference]":orderId,"metadata[academy_refund_request]":requestId});
}
export function validateStripeRefundCreated(value:unknown,payment:string,amount:number,request:string,order:string,currencyCode:string){
 if(!obj(value)||value.object!=="refund"||!refundMode(value.livemode)||!testId(value.id,stripeRefundPattern)||value.payment_intent!==payment||value.amount!==amount||value.currency!==currencyCode.toLowerCase()||!obj(value.metadata)||value.metadata.academy_reference!==order||value.metadata.academy_refund_request!==request)return null;
 return value.id;
}
