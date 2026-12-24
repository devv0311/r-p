import "server-only";
import {createClient} from "@supabase/supabase-js";
import type {SupabaseClient} from "@supabase/supabase-js";
import {academyAuthClient} from "./auth-server";
import {sandboxCommerceConfig} from "./commerce-config";
import {parseCommerceOrder,parseSandboxSnapshot,parsePaymentRecords,safeSandboxCheckoutUrl,providerCheckoutId,refundIdPattern,stripePaymentPattern,stripeRefundPattern,razorpayPaymentPattern,razorpayRefundPattern,obj,type CommerceOrder,type SandboxSnapshot} from "./commerce-contract";
import {STRIPE_VERSION,stripeCheckoutCreate,stripeSession,stripeCheckoutSnapshot,safeStripeCheckoutUrl,stripeRefundRequest,validateStripeRefundCreated} from "./stripe-test-contract";
import {razorpayLinkCreate,razorpayLink,razorpayLinkList,razorpayOrderCaptureId,razorpayCapture,razorpayRefundList,razorpayHasDispute,razorpaySnapshot,razorpayRefundRequest,validateRazorpayRefundCreated} from "./razorpay-test-contract";
import {sha256Hex} from "./commerce-signature";
import {UUID} from "./input";

export const commerceConfig=()=>sandboxCommerceConfig(process.env);
type Config=NonNullable<ReturnType<typeof commerceConfig>>;
export const COMMERCE_HEADERS={"Cache-Control":"private, no-store, max-age=0","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
export async function commerceIdentity(cfg:Config){
 const client=await academyAuthClient();
 const {data,error}=await client.auth.getUser();
 if(error||!data.user||!cfg.auth.localTest)return null;
 return {client,user:data.user};
}
function adapter(cfg:Config){
 return createClient(cfg.auth.url,cfg.auth.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)})}});
}
async function gateway(cfg:Config,path:string,body?:object){
 if(cfg.provider!=="local-sandbox")throw Error("Local simulator required");
 const result=await fetch(cfg.gateway+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+cfg.secret,"Content-Type":"application/json"},
 ...(body?{body:JSON.stringify(body)}:{}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
 if(!result.ok)throw Error("Sandbox gateway unavailable");
 return result.json() as Promise<unknown>;
}
async function stripeRequest(cfg:Config,path:string,body?:URLSearchParams,idempotency?:string){
 if(cfg.provider!=="stripe-test"||cfg.gateway!=="https://api.stripe.com")throw Error("Stripe test required");
 const result=await fetch(cfg.gateway+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+cfg.secret,"Stripe-Version":STRIPE_VERSION,
 ...(body?{"Content-Type":"application/x-www-form-urlencoded"}:{}),...(idempotency?{"Idempotency-Key":idempotency}:{})},
 ...(body?{body}:{}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!result.ok)throw Error("Stripe test provider unavailable");
 return result.json() as Promise<unknown>;
}
async function razorpayRequest(cfg:Config,path:string,body?:object,idempotency?:string){
 if(cfg.provider!=="razorpay-test"||cfg.gateway!=="https://api.razorpay.com"||!cfg.keyId||!/^rzp_test_/.test(cfg.keyId))throw Error("Razorpay test required");
 const result=await fetch(cfg.gateway+path,{method:body?"POST":"GET",headers:{Authorization:"Basic "+Buffer.from(cfg.keyId+":"+cfg.secret).toString("base64"),
 ...(body?{"Content-Type":"application/json"}:{}),...(idempotency?{"X-Refund-Idempotency":idempotency}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!result.ok)throw Error("Razorpay test provider unavailable");
 return result.json() as Promise<unknown>;
}
const safeRetry=(created:string)=>Date.now()-Date.parse(created)<23*60*60*1000;
async function createOrResume(cfg:Config,order:CommerceOrder){
 if(order.provider!==cfg.provider)throw Error("Provider mismatch");
 if(cfg.provider==="stripe-test"){
   if(!order.checkout_id&&!safeRetry(order.created_at))throw Error("Old reservation needs operator reconciliation");
   const raw=order.checkout_id?await stripeRequest(cfg,"/v1/checkout/sessions/"+order.checkout_id):
     await stripeRequest(cfg,"/v1/checkout/sessions",stripeCheckoutCreate(order,cfg.origin),"academy-checkout-"+order.order_id);
   const session=stripeSession(raw);
   if(!session||session.reference!==order.order_id||session.amount!==order.amount_minor||session.currency!==order.currency||
     (order.checkout_id&&session.id!==order.checkout_id))throw Error("Stripe test snapshot mismatch");
   const url=session.status==="open"?safeStripeCheckoutUrl(session.url,session.id):null;
   if(session.status==="open"&&!url)throw Error("Invalid Stripe test checkout URL");
   return {id:session.id,amount:session.amount,currency:session.currency,url};
 }
 if(cfg.provider==="razorpay-test"){
   const find=async()=>{const list=razorpayLinkList(await razorpayRequest(cfg,"/v1/payment_links?"+new URLSearchParams({reference_id:order.order_id})));if(!list)throw Error("Ambiguous payment-link reference");return list[0]??null;};
   let link=order.checkout_id?razorpayLink(await razorpayRequest(cfg,"/v1/payment_links/"+order.checkout_id)):await find();
   if(!link&&!order.checkout_id){
    if(!safeRetry(order.created_at))throw Error("Old link reservation needs reconciliation");
    try{link=razorpayLink(await razorpayRequest(cfg,"/v1/payment_links",razorpayLinkCreate(order)));}catch{
     // Razorpay enforces a unique reference_id, so concurrent create or an
     // uncertain response is resolved by the exact durable reference.
     link=await find();
    }
   }
   if(!link||link.reference!==order.order_id||link.amount!==order.amount_minor||link.currency!==order.currency||(order.checkout_id&&link.id!==order.checkout_id))throw Error("Razorpay test snapshot mismatch");
   return {id:link.id,amount:link.amount,currency:link.currency,url:link.status==="created"?link.url:null};
 }
 const created=await gateway(cfg,"/v1/checkouts",{reference:order.order_id,amount_minor:order.amount_minor,currency:order.currency,test:true});
 const snapshot=parseSandboxSnapshot(created);
 if(!snapshot||snapshot.reference!==order.order_id||snapshot.amount_minor!==order.amount_minor||snapshot.currency!==order.currency||
   (order.checkout_id&&snapshot.checkout_id!==order.checkout_id)||!obj(created))throw Error("Gateway snapshot mismatch");
 const url=safeSandboxCheckoutUrl(created.url,cfg.gateway,snapshot.checkout_id);
 if(!url)throw Error("Invalid hosted checkout");
 return {id:snapshot.checkout_id,amount:snapshot.amount_minor,currency:snapshot.currency,url:snapshot.state==="pending"?url:null};
}
export async function beginCheckout(cfg:Config,client:SupabaseClient,course:string,price:string){
 const response=await client.rpc("academy_sandbox_reserve_checkout",{p_course:course,p_price:price,p_capability:cfg.capability});
 const order=response.error?null:parseCommerceOrder(response.data);
 if(!order)throw Error("Checkout could not be reserved");
 try{
   const hosted=await createOrResume(cfg,order);
   const bound=await adapter(cfg).rpc("academy_sandbox_bind_checkout",{p_capability:cfg.capability,p_order:order.order_id,p_checkout:hosted.id,p_amount:hosted.amount,p_currency:hosted.currency});
   if(bound.error||!parseCommerceOrder(bound.data))throw Error("Checkout binding failed");
   return {orderId:order.order_id,url:hosted.url};
 }catch{return {orderId:order.order_id,url:null};}
}
export async function lookupCheckout(cfg:Config,orderId:string|null,checkout:string|null){
 const r=await adapter(cfg).rpc("academy_sandbox_lookup",{p_capability:cfg.capability,p_order:orderId,p_checkout:checkout});
 if(r.error)throw Error("Order lookup unavailable");
 return parseCommerceOrder(r.data);
}
async function verifiedSnapshot(cfg:Config,order:CommerceOrder){
 if(order.provider!==cfg.provider||!order.checkout_id||!providerCheckoutId(cfg.provider,order.checkout_id))throw Error("Order not bound");
 if(cfg.provider==="stripe-test"){
  const session=stripeSession(await stripeRequest(cfg,"/v1/checkout/sessions/"+order.checkout_id));
  if(!session||session.id!==order.checkout_id||session.reference!==order.order_id)throw Error("Stripe identity mismatch");
  const pi=session.paymentId&&(session.paymentStatus==="paid"||session.status==="complete")?await stripeRequest(cfg,"/v1/payment_intents/"+session.paymentId):null;
  let charge:unknown=null,refunds:unknown=null;
  if(session.paymentStatus==="paid"){
   if(!obj(pi)||typeof pi.latest_charge!=="string"||!/^ch_[A-Za-z0-9]{8,180}$/.test(pi.latest_charge))throw Error("Stripe charge missing");
   [charge,refunds]=await Promise.all([stripeRequest(cfg,"/v1/charges/"+pi.latest_charge),stripeRequest(cfg,"/v1/refunds?"+new URLSearchParams({payment_intent:session.paymentId??"",limit:"50"}))]);
  }
  const snapshot=stripeCheckoutSnapshot(session,pi,charge,refunds);
  if(!snapshot)throw Error("Stripe test authoritative capture invalid");
  return snapshot;
 }
 if(cfg.provider==="razorpay-test"){
  const link=razorpayLink(await razorpayRequest(cfg,"/v1/payment_links/"+order.checkout_id));
  if(!link||link.id!==order.checkout_id||link.reference!==order.order_id)throw Error("Razorpay link identity mismatch");
  if(link.status!=="paid"){const snapshot=razorpaySnapshot(link);if(!snapshot)throw Error("Razorpay unpaid snapshot invalid");return snapshot;}
  const paymentId=link.payments[0]??(link.orderId?razorpayOrderCaptureId(await razorpayRequest(cfg,"/v1/orders/"+link.orderId+"/payments"),link):null);
  if(!paymentId)throw Error("Single captured Razorpay payment required");
  const payment=razorpayCapture(await razorpayRequest(cfg,"/v1/payments/"+paymentId),link,paymentId);
  if(!payment)throw Error("Razorpay capture mismatch");
  const [refundsRaw,disputesRaw]=await Promise.all([
   razorpayRequest(cfg,"/v1/payments/"+paymentId+"/refunds?count=51&skip=0"),
   razorpayRequest(cfg,"/v1/disputes?"+new URLSearchParams({from:String(Math.max(0,Math.floor(Date.parse(order.created_at)/1000)-300)),count:"100",skip:"0"}))
  ]);
  const refunds=razorpayRefundList(refundsRaw,link,payment),disputed=razorpayHasDispute(disputesRaw,payment.id);
  if(!refunds||disputed===null)throw Error("Razorpay refund/dispute state incomplete");
  const snapshot=razorpaySnapshot(link,payment,refunds,disputed);if(!snapshot)throw Error("Razorpay capture invalid");return snapshot;
 }
 const snapshot=parseSandboxSnapshot(await gateway(cfg,"/v1/checkouts/"+order.checkout_id));
 if(!snapshot||snapshot.reference!==order.order_id||snapshot.checkout_id!==order.checkout_id)throw Error("Provider identity mismatch");
 return snapshot;
}
export async function stripeEventOrder(cfg:Config,event:{checkout:string|null;payment:string|null;charge:string|null}){
 if(cfg.provider!=="stripe-test")throw Error("Stripe test required");
 if(event.checkout)return lookupCheckout(cfg,null,event.checkout);
 let payment=event.payment;
 if(!payment&&event.charge){
  const charge=await stripeRequest(cfg,"/v1/charges/"+event.charge);
  if(!obj(charge)||charge.livemode!==false||charge.id!==event.charge||typeof charge.payment_intent!=="string"||!stripePaymentPattern.test(charge.payment_intent))throw Error("Invalid charge identity");
  payment=charge.payment_intent;
 }
 if(!payment||!stripePaymentPattern.test(payment))return null;
 const sessions=await stripeRequest(cfg,"/v1/checkout/sessions?"+new URLSearchParams({payment_intent:payment,limit:"10"}));
 if(!obj(sessions)||sessions.has_more!==false||!Array.isArray(sessions.data))throw Error("Stripe checkout association unavailable");
 const matches=[];
 for(const raw of sessions.data){
  const s=stripeSession(raw);if(!s||s.paymentId!==payment)continue;
  const order=await lookupCheckout(cfg,null,s.id);
  if(order?.order_id===s.reference)matches.push(order);
 }
 if(matches.length>1)throw Error("Ambiguous Stripe checkout association");
 return matches[0]??null;
}
export async function razorpayEventOrder(cfg:Config,event:{checkout:string|null;payment:string|null}){
 if(cfg.provider!=="razorpay-test")throw Error("Razorpay test required");
 if(event.checkout)return lookupCheckout(cfg,null,event.checkout);
 if(!event.payment||!razorpayPaymentPattern.test(event.payment))return null;
 const known=await adapter(cfg).rpc("academy_sandbox_lookup_payment",{p_capability:cfg.capability,p_payment:event.payment});
 if(known.error)throw Error("Verified payment lookup failed");
 const existing=parseCommerceOrder(known.data);if(existing)return existing;
 const links=razorpayLinkList(await razorpayRequest(cfg,"/v1/payment_links?"+new URLSearchParams({payment_id:event.payment})));
 if(!links)throw Error("Razorpay payment-link association unavailable");
 const link=links[0];if(!link)return null;
 const order=await lookupCheckout(cfg,null,link.id);return order?.order_id===link.reference?order:null;
}
async function applySnapshot(cfg:Config,order:CommerceOrder,s:SandboxSnapshot,event:string,digest:string){
 const rec=await adapter(cfg).rpc("academy_sandbox_record_snapshot",{p_capability:cfg.capability,p_order:order.order_id,p_checkout:s.checkout_id,p_event:event,p_digest:digest,
  p_amount:s.amount_minor,p_currency:s.currency,p_state:s.state,p_payment:s.payment_id,p_refunds:s.refunds});
 if(rec.error||!["replayed","processed","needs_review"].includes(String(rec.data)))throw Error("Snapshot reconciliation rejected");
 return rec.data as string;
}
export async function reconcileCheckout(cfg:Config,order:CommerceOrder,event?:{id:string;digest:string}){
 const snapshot=await verifiedSnapshot(cfg,order);
 const digest=sha256Hex(JSON.stringify(snapshot));
 return applySnapshot(cfg,order,snapshot,event?.id??"reconcile_"+order.order_id.replaceAll("-","")+"_"+digest,event?.digest??digest);
}
export async function requestSandboxRefund(cfg:Config,client:SupabaseClient,orderId:string,requestId:string){
 const r=await client.rpc("academy_sandbox_reserve_refund",{p_capability:cfg.capability,p_order:orderId,p_request:requestId});
 if(r.error||!obj(r.data)||r.data.provider!==cfg.provider||typeof r.data.checkout_id!=="string"||!providerCheckoutId(cfg.provider,r.data.checkout_id)||
 typeof r.data.refund_id!=="string"||typeof r.data.request_id!=="string"||!UUID.test(r.data.request_id)||
 typeof r.data.amount_minor!=="number"||!Number.isSafeInteger(r.data.amount_minor)||r.data.amount_minor<=0||
 !["requested","pending","succeeded","failed"].includes(String(r.data.state)))throw Error("Refund unavailable");
 const order=await lookupCheckout(cfg,orderId,null);
 if(!order||order.checkout_id!==r.data.checkout_id)throw Error("Refund binding mismatch");
 if(r.data.state==="requested"||r.data.state==="pending"){
  if(cfg.provider==="stripe-test"){
   if(typeof r.data.payment_id!=="string"||!stripePaymentPattern.test(r.data.payment_id))throw Error("Payment reference unavailable");
   if(!stripeRefundPattern.test(r.data.refund_id)){
    if(r.data.refund_id!=="reservation-"+r.data.request_id||typeof r.data.created_at!=="string"||!safeRetry(r.data.created_at))throw Error("Refund reservation requires reconciliation");
    const raw=await stripeRequest(cfg,"/v1/refunds",stripeRefundRequest(r.data.payment_id,r.data.amount_minor,r.data.request_id,orderId),"academy-refund-"+r.data.request_id);
    const refund=validateStripeRefundCreated(raw,r.data.payment_id,r.data.amount_minor,r.data.request_id,orderId,order.currency);
    if(!refund)throw Error("Stripe refund mismatch");
    const bind=await adapter(cfg).rpc("academy_sandbox_bind_refund",{p_capability:cfg.capability,p_order:orderId,p_request:r.data.request_id,p_refund:refund,p_amount:r.data.amount_minor});
    if(bind.error||bind.data!==true)throw Error("Refund binding unavailable");
   }
  }else if(cfg.provider==="razorpay-test"){
   if(typeof r.data.payment_id!=="string"||!razorpayPaymentPattern.test(r.data.payment_id))throw Error("Payment reference unavailable");
   if(!razorpayRefundPattern.test(r.data.refund_id)){
    if(r.data.refund_id!=="reservation-"+r.data.request_id||typeof r.data.created_at!=="string"||!safeRetry(r.data.created_at))throw Error("Refund reservation requires reconciliation");
    const raw=await razorpayRequest(cfg,"/v1/payments/"+r.data.payment_id+"/refund",razorpayRefundRequest(r.data.amount_minor,r.data.request_id,orderId),r.data.request_id);
    const refund=validateRazorpayRefundCreated(raw,r.data.payment_id,r.data.amount_minor,r.data.request_id,orderId,order.currency);
    if(!refund)throw Error("Razorpay refund mismatch");
    const bind=await adapter(cfg).rpc("academy_sandbox_bind_refund",{p_capability:cfg.capability,p_order:orderId,p_request:r.data.request_id,p_refund:refund,p_amount:r.data.amount_minor});
    if(bind.error||bind.data!==true)throw Error("Refund binding unavailable");
   }
  }else{
   if(!refundIdPattern.test(r.data.refund_id))throw Error("Invalid sandbox refund");
   await gateway(cfg,"/v1/refunds",{checkout_id:r.data.checkout_id,id:r.data.refund_id,amount_minor:r.data.amount_minor,test:true});
  }
 }
 return reconcileCheckout(cfg,order);
}
export async function ownPaymentRecords(client:SupabaseClient,order:string|null=null){
 const r=await client.rpc("academy_my_payment_records",{p_order:order});
 if(r.error)throw Error("Payment records unavailable");
 const values=parsePaymentRecords(r.data);if(!values)throw Error("Payment record validation failed");
 return values;
}
export async function mayReconcile(client:SupabaseClient,order:string){
 const own=await ownPaymentRecords(client,order);
 if(own.some(r=>r.id===order&&r.managed))return true;
 const staff=await client.rpc("academy_staff_commerce_status");
 return !staff.error&&obj(staff.data)&&Array.isArray(staff.data.orders)&&staff.data.orders.some((r:unknown)=>obj(r)&&r.id===order);
}
export async function readBoundedBody(request:Request,limit:number){
 const reader=request.body?.getReader();if(!reader)throw Error("Missing body");
 const parts:Uint8Array[]=[];let length=0;
 try{for(;;){const next=await reader.read();if(next.done)break;length+=next.value.length;if(length>limit){await reader.cancel();throw Error("Body too large");}parts.push(next.value);}}
 finally{reader.releaseLock();}
 return Buffer.concat(parts,length);
}
export async function readCommerceForm(request:Request,cfg:Config){
 if(request.headers.get("origin")!==cfg.origin||!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))throw Error("Forbidden form");
 return new URLSearchParams((await readBoundedBody(request,4096)).toString("utf8"));
}
export function commerceRedirect(path:string){return new Response(null,{status:303,headers:{...COMMERCE_HEADERS,Location:path}});}
