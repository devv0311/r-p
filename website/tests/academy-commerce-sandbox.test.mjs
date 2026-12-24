import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID,createHmac} from "node:crypto";
import http from "node:http";
import {startCommerceSandbox} from "./fixtures/academy-commerce-sandbox.mjs";
test("hosted local simulator idempotent creation, no card fields, authoritative state and signed event",async()=>{
 const apiSecret="c".repeat(64),webhookSecret="b".repeat(64),received=[];
 const receiver=http.createServer(async(req,res)=>{let b="";for await(const c of req)b+=c.toString();received.push({path:req.url,signature:req.headers["sandbox-signature"],raw:b});res.statusCode=204;res.end();});
 await new Promise(resolve=>receiver.listen(0,"127.0.0.1",resolve));
 const appOrigin="http://127.0.0.1:"+receiver.address().port;
 // Select a free high local port, then start exact bound fixture.
 const probe=http.createServer();await new Promise(resolve=>probe.listen(0,"127.0.0.1",resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const p=await startCommerceSandbox({appOrigin,port,apiSecret,webhookSecret});
 try{
  const reference=randomUUID(),payload={reference,amount_minor:1000,currency:"INR",test:true};
  const call=async(path,body)=>fetch(p.origin+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+apiSecret,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
  const first=await (await call("/v1/checkouts",payload)).json();
  const second=await (await call("/v1/checkouts",payload)).json();assert.equal(first.checkout_id,second.checkout_id);assert.equal(p.sessions.size,1);
  assert.equal((await call("/v1/checkouts",{...payload,amount_minor:999})).status,409);
  assert.equal((await call("/v1/checkouts",{...payload,test:false})).status,400);
  const page=await fetch(first.url);assert.equal(page.headers.get("referrer-policy"),"same-origin");assert.equal(page.headers.get("content-security-policy"),"default-src 'none'; style-src 'unsafe-inline'; form-action 'self' "+appOrigin+"; base-uri 'none'; frame-ancestors 'none'");const html=await page.text();assert.ok(html.includes("NO REAL PAYMENT")&&html.includes("Simulate successful payment")&&!html.includes("card-number"));
  for(const origin of ["null",appOrigin])assert.equal((await fetch(first.url,{method:"POST",headers:{origin,"Content-Type":"application/x-www-form-urlencoded"},body:"scenario=paid",redirect:"manual"})).status,403);
  assert.equal(p.snapshot(first.checkout_id).state,"pending");
  const action=await fetch(first.url,{method:"POST",headers:{origin:p.origin,"Content-Type":"application/x-www-form-urlencoded"},body:"scenario=paid",redirect:"manual"});
  assert.equal(action.status,303);assert.equal(action.headers.get("location"),appOrigin+"/academy/orders/"+reference);
  const snap=await(await call("/v1/checkouts/"+first.checkout_id)).json();assert.equal(snap.state,"paid");assert.ok(snap.payment_id);
  assert.equal(received.length,1);const msg=received[0],t=msg.signature.split(",")[0].slice(2);
  assert.equal(msg.signature.split(",")[1].slice(3),createHmac("sha256",webhookSecret).update(t+".").update(msg.raw).digest("hex"));
  const rid="sandboxrefund_test0001",a=await call("/v1/refunds",{checkout_id:first.checkout_id,id:rid,amount_minor:1000,test:true});assert.ok(a.ok);
  assert.ok((await call("/v1/refunds",{checkout_id:first.checkout_id,id:rid,amount_minor:1000,test:true})).ok);
  assert.equal((await(await call("/v1/checkouts/"+first.checkout_id)).json()).refunds.length,1);
 }finally{await p.close();await new Promise(resolve=>receiver.close(resolve));}
});
