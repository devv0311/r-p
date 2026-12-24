// Offline, strictly guarded Razorpay wire fixture for actual Next adapter QA.
// No real Razorpay account/network/credentials/card data.
import assert from "node:assert/strict";
import http from "node:http";
import {randomUUID,createHmac} from "node:crypto";
export const MOCK_RAZORPAY_ID="rzp_test_AcademyOfflineFixture";
export const MOCK_RAZORPAY_KEY="AcademyOfflineKeyNotReal123";
export const MOCK_RAZORPAY_WEBHOOK="d".repeat(64);
const origin="http://127.0.0.1:3116",app="http://127.0.0.1:3115",id=prefix=>prefix+randomUUID().replaceAll("-","");
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export async function startRazorpayProviderMock(){
 assert.equal(process.env.ACADEMY_RAZORPAY_MOCK_TEST,"1");assert.ok(!process.env.VERCEL_ENV);
 const sessions=new Map(),refs=new Map(),refundKeys=new Map(),calls=[],disputes=[];
 const pathOf=s=>"https://rzp.io/i/"+s.id.slice(6),linkOf=s=>({id:s.id,reference_id:s.reference,notes:{academy_reference:s.reference,academy_test:"1"},accept_partial:false,amount:s.amount,amount_paid:s.status==="paid"?s.amount:0,currency:s.currency,status:s.status,short_url:pathOf(s),notify:{sms:false,email:false},reminder_enable:false,order_id:s.orderId,payments:s.status==="paid"&&!s.omitPayments?[{payment_id:s.paymentId,status:"captured",amount:s.amount,plink_id:s.id}]:[]});
 const paymentOf=s=>({id:s.paymentId,entity:"payment",order_id:s.orderId,captured:s.status==="paid",status:s.status==="paid"?(s.refunds.reduce((n,r)=>n+r.amount,0)===s.amount?"refunded":"captured"):"failed",amount:s.amount,currency:s.currency,amount_refunded:s.refunds.reduce((n,r)=>n+r.amount,0)});
 const byPayment=p=>[...sessions.values()].find(s=>s.paymentId===p),byOrder=o=>[...sessions.values()].find(s=>s.orderId===o);
 const json=(r,v,status=200)=>{r.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});r.end(JSON.stringify(v));};
 async function body(req){let raw="";for await(const c of req){raw+=c.toString();if(raw.length>8192)throw Error("Fixture body too large");}return JSON.parse(raw);}
 function setState(checkout,state){
  const s=sessions.get(checkout);assert.ok(s);
  if(state==="paid"||state==="disputed"){s.status="paid";s.paymentId??=id("pay_");s.orderId??=id("order_");if(state==="disputed"&&!disputes.some(d=>d.payment_id===s.paymentId))disputes.push({entity:"dispute",id:id("disp_"),payment_id:s.paymentId,status:"open"});}
  else if(state==="declined"){s.status="created";s.paymentId??=id("pay_");s.orderId??=id("order_");}
  else if(state==="expired"||state==="cancelled"){s.status=state;}
  else assert.fail("Unsupported fixture state");
  return linkOf(s);
 }
 function refund(s,amount,notes={},receipt=null,key=null){
  assert.ok(s?.status==="paid"&&Number.isSafeInteger(amount)&&amount>0);
  if(key&&refundKeys.has(key)){const existing=refundKeys.get(key);assert.equal(existing.payment_id,s.paymentId);assert.equal(existing.amount,amount);return existing;}
  assert.ok(s.refunds.reduce((n,r)=>n+r.amount,0)+amount<=s.amount);
  const r={entity:"refund",id:id("rfnd_"),payment_id:s.paymentId,currency:s.currency,amount,status:"processed",notes,receipt};
  s.refunds.push(r);if(key)refundKeys.set(key,r);return r;
 }
 async function emit(checkout,{type="payment_link.paid",eventId=id("event_"),badSignature=false,bodyOverride=null,live=false}={}){
  const s=sessions.get(checkout);assert.ok(s);
  let payload={payment_link:{entity:linkOf(s)}};
  if(type.startsWith("payment.dispute."))payload={dispute:{entity:disputes.find(d=>d.payment_id===s.paymentId)}};
  else if(type.startsWith("payment."))payload={payment:{entity:paymentOf(s)}};
  else if(type.startsWith("refund."))payload={refund:{entity:s.refunds.at(-1)}};
  const raw=bodyOverride??JSON.stringify({entity:"event",event:type,account_id:"acc_offlinefixture",created_at:Math.floor(Date.now()/1000),...(live?{livemode:true}:{}),payload});
  const signature=createHmac("sha256",MOCK_RAZORPAY_WEBHOOK).update(raw).digest("hex");
  const r=await fetch(app+"/api/academy/commerce/razorpay",{method:"POST",headers:{"Content-Type":"application/json","X-Razorpay-Signature":badSignature?"0".repeat(64):signature,"X-Razorpay-Event-Id":eventId},body:raw,redirect:"manual",signal:AbortSignal.timeout(25000)});await r.body?.cancel();return {eventId,raw,status:r.status};
 }
 const server=http.createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,origin);
   if(req.headers.host!=="127.0.0.1:3116"||u.origin!==origin||req.headers.authorization!=="Basic "+Buffer.from(MOCK_RAZORPAY_ID+":"+MOCK_RAZORPAY_KEY).toString("base64"))return json(res,{error:"denied"},403);
   const method=req.method;calls.push({method,path:u.pathname});
   if(method==="POST"&&u.pathname==="/v1/payment_links"){
    const b=await body(req),ref=b.reference_id;
    if(!uuid.test(ref??"")||!Number.isSafeInteger(b.amount)||b.amount<1||!["INR","USD","AED"].includes(b.currency)||b.accept_partial!==false||b.description!=="Synthetic Academy Checkout Test"||b.notes?.academy_reference!==ref||b.notes?.academy_test!=="1"||b.notify?.sms!==false||b.notify?.email!==false||b.reminder_enable!==false||!Number.isSafeInteger(b.expire_by)||b.expire_by<=Date.now()/1000||b.expire_by>Date.now()/1000+86401||("customer" in b)||("callback_url" in b))return json(res,{error:"invalid synthetic link"},400);
    if(refs.has(ref))return json(res,{error:"reference already exists"},400);
    const s={id:id("plink_"),reference:ref,amount:b.amount,currency:b.currency,status:"created",orderId:null,paymentId:null,refunds:[],omitPayments:false};sessions.set(s.id,s);refs.set(ref,s.id);return json(res,linkOf(s));
   }
   if(method==="GET"&&u.pathname==="/v1/payment_links"){
    const s=u.searchParams.has("reference_id")?sessions.get(refs.get(u.searchParams.get("reference_id"))):byPayment(u.searchParams.get("payment_id"));return json(res,{payment_links:s?[linkOf(s)]:[]});
   }
   if(method==="GET"&&u.pathname.startsWith("/v1/payment_links/")){
    const s=sessions.get(u.pathname.split("/").at(-1));return s?json(res,linkOf(s)):json(res,{error:"missing"},404);
   }
   if(method==="GET"&&/^\/v1\/orders\/order_[A-Za-z0-9]+\/payments$/.test(u.pathname)){
    const s=byOrder(u.pathname.split("/")[3]);return json(res,{entity:"collection",count:s?1:0,items:s?[paymentOf(s)]:[]});
   }
   if(method==="GET"&&/^\/v1\/payments\/pay_[A-Za-z0-9]+$/.test(u.pathname)){
    const s=byPayment(u.pathname.split("/").at(-1));return s?json(res,paymentOf(s)):json(res,{error:"missing"},404);
   }
   if(method==="GET"&&/^\/v1\/payments\/pay_[A-Za-z0-9]+\/refunds$/.test(u.pathname)){
    const s=byPayment(u.pathname.split("/")[3]);return json(res,{entity:"collection",count:s?.refunds.length??0,items:s?.refunds??[]});
   }
   if(method==="GET"&&u.pathname==="/v1/disputes"){return json(res,{entity:"collection",count:disputes.length,items:disputes,has_more:false});}
   if(method==="POST"&&/^\/v1\/payments\/pay_[A-Za-z0-9]+\/refund$/.test(u.pathname)){
    const b=await body(req),s=byPayment(u.pathname.split("/")[3]);
    if(!s||s.reference!==b.notes?.academy_reference||b.notes?.academy_test!=="1"||b.notes?.academy_refund_request!==b.receipt||!uuid.test(b.receipt??"")||req.headers["x-refund-idempotency"]!==b.receipt||b.speed!=="normal")return json(res,{error:"invalid refund binding"},400);
    return json(res,refund(s,b.amount,b.notes,b.receipt,req.headers["x-refund-idempotency"]));
   }
   return json(res,{error:"unsupported fixture endpoint"},404);
  }catch{return json(res,{error:"invalid fixture operation"},400);}
 });
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(3116,"127.0.0.1",resolve);});
 return {sessions,refs,calls,setState,emit,partial:(checkout,amount)=>refund(sessions.get(checkout),amount),snapshot:checkout=>linkOf(sessions.get(checkout)),close:()=>new Promise(r=>server.close(r))};
}
