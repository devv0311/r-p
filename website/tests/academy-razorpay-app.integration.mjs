// Actual Next application exercises the Razorpay adapter against a strictly
// offline Razorpay-shaped HTTP fixture and embedded PostgreSQL/RLS. This is
// NOT a genuine Razorpay service, hosted payment, or native Supabase test.
import assert from "node:assert/strict";
import {randomUUID,randomBytes,createHash} from "node:crypto";
import {join} from "node:path";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
import {createServerClient} from "@supabase/ssr";
import {startEmbeddedCommerceDatabase} from "./fixtures/academy-commerce-embedded.mjs";
import {startRazorpayProviderMock,MOCK_RAZORPAY_ID,MOCK_RAZORPAY_KEY,MOCK_RAZORPAY_WEBHOOK} from "./fixtures/academy-razorpay-provider-mock.mjs";
import {checked} from "./helpers/academy-local-stack.mjs";
import {stopLocalTestProcess} from "./helpers/academy-stripe-test-local.mjs";
assert.equal(process.env.ACADEMY_RAZORPAY_MOCK_TEST,"1");assert.equal(process.env.ACADEMY_COMMERCE_EMBEDDED_TEST,"1");assert.ok(!process.env.VERCEL_ENV);
const origin="http://127.0.0.1:3115";
const embedded=await startEmbeddedCommerceDatabase(),s=embedded.s,db=s.db(),fixture=embedded.fixture;
const cap=randomBytes(32).toString("hex"),hash=createHash("sha256").update(cap).digest("hex");
const prefix="synthetic-commerce-razorpay-offline-"+randomUUID().slice(0,8),scenarios=["purchase","late","dispute","reconcile","expired"].map(name=>({name,course:randomUUID(),price:randomUUID(),module:randomUUID(),lesson:randomUUID(),slug:prefix+"-"+name}));
const clients=[],jars=new Map();
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
let app,provider;
async function login(role){
 const email=fixture[role+"Email"],jar=new Map();
 const link=checked(await s.service.auth.admin.generateLink({type:"magiclink",email}),"isolated fixture OTP");
 const client=createServerClient(s.api,s.key,{cookieOptions:{name:"sb-academy-local-"+new URL(s.api).port+"-auth-token",httpOnly:true,sameSite:"lax",secure:false},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:values=>{for(const {name,value} of values){if(value)jar.set(name,value);else jar.delete(name);}}}});
 const result=checked(await client.auth.verifyOtp({email,type:"email",token:link.properties.email_otp}),"isolated fixture sign-in");assert.equal(result.user.id,fixture[role+"Id"]);clients.push(client);jars.set(client,jar);return client;
}
async function req(path,client=null,body=null,postOrigin=origin){
 const headers=client?{cookie:[...jars.get(client)].map(([name,value])=>name+"="+encodeURIComponent(value)).join("; ")}:{};
 if(body){headers.origin=postOrigin;headers["content-type"]="application/x-www-form-urlencoded";}
 const r=await fetch(origin+path,{headers,method:body?"POST":"GET",...(body?{body:new URLSearchParams(body)}:{}),redirect:"manual",signal:AbortSignal.timeout(35000)});
 return {status:r.status,location:r.headers.get("location"),text:await r.text()};
}
const access=async(client,c)=>checked(await client.rpc("academy_has_course_access",{p_course_id:c.course}),"embedded entitlement");
const record=async(client,id)=>checked(await client.rpc("academy_my_payment_records",{p_order:id}),"embedded order")[0];
const lesson=c=>"/academy/learn/"+c.course+"/"+c.lesson;
async function checkout(buyer,c){
 const r=await req("/academy/commerce/checkout",buyer,{course:c.course,price:c.price});assert.equal(r.status,303);assert.ok(r.location?.startsWith("https://rzp.io/i/"),"Expected test-only hosted Razorpay redirect");
 const u=new URL(r.location),id="plink_"+u.pathname.split("/").at(-1);assert.equal(u.origin,"https://rzp.io");assert.equal(u.hash,"");
 const order=provider.snapshot(id).reference_id;
 assert.equal(await val("select count(*)::int from academy_private.checkout_attempts where order_id=$1 and bound_checkout_id=$2 and provider='razorpay-test'",[order,id]),1);
 return {id,order,url:r.location};
}
try{
 assert.equal(await val("select count(*)::int from supabase_migrations.schema_migrations"),9);
 assert.equal(await val("select not c.enabled and not a.enabled and not a.refunds_enabled and a.capability_hash is null from academy_private.checkout_control c cross join academy_private.commerce_adapter_control a"),true);
 for(const c of scenarios){
  await db.query("insert into academy_courses(id,slug,title,summary,description,level,status,published_at) values($1,$2,$3,'Offline Razorpay test','No real purchase','beginner','published',now())",[c.course,c.slug,"Offline Razorpay "+c.name]);
  await db.query("insert into academy_modules(id,course_id,title,position,is_published) values($1,$2,'Fixture module',0,true)",[c.module,c.course]);
  await db.query("insert into academy_lessons(id,module_id,course_id,title,kind,position,is_published) values($1,$2,$3,'Protected fixture lesson','text',0,true)",[c.lesson,c.module,c.course]);
  await db.query("insert into academy_lesson_content(lesson_id,course_id,body_text) values($1,$2,'OFFLINE RAZORPAY SYNTHETIC LESSON')",[c.lesson,c.course]);
  await db.query("insert into academy_prices(id,course_id,currency,amount_minor,access_days,active) values($1,$2,$3,1000,30,true)",[c.price,c.course,c.name==="expired"?"INR":c.name==="reconcile"?"AED":"USD"]);
 }
 await db.query("insert into academy_private.commerce_refund_approvers(user_id) values($1)",[fixture.otherId]);
 await db.query("update academy_private.commerce_adapter_control set enabled=true,provider='razorpay-test',refunds_enabled=true,capability_hash=decode($1,'hex') where singleton",[hash]);
 await db.query("update academy_private.checkout_control set enabled=true,provider='razorpay-test' where singleton");
 provider=await startRazorpayProviderMock();
 try{await fetch(origin,{signal:AbortSignal.timeout(1000)});throw Error("Test preview port occupied");}catch(e){if(e.message==="Test preview port occupied")throw e;}
 const preload=join(s.website,"tests/fixtures/academy-razorpay-provider-preload.cjs");
 const env={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR,NEXT_TELEMETRY_DISABLED:"1",WATCHPACK_POLLING:"1000",NODE_OPTIONS:"--require="+JSON.stringify(preload),ACADEMY_LOCAL_RAZORPAY_MOCK:"1",ACADEMY_ENABLED:"1",ACADEMY_AUTH_ENABLED:"1",ACADEMY_CATALOGUE_ENABLED:"1",ACADEMY_DEMO_ENABLED:"0",ACADEMY_SIGNUP_ENABLED:"0",ACADEMY_SUPABASE_LOCAL_TEST:"1",ACADEMY_SUPABASE_URL:s.api,ACADEMY_SUPABASE_PUBLISHABLE_KEY:s.key,ACADEMY_COMMERCE_ENABLED:"1",ACADEMY_COMMERCE_PROVIDER:"razorpay-test",ACADEMY_COMMERCE_ORIGIN:origin,ACADEMY_COMMERCE_API_SECRET:MOCK_RAZORPAY_KEY,ACADEMY_COMMERCE_WEBHOOK_SECRET:MOCK_RAZORPAY_WEBHOOK,ACADEMY_COMMERCE_CAPABILITY:cap,ACADEMY_RAZORPAY_TEST_ENABLED:"1",ACADEMY_RAZORPAY_KEY_ID:MOCK_RAZORPAY_ID,ACADEMY_VIDEO_UPLOAD_ENABLED:"0",ACADEMY_RESOURCE_UPLOAD_ENABLED:"0",ACADEMY_VIDEO_DELIVERY_ENABLED:"0",ACADEMY_RESOURCE_DELIVERY_ENABLED:"0"};
 app=spawn(process.execPath,[join(s.website,"node_modules/next/dist/bin/next"),"dev","--webpack","-H","127.0.0.1","-p","3115"],{cwd:s.website,env,stdio:"ignore"});
 let ready=false;for(let i=0;i<60;i++){if(app.exitCode!==null)throw Error("Offline preview exited");try{if((await fetch(origin,{signal:AbortSignal.timeout(2000)})).ok){ready=true;break;}}catch{}await sleep(500);}assert.ok(ready,"Offline preview not ready");
 console.log("Actual Next Razorpay adapter + embedded PostgreSQL/RLS + offline Razorpay contract; simulated Auth/REST, no external Razorpay traffic.");
 const buyer=await login("learner"),staff=await login("staff"),owner=await login("other"),first=scenarios[0];
 assert.equal((await req("/academy/commerce/checkout",buyer,{course:first.course,price:first.price},"http://127.0.0.1:3199")).status,403);
 assert.match((await req("/academy/commerce/checkout",null,{course:first.course,price:first.price})).location,/\/academy\/sign-in/);
 const review=await req("/academy/checkout/"+first.course,buyer);assert.equal(review.status,200);assert.ok(review.text.includes("Continue to test payment")&&review.text.includes("target=\"_blank\"")&&review.text.includes("Return to the Academy"));
 const [a,b]=await Promise.all([checkout(buyer,first),checkout(buyer,first)]);assert.equal(a.id,b.id);assert.equal(a.order,b.order);assert.equal(provider.sessions.size,1);
 assert.equal(await access(buyer,first),false);assert.equal((await req(lesson(first),buyer)).status,404);
 assert.equal((await req("/academy/orders/"+a.order,owner)).status,404);
 assert.equal((await provider.emit(a.id,{badSignature:true})).status,401);
 assert.equal((await provider.emit(a.id,{live:true})).status,400);
 const claimed={entity:"event",event:"payment_link.paid",created_at:Math.floor(Date.now()/1000),payload:{payment_link:{entity:{...provider.snapshot(a.id),status:"paid",amount_paid:1000}}}};
 assert.equal((await provider.emit(a.id,{bodyOverride:JSON.stringify(claimed)})).status,204);
 assert.equal(await access(buyer,first),false,"Signed event text alone cannot grant access");
 provider.setState(a.id,"declined");assert.equal((await provider.emit(a.id,{type:"payment.failed"})).status,204);assert.equal((await record(buyer,a.order)).state,"pending");
 provider.setState(a.id,"paid");provider.sessions.get(a.id).amount=999;
 assert.equal((await provider.emit(a.id)).status,204);assert.equal(await access(buyer,first),false);
 provider.sessions.get(a.id).amount=1000;
 const capture=await provider.emit(a.id,{type:"payment.captured"});assert.equal(capture.status,204);
 assert.equal((await provider.emit(a.id,{eventId:capture.eventId,bodyOverride:capture.raw})).status,204);
 const receiptCount=await val("select count(*)::int from academy_private.commerce_event_receipts where order_id=$1",[a.order]);
 assert.equal((await provider.emit(a.id,{bodyOverride:capture.raw})).status,204);
 assert.equal(await val("select count(*)::int from academy_private.commerce_event_receipts where order_id=$1",[a.order]),receiptCount,"Unsigned header variation must not replay the raw body");

 assert.equal((await provider.emit(a.id,{eventId:capture.eventId,bodyOverride:capture.raw+" "})).status,503);
 assert.equal(await access(buyer,first),true);assert.equal((await record(buyer,a.order)).state,"paid");assert.equal(await val("select count(*)::int from academy_private.payments where order_id=$1",[a.order]),1);
 const paid=await req("/academy/orders/"+a.order,buyer);assert.equal(paid.status,200);assert.ok(paid.text.includes("Continue learning")&&paid.text.includes("not a tax invoice"));
 const protectedLesson=await req(lesson(first),buyer);assert.equal(protectedLesson.status,200);assert.ok(protectedLesson.text.includes("OFFLINE RAZORPAY SYNTHETIC LESSON"));
 assert.equal((await req(lesson(first),owner)).status,404);assert.equal((await req(lesson(first),staff)).status,404);
 console.log("PASS actual Razorpay adapter hosted URL, canonical price, concurrent reservation, decline, forged/live/tampered callback denial, authoritative link/payment capture, receipt and learner isolation.");
 provider.partial(a.id,250);assert.equal((await provider.emit(a.id,{type:"refund.processed"})).status,204);
 assert.equal((await record(buyer,a.order)).refunded_minor,250);assert.equal(await access(buyer,first),true);
 const refund={order:a.order,request:randomUUID(),confirm:"synthetic-only"};
 assert.equal((await req("/academy/commerce/refund",staff,refund)).status,404);assert.equal((await req("/academy/commerce/refund",buyer,refund)).status,404);
 assert.match((await req("/academy/commerce/refund",owner,refund)).location,/notice=checked/);
 assert.equal((await record(buyer,a.order)).state,"refunded");assert.equal((await record(buyer,a.order)).refunded_minor,1000);
 await req("/academy/commerce/refund",owner,refund);assert.equal(provider.sessions.get(a.id).refunds.length,2);
 assert.equal(await access(buyer,first),false);assert.equal((await req(lesson(first),buyer)).status,404);
 console.log("PASS actual Razorpay refund binding and authoritative refund list, exact partial/full remaining amounts, separate approval, retry idempotency and immediate access denial.");
 const late=await checkout(buyer,scenarios[1]);provider.setState(late.id,"expired");assert.equal((await provider.emit(late.id,{type:"payment_link.expired"})).status,204);
 provider.setState(late.id,"paid");assert.equal((await provider.emit(late.id)).status,204);assert.equal((await record(buyer,late.order)).state,"review");assert.equal(await access(buyer,scenarios[1]),false);
 const dispute=await checkout(buyer,scenarios[2]);provider.setState(dispute.id,"paid");assert.equal((await provider.emit(dispute.id)).status,204);
 provider.setState(dispute.id,"disputed");assert.equal((await provider.emit(dispute.id,{type:"payment.dispute.created"})).status,204);provider.setState(dispute.id,"paid");assert.equal((await provider.emit(dispute.id,{type:"payment.captured"})).status,204);
 assert.equal((await record(buyer,dispute.order)).state,"disputed");assert.equal(await access(buyer,scenarios[2]),false);
 const missing=await checkout(buyer,scenarios[3]);provider.setState(missing.id,"paid");provider.sessions.get(missing.id).omitPayments=true;assert.equal(await access(buyer,scenarios[3]),false);
 assert.match((await req("/academy/commerce/reconcile",buyer,{order:missing.order})).location,/notice=checked/);assert.equal(await access(buyer,scenarios[3]),true);
 const expired=await checkout(buyer,scenarios[4]);provider.setState(expired.id,"expired");assert.equal((await provider.emit(expired.id,{type:"payment_link.expired"})).status,204);assert.equal((await record(buyer,expired.order)).state,"expired");assert.equal(await access(buyer,scenarios[4]),false);
 assert.ok(provider.calls.some(x=>x.method==="GET"&&/^\/v1\/payments\/pay_/.test(x.path))&&provider.calls.some(x=>x.method==="GET"&&/^\/v1\/orders\/order_/.test(x.path))&&provider.calls.some(x=>x.method==="GET"&&x.path.endsWith("/refunds"))&&provider.calls.some(x=>x.method==="GET"&&x.path==="/v1/disputes")&&provider.calls.filter(x=>x.method==="POST"&&x.path.endsWith("/refund")).length===1);
 console.log("PASS Razorpay late capture review, bound-payment dispute resolution, missing callback reconciliation, expiry and exact provider API use; entirely offline.");
}finally{
 await stopLocalTestProcess(app);
 await Promise.allSettled(clients.map(c=>c.auth.signOut()));
 if(provider)await provider.close();
 await embedded.close();
 console.log("Offline test preview and disposable embedded database closed; no real credentials or provider traffic.");
}
