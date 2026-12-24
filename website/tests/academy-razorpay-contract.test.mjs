import {test} from "node:test";import assert from "node:assert/strict";import {readFile} from "node:fs/promises";import {randomUUID,createHmac} from "node:crypto";import ts from "typescript";
const uri=s=>"data:text/javascript;base64,"+Buffer.from(s).toString("base64"),src=async n=>ts.transpileModule(await readFile(new URL("../src/lib/academy/"+n+".ts",import.meta.url),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const input=uri(await src("input")),contract=uri((await src("commerce-contract")).replace('"./input"',JSON.stringify(input))),provider=uri(await src("provider-config"));
const r=await import(uri((await src("razorpay-test-contract")).replace('"./input"',JSON.stringify(input)).replace('"./commerce-contract"',JSON.stringify(contract))));
const {sandboxCommerceConfig}=await import(uri((await src("commerce-config")).replace('"./provider-config"',JSON.stringify(provider)).replace('"./commerce-contract"',JSON.stringify(contract))));
const {verifyRazorpayTestSignature}=await import(uri(await src("commerce-signature")));
const ref=randomUUID(),id="plink_Example123456",pid="pay_Example123456",oid="order_Example123456",rid="rfnd_Example123456";
const link={id,reference_id:ref,notes:{academy_reference:ref,academy_test:"1"},accept_partial:false,amount:1000,amount_paid:1000,currency:"USD",status:"paid",short_url:"https://rzp.io/i/TestExample1",notify:{sms:false,email:false},reminder_enable:false,order_id:oid,payments:[{payment_id:pid,status:"captured",amount:1000}]};
const payment={entity:"payment",id:pid,captured:true,status:"captured",amount:1000,currency:"USD",amount_refunded:250,order_id:oid},refund={id:rid,entity:"refund",payment_id:pid,currency:"USD",amount:250,status:"processed"};
test("Razorpay config is fixed-origin test-only, independent key and HMAC secret",()=>{
 const base={NODE_ENV:"development",ACADEMY_ENABLED:"1",ACADEMY_AUTH_ENABLED:"1",ACADEMY_COMMERCE_ENABLED:"1",ACADEMY_SUPABASE_LOCAL_TEST:"1",ACADEMY_SUPABASE_URL:"http://127.0.0.1:3117",ACADEMY_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_abcdefgh",ACADEMY_COMMERCE_PROVIDER:"razorpay-test",ACADEMY_COMMERCE_ORIGIN:"http://127.0.0.1:3115",ACADEMY_COMMERCE_CAPABILITY:"a".repeat(64),ACADEMY_COMMERCE_WEBHOOK_SECRET:"b".repeat(64),ACADEMY_COMMERCE_API_SECRET:"c".repeat(32),ACADEMY_RAZORPAY_KEY_ID:"rzp_test_Example123456",ACADEMY_RAZORPAY_TEST_ENABLED:"1"};
 assert.equal(sandboxCommerceConfig(base)?.gateway,"https://api.razorpay.com");
 for(const patch of [{NODE_ENV:"production"},{VERCEL_ENV:"preview"},{ACADEMY_RAZORPAY_KEY_ID:"rzp_live_Example123456"},{ACADEMY_COMMERCE_API_ORIGIN:"https://evil.example"},{ACADEMY_RAZORPAY_TEST_ENABLED:"0"},{ACADEMY_COMMERCE_WEBHOOK_SECRET:base.ACADEMY_COMMERCE_CAPABILITY},{ACADEMY_COMMERCE_API_SECRET:base.ACADEMY_COMMERCE_WEBHOOK_SECRET}])assert.equal(sandboxCommerceConfig({...base,...patch}),null);
});
test("Razorpay link canonical unique reference, no customer notifications and exact hosted URL",()=>{
 const created=r.razorpayLinkCreate({order_id:ref,amount_minor:1000,currency:"USD",created_at:"2026-12-08T00:00:00Z"});
 assert.equal(created.reference_id,ref);assert.deepEqual(created.notify,{sms:false,email:false});assert.equal(created.reminder_enable,false);assert.equal(created.accept_partial,false);assert.equal(created.expire_by,Date.parse("2026-12-09T00:00:00Z")/1000);assert.ok(!("customer" in created)&&!("callback_url" in created));
 assert.ok(r.razorpayLink(link));assert.equal(r.razorpayLink({...link,notes:{academy_reference:ref}}),null);assert.equal(r.razorpayLink({...link,accept_partial:true}),null);
 assert.equal(r.razorpayLink({...link,amount_paid:500}),null);assert.equal(r.razorpayLink({...link,livemode:true}),null);assert.equal(r.razorpayLinkList({payment_links:[link,link]}),null);
 for(const url of ["https://rzp.io.evil.example/i/Test","https://user@rzp.io/i/Test","https://rzp.io/i/Test?next=evil","https://rzp.io/evil/Test","http://rzp.io/i/Test"])assert.equal(r.safeRazorpayCheckoutUrl(url),null);
});
test("Razorpay authoritative payment, refund, and dispute normalization rejects incomplete and mismatched state",()=>{
 const l=r.razorpayLink(link),p=r.razorpayCapture(payment,l,pid);assert.ok(p);assert.equal(r.razorpayCapture({...payment,amount:999},l,pid),null);assert.equal(r.razorpayCapture({...payment,order_id:"order_Other12345"},l,pid),null);
 const refunds=r.razorpayRefundList({entity:"collection",count:1,items:[refund]},l,p);assert.deepEqual(refunds,[{id:rid,amount_minor:250,state:"succeeded"}]);assert.equal(r.razorpayRefundList({entity:"collection",count:0,items:[]},l,p),null);
 assert.equal(r.razorpayHasDispute({has_more:false},pid),false);assert.equal(r.razorpayHasDispute({has_more:true,items:[]},pid),null);
 assert.equal(r.razorpayHasDispute({has_more:false,count:1,items:[{entity:"dispute",id:"disp_Example123456",payment_id:pid}]},pid),true);
 assert.equal(r.razorpaySnapshot(l,p,refunds,true).state,"disputed");assert.equal(r.razorpaySnapshot(l),null);
});
test("Razorpay exact-order fallback and verified refund binding",()=>{
 const l=r.razorpayLink({...link,payments:[]});assert.ok(l);
 assert.equal(r.razorpayOrderCaptureId({entity:"collection",count:1,items:[payment]},l),pid);assert.equal(r.razorpayOrderCaptureId({entity:"collection",count:2,items:[payment,{...payment,id:"pay_Other123456"}]},l),null);
 const req=randomUUID(),b=r.razorpayRefundRequest(750,req,ref);assert.equal(b.receipt,req);assert.equal(b.speed,"normal");
 assert.equal(r.validateRazorpayRefundCreated({...refund,amount:750,receipt:req,notes:b.notes},pid,750,req,ref,"USD"),rid);
 assert.equal(r.validateRazorpayRefundCreated({...refund,amount:750,receipt:randomUUID(),notes:b.notes},pid,750,req,ref,"USD"),null);
});
test("Razorpay signature covers raw bytes, event routes by verified link/payment identity",()=>{
 const e={entity:"event",event:"payment_link.paid",payload:{payment_link:{entity:link}}},raw=Buffer.from(JSON.stringify(e)),secret="b".repeat(64),sig=createHmac("sha256",secret).update(raw).digest("hex");assert.equal(verifyRazorpayTestSignature(raw,sig,secret),true);assert.equal(verifyRazorpayTestSignature(Buffer.concat([raw,Buffer.from(" ")]),sig,secret),false);
 assert.deepEqual(r.parseRazorpayEvent(e),{checkout:id,payment:null});assert.deepEqual(r.parseRazorpayEvent({entity:"event",event:"refund.processed",payload:{refund:{entity:refund}}}),{checkout:null,payment:pid});
 assert.equal(r.parseRazorpayEvent({...e,livemode:true}),null);
});
