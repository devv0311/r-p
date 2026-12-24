// Offline Stripe wire-contract fixture. The child Next process substitutes its
// exact fixed Stripe HTTPS origin with this private loopback server. No Stripe
// account, card details, external network, or real payment is involved.
import assert from "node:assert/strict";
import http from "node:http";
import {randomUUID,createHmac} from "node:crypto";
export const MOCK_STRIPE_KEY="sk_test_academy_offline_fixture_not_real";
export const MOCK_STRIPE_WEBHOOK="whsec_academy_offline_fixture_not_real";
const origin="http://127.0.0.1:3116",app="http://127.0.0.1:3115";
const id=prefix=>prefix+randomUUID().replaceAll("-","");
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export async function startStripeProviderMock(){
 assert.equal(process.env.ACADEMY_STRIPE_MOCK_TEST,"1");assert.ok(!process.env.VERCEL_ENV);
 const sessions=new Map(),refs=new Map(),refundKeys=new Map(),calls=[];
 const sessionOf=s=>({object:"checkout.session",id:s.id,livemode:false,client_reference_id:s.reference,metadata:{academy_reference:s.reference},mode:"payment",ui_mode:"hosted_page",amount_subtotal:s.amount,amount_total:s.amount,currency:s.currency,status:s.status,payment_status:s.paymentStatus,payment_intent:s.paymentId,url:s.status==="open"?"https://checkout.stripe.com/g/pay/"+s.id+"#offlinefixture":null});
 const intentOf=s=>({id:s.paymentId,object:"payment_intent",livemode:false,status:s.intentStatus,amount:s.amount,amount_received:s.paymentStatus==="paid"?s.amount:0,currency:s.currency,metadata:{academy_reference:s.reference},latest_charge:s.paymentStatus==="paid"?s.chargeId:null});
 const chargeOf=s=>({id:s.chargeId,object:"charge",livemode:false,payment_intent:s.paymentId,paid:true,captured:true,amount:s.amount,amount_captured:s.amount,currency:s.currency,disputed:s.disputed,amount_refunded:s.refunds.filter(r=>r.status==="succeeded").reduce((n,r)=>n+r.amount,0)});
 const byPayment=p=>[...sessions.values()].find(s=>s.paymentId===p),byCharge=c=>[...sessions.values()].find(s=>s.chargeId===c);
 const json=(r,data,status=200)=>{r.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});r.end(JSON.stringify(data));};
 async function body(req){let raw="";for await(const chunk of req){raw+=chunk.toString();if(raw.length>8192)throw Error("Oversized fixture form");}return new URLSearchParams(raw);}
 function setState(checkout,state){
  const s=sessions.get(checkout);assert.ok(s);
  if(state==="paid"||state==="disputed"){s.status="complete";s.paymentStatus="paid";s.intentStatus="succeeded";s.paymentId??=id("pi_");s.chargeId??=id("ch_");s.disputed=state==="disputed";}
  else if(state==="failed"){s.status="complete";s.paymentStatus="unpaid";s.intentStatus="requires_payment_method";s.paymentId??=id("pi_");}
  else if(state==="declined"){s.status="open";s.paymentStatus="unpaid";s.intentStatus="requires_payment_method";s.paymentId??=id("pi_");}
  else if(state==="expired"){s.status="expired";s.paymentStatus="unpaid";}
  else assert.fail("Unsupported fixture state");
  return sessionOf(s);
 }
 function refund(s,amount,metadata={},key=null){
  assert.ok(s&&s.paymentStatus==="paid"&&Number.isSafeInteger(amount)&&amount>0);
  if(key&&refundKeys.has(key)){const r=refundKeys.get(key);assert.equal(r.payment_intent,s.paymentId);assert.equal(r.amount,amount);return r;}
  assert.ok(s.refunds.reduce((sum,r)=>sum+r.amount,0)+amount<=s.amount);
  const r={object:"refund",id:id("re_"),payment_intent:s.paymentId,charge:s.chargeId,currency:s.currency,amount,status:"succeeded",metadata};s.refunds.push(r);if(key)refundKeys.set(key,r);return r;
 }
 async function emit(checkout,{type="checkout.session.completed",eventId=id("evt_"),badSignature=false,bodyOverride=null,live=false,timestamp=Math.floor(Date.now()/1000)}={}){
  const s=sessions.get(checkout);assert.ok(s);
  let object=sessionOf(s);
  if(type.startsWith("payment_intent."))object=intentOf(s);
  else if(type==="charge.refunded")object=chargeOf(s);
  else if(type.startsWith("charge.dispute."))object={object:"dispute",livemode:false,charge:s.chargeId};
  else if(type.startsWith("refund."))object=s.refunds.at(-1);
  const raw=bodyOverride??JSON.stringify({id:eventId,object:"event",livemode:live,type,data:{object}});
  const digest=createHmac("sha256",MOCK_STRIPE_WEBHOOK).update(timestamp+".").update(raw).digest("hex");
  const r=await fetch(app+"/api/academy/commerce/stripe",{method:"POST",headers:{"Content-Type":"application/json","Stripe-Signature":"t="+timestamp+",v1="+(badSignature?"0".repeat(64):digest)},body:raw,redirect:"manual",signal:AbortSignal.timeout(25000)});await r.body?.cancel();return {eventId,raw,status:r.status};
 }
 const server=http.createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,origin);
   if(req.headers.host!=="127.0.0.1:3116"||u.origin!==origin||req.headers.authorization!=="Bearer "+MOCK_STRIPE_KEY||req.headers["stripe-version"]!=="2026-11-18.endive")return json(res,{error:"denied"},403);
   const method=req.method;calls.push({method,path:u.pathname});
   if(method==="POST"&&u.pathname==="/v1/checkout/sessions"){
    const b=await body(req),ref=b.get("client_reference_id"),amount=Number(b.get("line_items[0][price_data][unit_amount]")),currency=b.get("line_items[0][price_data][currency]");
    if(!uuid.test(ref??"")||!Number.isSafeInteger(amount)||amount<1||!["usd","inr","aed"].includes(currency)||req.headers["idempotency-key"]!=="academy-checkout-"+ref||
     b.get("mode")!=="payment"||b.get("ui_mode")!=="hosted_page"||b.get("metadata[academy_reference]")!==ref||b.get("payment_intent_data[metadata][academy_reference]")!==ref||
     b.get("success_url")!==app+"/academy/orders/"+ref||b.get("cancel_url")!==app+"/academy/orders/"+ref||b.get("line_items[0][quantity]")!=="1"||b.get("automatic_tax[enabled]")!=="false"||b.get("adaptive_pricing[enabled]")!=="false"||b.get("line_items[0][price_data][product_data][name]")!=="Synthetic Academy Checkout Test"||b.get("allowed_payment_method_types[0]")!=="card"||b.has("payment_method_types[0]")||[...b.keys()].some(k=>/customer|email|card_number/.test(k)))return json(res,{error:"invalid fixture contract"},400);
    let s=refs.has(ref)?sessions.get(refs.get(ref)):null;
    if(s){if(s.amount!==amount||s.currency!==currency)return json(res,{error:"idempotency mismatch"},409);}
    else{s={id:id("cs_test_"),reference:ref,amount,currency,status:"open",paymentStatus:"unpaid",paymentId:null,chargeId:null,intentStatus:null,disputed:false,refunds:[]};sessions.set(s.id,s);refs.set(ref,s.id);}
    return json(res,sessionOf(s));
   }
   if(method==="GET"&&u.pathname==="/v1/checkout/sessions"){
    const s=byPayment(u.searchParams.get("payment_intent"));return json(res,{object:"list",has_more:false,data:s?[sessionOf(s)]:[]});
   }
   if(method==="GET"&&u.pathname.startsWith("/v1/checkout/sessions/")){
    const s=sessions.get(u.pathname.split("/").at(-1));return s?json(res,sessionOf(s)):json(res,{error:"missing"},404);
   }
   if(method==="GET"&&u.pathname.startsWith("/v1/payment_intents/")){
    const s=byPayment(u.pathname.split("/").at(-1));return s?json(res,intentOf(s)):json(res,{error:"missing"},404);
   }
   if(method==="GET"&&u.pathname.startsWith("/v1/charges/")){
    const s=byCharge(u.pathname.split("/").at(-1));return s?json(res,chargeOf(s)):json(res,{error:"missing"},404);
   }
   if(method==="GET"&&u.pathname==="/v1/refunds"){
    const s=byPayment(u.searchParams.get("payment_intent"));return json(res,{object:"list",has_more:false,data:s?.refunds??[]});
   }
   if(method==="POST"&&u.pathname==="/v1/refunds"){
    const b=await body(req),s=byPayment(b.get("payment_intent")),ref=b.get("metadata[academy_reference]"),request=b.get("metadata[academy_refund_request]");
    if(!s||s.reference!==ref||!uuid.test(request??"")||req.headers["idempotency-key"]!=="academy-refund-"+request)return json(res,{error:"invalid refund binding"},400);
    return json(res,refund(s,Number(b.get("amount")),{academy_reference:ref,academy_refund_request:request},req.headers["idempotency-key"]));
   }
   return json(res,{error:"unsupported fixture endpoint"},404);
  }catch{return json(res,{error:"invalid fixture operation"},400);}
 });
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(3116,"127.0.0.1",resolve);});
 return {sessions,refs,calls,setState,emit,partial:(checkout,amount)=>refund(sessions.get(checkout),amount),snapshot:checkout=>sessionOf(sessions.get(checkout)),close:()=>new Promise(r=>server.close(r))};
}
