// Local hosted payment simulator. No real card input, provider account or
// outbound requests except the exact isolated Next loopback callback.
import http from "node:http";
import {randomUUID,createHmac,timingSafeEqual} from "node:crypto";
import assert from "node:assert/strict";
const uid=()=>randomUUID().replaceAll("-","");
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const id=/^sandbox_[a-zA-Z0-9_]{8,120}$/;
const originCheck=x=>/^http:\/\/127[.]0[.]0[.]1:[1-9]\d{3,4}$/.test(x);
const jsonHeaders={"Content-Type":"application/json","Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"};
export async function startCommerceSandbox({appOrigin,port=3116,apiSecret,webhookSecret}){
 assert.ok(originCheck(appOrigin)&&/^([a-f0-9]{64})$/.test(apiSecret)&&/^([a-f0-9]{64})$/.test(webhookSecret)&&apiSecret!==webhookSecret);
 const origin="http://127.0.0.1:"+port;assert.ok(originCheck(origin)&&origin!==appOrigin);
 // A real Chromium form navigation with no-referrer emits Origin: null.
 // Preserve the exact same-origin POST guard with same-origin referrers;
 // permit only the fixed, validated app origin for the 303 return in CSP.
 const htmlHeaders={"Content-Type":"text/html; charset=UTF-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self' "+appOrigin+"; base-uri 'none'; frame-ancestors 'none'","Referrer-Policy":"same-origin","X-Content-Type-Options":"nosniff"};
 const sessions=new Map(),refs=new Map(),events=[];
 const json=(res,body,status=200)=>{res.writeHead(status,jsonHeaders);res.end(JSON.stringify(body));};
 const okAuth=req=>{const actual=Buffer.from(req.headers.authorization??""),expected=Buffer.from("Bearer "+apiSecret);return actual.length===expected.length&&timingSafeEqual(actual,expected);};
 async function body(req){let b="";for await(const chunk of req){b+=chunk.toString();if(b.length>4096)throw Error("Body too large");}return b;}
 const snapshot=s=>({checkout_id:s.checkout_id,reference:s.reference,test:true,amount_minor:s.amount_minor,currency:s.currency,state:s.state,payment_id:s.payment_id,refunds:s.refunds.map(r=>({...r}))});
 async function emit(checkout,{eventId="sandboxevent_"+uid(),badSignature=false,bodyOverride=null,timestamp=Math.floor(Date.now()/1000)}={}){
  const raw=bodyOverride??JSON.stringify({id:eventId,checkout_id:checkout,test:true});
  const digest=createHmac("sha256",webhookSecret).update(timestamp+".").update(raw).digest("hex");
  const r=await fetch(appOrigin+"/api/academy/commerce/sandbox",{method:"POST",headers:{"Content-Type":"application/json","Sandbox-Signature":"t="+timestamp+",v1="+(badSignature?"0".repeat(64):digest)},body:raw,redirect:"manual",signal:AbortSignal.timeout(20000)});
  events.push({eventId,checkout,status:r.status});await r.body?.cancel();return {eventId,status:r.status,raw};
 }
 function setState(checkout,state){
  const s=sessions.get(checkout);assert.ok(s&&["pending","paid","failed","expired","disputed"].includes(state));
  s.state=state;if(state==="paid"||state==="disputed")s.payment_id??="sandboxpay_"+uid();
  else {s.payment_id=null;s.refunds=[];}return snapshot(s);
 }
 function simulateRefund(checkout,amount,state="succeeded",refundId="sandboxrefund_"+uid()){
  const s=sessions.get(checkout);assert.ok(s&&s.payment_id&&Number.isSafeInteger(amount)&&amount>0&&["pending","succeeded","failed"].includes(state));
  const existing=s.refunds.find(x=>x.id===refundId);
  if(existing){assert.equal(existing.amount_minor,amount);return existing;}
  const allocated=s.refunds.filter(x=>x.state!=="failed").reduce((a,x)=>a+x.amount_minor,0);
  assert.ok(allocated+amount<=s.amount_minor,"Synthetic refund exceeds capture");
  const row={id:refundId,amount_minor:amount,state};s.refunds.push(row);return row;
 }
 const server=http.createServer(async(req,res)=>{
  try{
   const u=new URL(req.url??"/",origin);
   if(req.headers.host!=="127.0.0.1:"+port||u.origin!==origin)return json(res,{error:"denied"},404);
   if(u.pathname.startsWith("/v1/")){
    if(!okAuth(req))return json(res,{error:"denied"},401);
    if(req.method==="POST"&&u.pathname==="/v1/checkouts"){
     const x=JSON.parse(await body(req));
     if(x.test!==true||!uuid.test(x.reference??"")||!Number.isSafeInteger(x.amount_minor)||x.amount_minor<=0||x.amount_minor>1000000000||!["INR","USD","AED"].includes(x.currency))return json(res,{error:"invalid"},400);
     let s=refs.has(x.reference)?sessions.get(refs.get(x.reference)):null;
     if(s){if(s.amount_minor!==x.amount_minor||s.currency!==x.currency)return json(res,{error:"replay"},409);}
     else{s={checkout_id:"sandbox_"+uid(),reference:x.reference,amount_minor:x.amount_minor,currency:x.currency,state:"pending",payment_id:null,refunds:[]};sessions.set(s.checkout_id,s);refs.set(s.reference,s.checkout_id);}
     return json(res,{...snapshot(s),url:origin+"/pay/"+s.checkout_id});
    }
    if(req.method==="GET"&&u.pathname.startsWith("/v1/checkouts/")){
     const s=sessions.get(u.pathname.slice("/v1/checkouts/".length));return s?json(res,snapshot(s)):json(res,{error:"missing"},404);
    }
    if(req.method==="POST"&&u.pathname==="/v1/refunds"){
     const x=JSON.parse(await body(req));
     if(x.test!==true||!id.test(x.checkout_id??"")||!/^sandboxrefund_[A-Za-z0-9_]{8,120}$/.test(x.id??""))return json(res,{error:"invalid"},400);
     const row=simulateRefund(x.checkout_id,x.amount_minor,"succeeded",x.id);
     return json(res,{id:row.id,state:row.state,test:true});
    }
    return json(res,{error:"missing"},404);
   }
   if(!u.pathname.startsWith("/pay/"))return json(res,{error:"missing"},404);
   const checkout=u.pathname.slice(5),s=sessions.get(checkout);if(!s||!id.test(checkout))return json(res,{error:"missing"},404);
   if(req.method==="POST"){
    if(req.headers.origin!==origin||!req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded"))return json(res,{error:"origin"},403);
    const action=new URLSearchParams(await body(req)).get("scenario");
    if(s.state==="pending"&&["paid","failed","expired"].includes(action)){
      setState(checkout,action);
      // If delivery fails, the order stays pending until reconciliation.
      await emit(checkout).catch(()=>{});
    }
    res.writeHead(303,{...jsonHeaders,Location:appOrigin+"/academy/orders/"+s.reference});return res.end();
   }
   if(req.method!=="GET")return json(res,{error:"missing"},404);
   const amount=new Intl.NumberFormat("en-IN",{style:"currency",currency:s.currency}).format(s.amount_minor/100);
   // Only own generated identifiers, enum state and Intl numeric text.
   res.writeHead(200,htmlHeaders);res.end(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Hosted payment simulator</title><style>*{box-sizing:border-box}body{background:#101113;color:#efebe3;font:16px/1.6 system-ui;margin:0;padding:24px}main{max-width:480px;margin:7vh auto;border:1px solid #444;padding:24px;border-radius:8px;background:#17181a}h1{font-size:30px;line-height:1.2}.notice{color:#f0b968;letter-spacing:.08em;font-size:12px}strong{font-size:28px;color:#f0b968}form{display:grid;gap:12px}button{padding:14px;border:1px solid #777;background:#202125;color:#efebe3;font:inherit;border-radius:4px;cursor:pointer}button:focus-visible{outline:3px solid #f0b968}button.primary{background:#f0b968;color:#111;font-weight:700}@media(max-width:400px){body{padding:16px}main{padding:18px;margin:3vh auto}}</style></head><body><main><span class="notice">LOCAL SANDBOX · NO REAL PAYMENT</span><h1>Complete test checkout.</h1><p>Synthetic Academy order</p><strong>${amount}</strong><p>No card details are collected. Choose a synthetic outcome to exercise the application.</p><form action="/pay/${checkout}" method="post">${s.state==="pending"?'<button class="primary" name="scenario" value="paid">Simulate successful payment</button><button name="scenario" value="failed">Simulate declined payment</button><button name="scenario" value="expired">Simulate expiry</button>':"<p>Provider state: "+s.state+"</p>"}<button name="scenario" value="return">Return without payment</button></form></main></body></html>`);
  }catch{if(!res.headersSent)json(res,{error:"invalid sandbox operation"},400);else res.end();}
 });
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,"127.0.0.1",resolve);});
 return {origin,sessions,events,emit,setState,simulateRefund,snapshot:checkout=>snapshot(sessions.get(checkout)),close:()=>new Promise(resolve=>server.close(resolve))};
}
