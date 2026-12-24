// Genuine Razorpay sandbox acceptance, opt-in only. No live key, real card,
// actual learner, financial account creation, public tunnel or production DB.
// A local authorized browser runner completes the hosted *test* transaction.
// Actual external webhook delivery requires separate authorized HTTPS staging.
import assert from "node:assert/strict";
import {randomUUID,randomBytes,createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
import {createServerClient} from "@supabase/ssr";
import {loadAcademyLocalStack,checked} from "./helpers/academy-local-stack.mjs";
import {readRazorpayTestCredential} from "./helpers/academy-razorpay-test-local.mjs";
import {stopLocalTestProcess} from "./helpers/academy-stripe-test-local.mjs";
import {waitForCommerceBrowser} from "./helpers/academy-commerce-browser-bridge.mjs";
import ts from "typescript";
if(process.env.ACADEMY_REAL_RAZORPAY_TEST!=="1"||process.env.VERCEL_ENV)throw Error("Explicit isolated Razorpay test opt-in required");
const website=join(dirname(fileURLToPath(import.meta.url)),"..");
const credentials=await readRazorpayTestCredential(join(website,".env.academy-razorpay-test"));
if(!credentials){console.log("BLOCKED: authorized dedicated Razorpay sandbox test credentials required. No external request made.");process.exit(2);}
if(process.env.ACADEMY_COMMERCE_BROWSER_TEST!=="1"||!/^[a-f0-9]{64}$/.test(process.env.ACADEMY_COMMERCE_BROWSER_TOKEN??"")){
 console.log("BLOCKED: a one-use local browser acceptance challenge is required. No external request made.");process.exit(2);
}
let s;try{s=await loadAcademyLocalStack();}catch{console.log("BLOCKED: the retained isolated native Supabase receipt/stack is unavailable. No external request made.");process.exit(2);}
// Same pure TypeScript contract used by Next and unit tests. Transpile only
// these exact project files in the test process (Node ESM requires extensions).
const uri=text=>"data:text/javascript;base64,"+Buffer.from(text).toString("base64");
const src=async name=>ts.transpileModule(await readFile(new URL("../src/lib/academy/"+name+".ts",import.meta.url),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const inputUri=uri(await src("input")),contractUri=uri((await src("commerce-contract")).replace('"./input"',JSON.stringify(inputUri)));
const {razorpayLink,safeRazorpayCheckoutUrl}=await import(uri((await src("razorpay-test-contract")).replace('"./input"',JSON.stringify(inputUri)).replace('"./commerce-contract"',JSON.stringify(contractUri))));
const f=JSON.parse(await readFile(join(s.directory,"browser-fixture.json"),"utf8"));
const origin="http://127.0.0.1:3115",db=s.db(),cap=randomBytes(32).toString("hex"),hash=createHash("sha256").update(cap).digest("hex");
const prefix="synthetic-commerce-razorpay-"+randomUUID().slice(0,8),scenarios=["purchase","expire"].map(name=>({name,course:randomUUID(),price:randomUUID(),module:randomUUID(),lesson:randomUUID(),slug:prefix+"-"+name}));
const sessions=[],jars=new Map(),createdSessions=new Map();let app,connected=false,enabled=false;
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
async function razorpay(path,body,idem){
 const r=await fetch("https://api.razorpay.com"+path,{method:body?"POST":"GET",headers:{Authorization:"Basic "+Buffer.from(credentials.keyId+":"+credentials.secret).toString("base64"),...(body?{"Content-Type":"application/json"}:{}),...(idem?{"X-Refund-Idempotency":idem}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
 if(!r.ok){await r.body?.cancel();throw Error("Razorpay sandbox API did not accept test request (HTTP "+r.status+")");}
 const result=await r.json();if(!result||typeof result!=="object"||result.livemode===true)throw Error("Invalid Razorpay test response");return result;
}
async function login(role){
 const email=f[role+"Email"];assert.match(email,/^academy-browser-(staff|other|learner)-[0-9a-f]{8}@example[.]invalid$/);
 const link=checked(await s.service.auth.admin.generateLink({type:"magiclink",email}),"generate isolated OTP"),jar=new Map();
 const client=createServerClient(s.api,s.key,{cookieOptions:{name:"sb-academy-local-"+new URL(s.api).port+"-auth-token",httpOnly:true,sameSite:"lax",secure:false},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:values=>{for(const {name,value} of values){if(value)jar.set(name,value);else jar.delete(name);}}}});
 const verified=checked(await client.auth.verifyOtp({email,type:"email",token:link.properties.email_otp}),"verify isolated local OTP");assert.equal(verified.user.id,f[role+"Id"]);
 jars.set(client,jar);sessions.push(client);return client;
}
async function req(path,client=null,body=null){
 const headers=client?{cookie:[...jars.get(client)].map(([name,value])=>name+"="+encodeURIComponent(value)).join("; ")}:{};
 if(body){headers.origin=origin;headers["content-type"]="application/x-www-form-urlencoded";}
 const r=await fetch(origin+path,{method:body?"POST":"GET",headers,...(body?{body:new URLSearchParams(body)}:{}),redirect:"manual",signal:AbortSignal.timeout(35000)});
 return {status:r.status,location:r.headers.get("location"),text:await r.text()};
}
const access=async(client,c)=>checked(await client.rpc("academy_has_course_access",{p_course_id:c.course}),"genuine local learner authorization");
const record=async(client,id)=>checked(await client.rpc("academy_my_payment_records",{p_order:id}),"genuine local learner order")[0];
const lesson=c=>"/academy/learn/"+c.course+"/"+c.lesson;
async function poll(label,fn,attempts=45){for(let i=0;i<attempts;i++){if(await fn())return;await sleep(1000);}throw Error(label+" did not verify within bounded test window");}
async function checkout(buyer,c){
 const r=await req("/academy/commerce/checkout",buyer,{course:c.course,price:c.price});assert.equal(r.status,303);
 assert.ok(safeRazorpayCheckoutUrl(r.location),"Refusing unexpected hosted test link");
 const bound=await db.query("select o.id,a.bound_checkout_id from academy_orders o join academy_order_items i on i.order_id=o.id join academy_private.checkout_attempts a on a.order_id=o.id where o.provider='razorpay-test' and i.course_id=$1 and o.user_id=$2 and o.state='pending'",[c.course,f.learnerId]);
 assert.equal(bound.rowCount,1);const {id:order,bound_checkout_id:id}=bound.rows[0];assert.match(id,/^plink_[A-Za-z0-9]{8,120}$/);
 const link=razorpayLink(await razorpay("/v1/payment_links/"+id));assert.ok(link&&link.id===id&&link.reference===order&&link.amount===1000&&link.currency==="INR"&&link.status==="created"&&link.url===r.location);
 createdSessions.set(id,order);return {id,order,url:r.location};
}
try{
 for(const port of [3115,3119])try{await fetch("http://127.0.0.1:"+port,{signal:AbortSignal.timeout(1000)});throw Error("Test port "+port+" already in use");}catch(e){if(e.message==="Test port "+port+" already in use")throw e;}
 await db.connect();connected=true;
 for(const role of ["learner","other","staff"]){
  assert.match(f[role+"Email"],/^academy-browser-(learner|other|staff)-[0-9a-f]{8}@example[.]invalid$/);
  assert.equal(await val("select count(*)::int from auth.users where id=$1 and email=$2",[f[role+"Id"],f[role+"Email"]]),1);
 }
 assert.equal(await val("select count(*)::int from academy_private.admins where user_id=$1",[f.staffId]),1);
 assert.equal(await val("select count(*)::int from supabase_migrations.schema_migrations where version='202612080009'"),1);
 assert.equal(await val("select not c.enabled and c.provider is null and not a.enabled and not a.refunds_enabled and a.provider is null and a.capability_hash is null from academy_private.checkout_control c cross join academy_private.commerce_adapter_control a"),true);
 assert.equal(await val("select not enabled from academy_private.release_control"),true);
 assert.equal(await val("select not video_enabled and not resource_enabled and not allow_live_video from academy_private.media_ingest_control"),true);
 assert.equal(await val("select count(*)::int from academy_private.commerce_refund_approvers"),0);
 // Read-only exact random-reference lookup under the test-prefixed key.
 const auth=await razorpay("/v1/payment_links?"+new URLSearchParams({reference_id:randomUUID()}));
 assert.ok(Array.isArray(auth.payment_links)&&auth.payment_links.length===0,"Unexpected provider test preflight");
 console.log("PASS dedicated Razorpay test-key API authentication.");
 await db.query("begin");
 for(const c of scenarios){
  await db.query("insert into academy_courses(id,slug,title,summary,description,level,status,published_at) values($1,$2,$3,'Synthetic Razorpay test','Synthetic no real purchase','beginner','published',now())",[c.course,c.slug,"Synthetic Razorpay "+c.name]);
  await db.query("insert into academy_modules(id,course_id,title,position,is_published) values($1,$2,'Test module',0,true)",[c.module,c.course]);
  await db.query("insert into academy_lessons(id,module_id,course_id,title,kind,position,is_published) values($1,$2,$3,'Test protected lesson','text',0,true)",[c.lesson,c.module,c.course]);
  await db.query("insert into academy_lesson_content(lesson_id,course_id,body_text) values($1,$2,'SYNTHETIC RAZORPAY LEARNER CONTENT ONLY')",[c.lesson,c.course]);
  await db.query("insert into academy_prices(id,course_id,currency,amount_minor,access_days,active) values($1,$2,'INR',1000,30,true)",[c.price,c.course]);
 }
 assert.equal((await db.query("insert into academy_private.commerce_refund_approvers(user_id) values($1) on conflict do nothing returning user_id",[f.otherId])).rowCount,1);
 await db.query("update academy_private.commerce_adapter_control set enabled=true,provider='razorpay-test',refunds_enabled=true,capability_hash=decode($1,'hex') where singleton",[hash]);
 await db.query("update academy_private.checkout_control set enabled=true,provider='razorpay-test' where singleton");
 await db.query("commit");enabled=true;
 const env={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR,NEXT_TELEMETRY_DISABLED:"1",WATCHPACK_POLLING:"1000",ACADEMY_ENABLED:"1",ACADEMY_AUTH_ENABLED:"1",ACADEMY_CATALOGUE_ENABLED:"1",ACADEMY_DEMO_ENABLED:"0",ACADEMY_SIGNUP_ENABLED:"0",ACADEMY_SUPABASE_LOCAL_TEST:"1",ACADEMY_SUPABASE_URL:s.api,ACADEMY_SUPABASE_PUBLISHABLE_KEY:s.key,ACADEMY_COMMERCE_ENABLED:"1",ACADEMY_COMMERCE_PROVIDER:"razorpay-test",ACADEMY_COMMERCE_ORIGIN:origin,ACADEMY_COMMERCE_API_SECRET:credentials.secret,ACADEMY_RAZORPAY_KEY_ID:credentials.keyId,ACADEMY_COMMERCE_WEBHOOK_SECRET:randomBytes(32).toString("hex"),ACADEMY_COMMERCE_CAPABILITY:cap,ACADEMY_RAZORPAY_TEST_ENABLED:"1",ACADEMY_VIDEO_UPLOAD_ENABLED:"0",ACADEMY_RESOURCE_UPLOAD_ENABLED:"0",ACADEMY_VIDEO_DELIVERY_ENABLED:"0",ACADEMY_RESOURCE_DELIVERY_ENABLED:"0"};
 app=spawn(process.execPath,[join(s.website,"node_modules/next/dist/bin/next"),"dev","--webpack","-H","127.0.0.1","-p","3115"],{cwd:s.website,env,stdio:"ignore"});
 await poll("Isolated application preview",async()=>{if(app.exitCode!==null)throw Error("Preview exited");try{return (await fetch(origin,{signal:AbortSignal.timeout(2000)})).ok;}catch{return false;}},45);
 const buyer=await login("learner"),staff=await login("staff"),owner=await login("other"),first=scenarios[0];
 const paid=await checkout(buyer,first),repeat=await checkout(buyer,first);assert.equal(repeat.id,paid.id);assert.equal(repeat.order,paid.order);
 assert.equal(await access(buyer,first),false);assert.equal((await req(lesson(first),buyer)).status,404);
 assert.equal((await req("/academy/orders/"+paid.order,owner)).status,404);
 const forged=await fetch(origin+"/api/academy/commerce/razorpay",{method:"POST",headers:{"x-razorpay-signature":"0".repeat(64)},body:"{}",signal:AbortSignal.timeout(10000)});assert.equal(forged.status,401);await forged.body?.cancel();
 console.log("PASS real Razorpay hosted Checkout reservation/idempotency and denied unpaid/forged access.");
 // No public tunnel or webhook endpoint. The real provider test checks
 // authoritative API reconciliation, not external webhook delivery.
 const cookies=[...jars.get(buyer)].map(([name,value])=>({name,value:encodeURIComponent(value),domain:"127.0.0.1",path:"/",httpOnly:true,secure:false,sameSite:"Lax"}));
 await waitForCommerceBrowser({origin,paths:{hosted:paid.url,order:"/academy/orders/"+paid.order},cookies:{learner:cookies},successMessage:"PASS isolated browser completed the Razorpay test checkout."});
 await poll("Genuine Razorpay capture via reconciliation",async()=>{
  await req("/academy/commerce/reconcile",buyer,{order:paid.order});
  return await access(buyer,first)&&(await record(buyer,paid.order))?.state==="paid";
 });
 const realPaid=razorpayLink(await razorpay("/v1/payment_links/"+paid.id));assert.ok(realPaid&&realPaid.status==="paid");
 const paymentId=await val("select provider_payment_id from academy_private.payments where order_id=$1 and provider='razorpay-test'",[paid.order]);assert.match(paymentId,/^pay_[A-Za-z0-9]{8,120}$/);
 assert.equal(await val("select count(*)::int from academy_private.payments where order_id=$1",[paid.order]),1);
 assert.equal((await req(lesson(first),buyer)).status,200);assert.equal((await req(lesson(first),owner)).status,404);
 console.log("PASS genuine Razorpay hosted test payment and authoritative API reconciliation, one payment, paid lesson and role denial.");
 const partialId=randomUUID(),partial=await razorpay("/v1/payments/"+paymentId+"/refund",{amount:250,speed:"normal",receipt:partialId,notes:{academy_reference:paid.order,academy_test:"1"}},partialId);
 assert.ok(partial.payment_id===paymentId&&partial.amount===250&&partial.currency==="INR");
 await poll("Genuine Razorpay partial refund",async()=>{await req("/academy/commerce/reconcile",buyer,{order:paid.order});return (await record(buyer,paid.order))?.refunded_minor===250;});
 assert.equal(await access(buyer,first),true);
 const refund={order:paid.order,request:randomUUID(),confirm:"synthetic-only"};
 assert.equal((await req("/academy/commerce/refund",staff,refund)).status,404);assert.equal((await req("/academy/commerce/refund",buyer,refund)).status,404);
 assert.equal((await req("/academy/commerce/refund",owner,refund)).status,303);
 await poll("Genuine Razorpay full refund",async()=>{await req("/academy/commerce/reconcile",buyer,{order:paid.order});return (await record(buyer,paid.order))?.state==="refunded"&&(await record(buyer,paid.order))?.refunded_minor===1000;});
 await req("/academy/commerce/refund",owner,refund);
 const refunds=await razorpay("/v1/payments/"+paymentId+"/refunds?count=51&skip=0");
 assert.ok(Array.isArray(refunds.items)&&refunds.items.length===2&&refunds.items.every(x=>x.payment_id===paymentId&&x.status==="processed")&&refunds.items.reduce((n,x)=>n+x.amount,0)===1000);
 assert.equal(await access(buyer,first),false);assert.equal((await req(lesson(first),buyer)).status,404);
 console.log("PASS genuine Razorpay partial and independent approved remaining refund, retry idempotency and revoked access.");
 const cancel=await checkout(buyer,scenarios[1]);
 const cancelled=razorpayLink(await razorpay("/v1/payment_links/"+cancel.id+"/cancel",{}));assert.ok(cancelled&&cancelled.status==="cancelled");
 await poll("Genuine Razorpay cancelled link",async()=>{await req("/academy/commerce/reconcile",buyer,{order:cancel.order});return (await record(buyer,cancel.order))?.state==="failed";});
 assert.equal(await access(buyer,scenarios[1]),false);
 console.log("PASS genuine Razorpay test link cancellation and denied unpaid access; actual provider webhook delivery remains a separate staging check.");
}finally{
 // Close only this run's open test sessions, never unrelated or live data.
 for(const [id,order] of createdSessions)try{
  const snapshot=razorpayLink(await razorpay("/v1/payment_links/"+id));
  if(snapshot?.reference===order&&snapshot.status==="created")await razorpay("/v1/payment_links/"+id+"/cancel",{});
 }catch{console.log("A synthetic test session may remain in the dedicated Razorpay sandbox until expiry.");}
 await stopLocalTestProcess(app);
 if(connected){
  await db.query("rollback").catch(()=>{});
  if(enabled){
   await db.query("begin");try{
    const lock=await db.query("update academy_private.commerce_adapter_control set enabled=false,provider=null,refunds_enabled=false,capability_hash=null where singleton and capability_hash=decode($1,'hex') returning singleton",[hash]);assert.equal(lock.rowCount,1,"Capability changed; refusing unrelated gate change");
    await db.query("update academy_private.checkout_control set enabled=false,provider=null where singleton and provider='razorpay-test'");
    await db.query("delete from academy_private.commerce_refund_approvers where user_id=$1",[f.otherId]);
    for(const c of scenarios){await db.query("update academy_entitlements set revoked_at=coalesce(revoked_at,now()) where course_id=$1",[c.course]);await db.query("update academy_courses set status='draft',published_at=null where id=$1 and slug=$2",[c.course,c.slug]);}
    await db.query("commit");console.log("Razorpay synthetic fixture grants revoked, courses draft, test checkout and refund gates disabled.");
   }catch(e){await db.query("rollback");throw e;}
  }
  await Promise.allSettled(sessions.map(c=>c.auth.signOut()));await db.end();
 }
}
