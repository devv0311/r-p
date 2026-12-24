// Genuine Stripe sandbox acceptance, opt-in only. No live key, real card,
// actual learner, financial account creation, public tunnel or production DB.
// A local authorized browser runner completes the hosted *test* transaction.
import assert from "node:assert/strict";
import {randomUUID,randomBytes,createHash} from "node:crypto";
import {readFile,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
import {createServerClient} from "@supabase/ssr";
import {loadAcademyLocalStack,checked} from "./helpers/academy-local-stack.mjs";
import {readStripeTestCredential,startStripeCli,stripeCliAvailable,stripeTestNetworkEnv,stopLocalTestProcess} from "./helpers/academy-stripe-test-local.mjs";
import {waitForCommerceBrowser} from "./helpers/academy-commerce-browser-bridge.mjs";
import ts from "typescript";
if(process.env.ACADEMY_REAL_STRIPE_TEST!=="1"||process.env.VERCEL_ENV)throw Error("Explicit isolated Stripe test opt-in required");
const website=join(dirname(fileURLToPath(import.meta.url)),"..");
const apiKey=await readStripeTestCredential(join(website,".env.academy-stripe-test"));
if(!apiKey){console.log("BLOCKED: authorized dedicated Stripe sandbox test credentials required. No external request made.");process.exit(2);}
if(!stripeCliAvailable()){console.log("BLOCKED: official Stripe CLI is required for genuine local webhook forwarding. No external request made.");process.exit(2);}
if(process.env.ACADEMY_COMMERCE_BROWSER_TEST!=="1"||!/^[a-f0-9]{64}$/.test(process.env.ACADEMY_COMMERCE_BROWSER_TOKEN??"")){
 console.log("BLOCKED: a one-use local browser acceptance challenge is required. No external request made.");process.exit(2);
}
let s;try{s=await loadAcademyLocalStack();}catch{console.log("BLOCKED: the retained isolated native Supabase receipt/stack is unavailable. No external request made.");process.exit(2);}
// Same pure TypeScript contract used by Next and unit tests. Transpile only
// these exact project files in the test process (Node ESM requires extensions).
const uri=text=>"data:text/javascript;base64,"+Buffer.from(text).toString("base64");
const src=async name=>ts.transpileModule(await readFile(new URL("../src/lib/academy/"+name+".ts",import.meta.url),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const inputUri=uri(await src("input")),contractUri=uri((await src("commerce-contract")).replace('"./input"',JSON.stringify(inputUri)));
const {STRIPE_VERSION,stripeSession,safeStripeCheckoutUrl}=await import(uri((await src("stripe-test-contract")).replace('"./input"',JSON.stringify(inputUri)).replace('"./commerce-contract"',JSON.stringify(contractUri))));
const f=JSON.parse(await readFile(join(s.directory,"browser-fixture.json"),"utf8"));
const origin="http://127.0.0.1:3115",db=s.db(),cap=randomBytes(32).toString("hex"),hash=createHash("sha256").update(cap).digest("hex");
const prefix="synthetic-commerce-stripe-"+randomUUID().slice(0,8),scenarios=["purchase","expire"].map(name=>({name,course:randomUUID(),price:randomUUID(),module:randomUUID(),lesson:randomUUID(),slug:prefix+"-"+name}));
const sessions=[],jars=new Map(),createdSessions=new Map();let app,cli,work,connected=false,enabled=false;
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
async function stripe(path,body,idem){
 const r=await fetch("https://api.stripe.com"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+apiKey,"Stripe-Version":STRIPE_VERSION,...(body?{"Content-Type":"application/x-www-form-urlencoded"}:{}),...(idem?{"Idempotency-Key":idem}:{})},...(body?{body:new URLSearchParams(body)}:{}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
 if(!r.ok){await r.body?.cancel();throw Error("Stripe sandbox API did not accept test request (HTTP "+r.status+")");}
 const result=await r.json();
 if(!result||typeof result!=="object"||result.livemode===true)throw Error("Refusing non-test or invalid Stripe response");
 return result;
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
 const r=await req("/academy/commerce/checkout",buyer,{course:c.course,price:c.price});assert.equal(r.status,303,"Actual app checkout must redirect");
 let url;try{url=new URL(r.location);}catch{throw Error("Stripe test Checkout could not be opened");}
 const id=url.pathname.split("/").at(-1);assert.ok(safeStripeCheckoutUrl(url.toString(),id),"Refusing unexpected or non-test hosted Checkout URL");
 const session=stripeSession(await stripe("/v1/checkout/sessions/"+id));assert.ok(session&&session.id===id&&session.amount===1000&&session.currency==="USD"&&session.status==="open","Provider must return exact unpaid test quote");
 const row=await db.query("select o.id from academy_orders o join academy_order_items i on i.order_id=o.id join academy_private.checkout_attempts a on a.order_id=o.id where o.id=$1 and o.provider='stripe-test' and a.bound_checkout_id=$2 and i.course_id=$3 and o.user_id=$4 and o.state='pending'",[session.reference,id,c.course,f.learnerId]);
 assert.equal(row.rowCount,1,"Canonical order binding required");
 createdSessions.set(id,session.reference);return {id,order:session.reference,url:url.toString()};
}
try{
 for(const port of [3115,3119])try{await fetch("http://127.0.0.1:"+port,{signal:AbortSignal.timeout(1000)});throw Error("Test port "+port+" already in use");}catch(e){if(e.message==="Test port "+port+" already in use")throw e;}
 await db.connect();connected=true;
 for(const role of ["learner","other","staff"]){
  assert.match(f[role+"Email"],/^academy-browser-(learner|other|staff)-[0-9a-f]{8}@example[.]invalid$/);
  assert.equal(await val("select count(*)::int from auth.users where id=$1 and email=$2",[f[role+"Id"],f[role+"Email"]]),1);
 }
 assert.equal(await val("select count(*)::int from academy_private.admins where user_id=$1",[f.staffId]),1);
 assert.equal(await val("select count(*)::int from supabase_migrations.schema_migrations where version='202612070008'"),1);
 assert.equal(await val("select not c.enabled and c.provider is null and not a.enabled and not a.refunds_enabled and a.provider is null and a.capability_hash is null from academy_private.checkout_control c cross join academy_private.commerce_adapter_control a"),true);
 assert.equal(await val("select not enabled from academy_private.release_control"),true);
 assert.equal(await val("select not video_enabled and not resource_enabled and not allow_live_video from academy_private.media_ingest_control"),true);
 assert.equal(await val("select count(*)::int from academy_private.commerce_refund_approvers"),0);
 // First external request is read-only verification, with test-prefixed key.
 const balance=await stripe("/v1/balance");assert.equal(balance.livemode,false,"Refusing non-test Stripe balance");
 work=await mkdtemp(join(tmpdir(),"academy-stripe-test-"));
 const listener=await startStripeCli({origin,apiKey,home:work});cli=listener.child;
 console.log("PASS dedicated test API and official local Stripe webhook listener verified (no live mode).");
 await db.query("begin");
 for(const c of scenarios){
  await db.query("insert into academy_courses(id,slug,title,summary,description,level,status,published_at) values($1,$2,$3,'Synthetic Stripe test','Synthetic no real purchase','beginner','published',now())",[c.course,c.slug,"Synthetic Stripe "+c.name]);
  await db.query("insert into academy_modules(id,course_id,title,position,is_published) values($1,$2,'Test module',0,true)",[c.module,c.course]);
  await db.query("insert into academy_lessons(id,module_id,course_id,title,kind,position,is_published) values($1,$2,$3,'Test protected lesson','text',0,true)",[c.lesson,c.module,c.course]);
  await db.query("insert into academy_lesson_content(lesson_id,course_id,body_text) values($1,$2,'SYNTHETIC STRIPE LEARNER CONTENT ONLY')",[c.lesson,c.course]);
  await db.query("insert into academy_prices(id,course_id,currency,amount_minor,access_days,active) values($1,$2,'USD',1000,30,true)",[c.price,c.course]);
 }
 assert.equal((await db.query("insert into academy_private.commerce_refund_approvers(user_id) values($1) on conflict do nothing returning user_id",[f.otherId])).rowCount,1);
 await db.query("update academy_private.commerce_adapter_control set enabled=true,provider='stripe-test',refunds_enabled=true,capability_hash=decode($1,'hex') where singleton",[hash]);
 await db.query("update academy_private.checkout_control set enabled=true,provider='stripe-test' where singleton");
 await db.query("commit");enabled=true;
 const env={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR,NEXT_TELEMETRY_DISABLED:"1",WATCHPACK_POLLING:"1000",ACADEMY_ENABLED:"1",ACADEMY_AUTH_ENABLED:"1",ACADEMY_CATALOGUE_ENABLED:"1",ACADEMY_DEMO_ENABLED:"0",ACADEMY_SIGNUP_ENABLED:"0",ACADEMY_SUPABASE_LOCAL_TEST:"1",ACADEMY_SUPABASE_URL:s.api,ACADEMY_SUPABASE_PUBLISHABLE_KEY:s.key,ACADEMY_COMMERCE_ENABLED:"1",ACADEMY_COMMERCE_PROVIDER:"stripe-test",ACADEMY_COMMERCE_ORIGIN:origin,ACADEMY_COMMERCE_API_SECRET:apiKey,ACADEMY_COMMERCE_WEBHOOK_SECRET:listener.webhookSecret,ACADEMY_COMMERCE_CAPABILITY:cap,ACADEMY_STRIPE_TEST_ENABLED:"1",ACADEMY_VIDEO_UPLOAD_ENABLED:"0",ACADEMY_RESOURCE_UPLOAD_ENABLED:"0",ACADEMY_VIDEO_DELIVERY_ENABLED:"0",ACADEMY_RESOURCE_DELIVERY_ENABLED:"0"};
 app=spawn(process.execPath,[join(s.website,"node_modules/next/dist/bin/next"),"dev","--webpack","-H","127.0.0.1","-p","3115"],{cwd:s.website,env:{...stripeTestNetworkEnv(),...env},stdio:"ignore"});
 await poll("Isolated application preview",async()=>{if(app.exitCode!==null)throw Error("Preview exited");try{return (await fetch(origin,{signal:AbortSignal.timeout(2000)})).ok;}catch{return false;}},45);
 const buyer=await login("learner"),staff=await login("staff"),owner=await login("other"),first=scenarios[0];
 const paid=await checkout(buyer,first),repeat=await checkout(buyer,first);assert.equal(repeat.id,paid.id);assert.equal(repeat.order,paid.order);
 assert.equal(await access(buyer,first),false);assert.equal((await req(lesson(first),buyer)).status,404);
 assert.equal((await req("/academy/orders/"+paid.order,owner)).status,404);
 const forged=await fetch(origin+"/api/academy/commerce/stripe",{method:"POST",headers:{"stripe-signature":"t=1,v1="+"0".repeat(64)},body:"{}",signal:AbortSignal.timeout(10000)});assert.equal(forged.status,401);await forged.body?.cancel();
 console.log("PASS real Stripe hosted Checkout reservation/idempotency and denied unpaid/forged access.");
 // Browser runner checks the genuine page is in Stripe test mode before
 // interacting with it, using only documented synthetic card number/details.
 // It cannot grant access: actual forwarded events and authoritative API reads
 // must subsequently create the ledger and entitlement.
 const cookies=[...jars.get(buyer)].map(([name,value])=>({name,value:encodeURIComponent(value),domain:"127.0.0.1",path:"/",httpOnly:true,secure:false,sameSite:"Lax"}));
 await waitForCommerceBrowser({origin,paths:{hosted:paid.url,order:"/academy/orders/"+paid.order},cookies:{learner:cookies},successMessage:"PASS isolated browser completed the genuine Stripe test checkout."});
 await poll("Genuine Stripe forwarded capture",async()=>{
  if(cli.exitCode!==null)throw Error("Stripe listener exited");
  return await access(buyer,first)&&(await record(buyer,paid.order))?.state==="paid"&&await val("select exists(select 1 from academy_private.commerce_event_receipts where provider='stripe-test' and order_id=$1 and event_id like 'evt_%' and outcome='processed')",[paid.order]);
 });
 const realPaid=stripeSession(await stripe("/v1/checkout/sessions/"+paid.id));assert.ok(realPaid&&realPaid.paymentStatus==="paid"&&realPaid.paymentId&&realPaid.status==="complete");
 assert.equal(await val("select count(*)::int from academy_private.payments where order_id=$1",[paid.order]),1);
 assert.equal((await req(lesson(first),buyer)).status,200);assert.equal((await req(lesson(first),owner)).status,404);
 console.log("PASS genuine Stripe CLI signed callback + authoritative capture, one payment, paid lesson and role denial.");
 const partial=await stripe("/v1/refunds",{payment_intent:realPaid.paymentId,amount:"250","metadata[academy_reference]":paid.order},"academy-test-partial-"+paid.order);
 assert.ok(partial.object==="refund"&&partial.payment_intent===realPaid.paymentId&&partial.amount===250&&partial.currency==="usd");
 await poll("Genuine Stripe partial refund",async()=>(await record(buyer,paid.order))?.refunded_minor===250);
 assert.equal(await access(buyer,first),true);
 const refund={order:paid.order,request:randomUUID(),confirm:"synthetic-only"};
 assert.equal((await req("/academy/commerce/refund",staff,refund)).status,404);assert.equal((await req("/academy/commerce/refund",buyer,refund)).status,404);
 const refundResponse=await req("/academy/commerce/refund",owner,refund);assert.equal(refundResponse.status,303);
 await poll("Genuine Stripe full refund",async()=>(await record(buyer,paid.order))?.state==="refunded"&&(await record(buyer,paid.order))?.refunded_minor===1000);
 await req("/academy/commerce/refund",owner,refund);
 const refunds=await stripe("/v1/refunds?"+new URLSearchParams({payment_intent:realPaid.paymentId,limit:"50"}));
 assert.ok(refunds.has_more===false&&Array.isArray(refunds.data)&&refunds.data.length===2&&refunds.data.every(x=>x.object==="refund"&&x.livemode!==true&&x.payment_intent===realPaid.paymentId&&x.status==="succeeded")&&refunds.data.reduce((n,x)=>n+x.amount,0)===1000);
 assert.equal(await access(buyer,first),false);assert.equal((await req(lesson(first),buyer)).status,404);
 console.log("PASS genuine Stripe partial and approved remaining refund, exactly two provider refunds, retry idempotency and revoked learner access.");
 const expiry=await checkout(buyer,scenarios[1]);
 const expired=stripeSession(await stripe("/v1/checkout/sessions/"+expiry.id+"/expire",{},"academy-test-expire-"+expiry.order));assert.ok(expired&&expired.status==="expired");
 await poll("Genuine Stripe expiry callback",async()=>(await record(buyer,expiry.order))?.state==="expired");
 assert.equal(await access(buyer,scenarios[1]),false);
 console.log("PASS genuine Stripe hosted expiry and denied unpaid access.");
}finally{
 // Close only this run's open test sessions, never unrelated or live data.
 for(const [id,order] of createdSessions)try{
  const snapshot=stripeSession(await stripe("/v1/checkout/sessions/"+id));
  if(snapshot?.reference===order&&snapshot.status==="open")await stripe("/v1/checkout/sessions/"+id+"/expire",{},"academy-test-cleanup-"+order);
 }catch{console.log("A synthetic test session may remain in the dedicated Stripe sandbox until expiry.");}
 await stopLocalTestProcess(cli);await stopLocalTestProcess(app);
 if(connected){
  await db.query("rollback").catch(()=>{});
  if(enabled){
   await db.query("begin");try{
    const lock=await db.query("update academy_private.commerce_adapter_control set enabled=false,provider=null,refunds_enabled=false,capability_hash=null where singleton and capability_hash=decode($1,'hex') returning singleton",[hash]);assert.equal(lock.rowCount,1,"Capability changed; refusing unrelated gate change");
    await db.query("update academy_private.checkout_control set enabled=false,provider=null where singleton and provider='stripe-test'");
    await db.query("delete from academy_private.commerce_refund_approvers where user_id=$1",[f.otherId]);
    for(const c of scenarios){await db.query("update academy_entitlements set revoked_at=coalesce(revoked_at,now()) where course_id=$1",[c.course]);await db.query("update academy_courses set status='draft',published_at=null where id=$1 and slug=$2",[c.course,c.slug]);}
    await db.query("commit");console.log("Stripe synthetic fixture grants revoked, courses draft, test checkout and refund gates disabled.");
   }catch(e){await db.query("rollback");throw e;}
  }
  await Promise.allSettled(sessions.map(c=>c.auth.signOut()));await db.end();
 }
 if(work)await rm(work,{recursive:true,force:true});
}
