// Actual Next SSR + native loopback Supabase Auth/PostgREST + local hosted
// payment simulator. No card data, real customer, seller account or payment.
import assert from "node:assert/strict";
import {randomUUID,randomBytes,createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
import {createServerClient} from "@supabase/ssr";
import {loadAcademyLocalStack,checked} from "./helpers/academy-local-stack.mjs";
import {startCommerceSandbox} from "./fixtures/academy-commerce-sandbox.mjs";

const embedded=process.env.ACADEMY_COMMERCE_EMBEDDED_TEST==="1"?await (await import("./fixtures/academy-commerce-embedded.mjs")).startEmbeddedCommerceDatabase():null;
const s=embedded?.s??await loadAcademyLocalStack(),db=s.db();
if(!embedded)try{await db.connect();}catch{console.error("BLOCKED: the retained native database is not running. Use npm run test:academy:resume in the Mac Terminal.");process.exit(2);}
const fixture=embedded?.fixture??JSON.parse(await readFile(join(s.directory,"browser-fixture.json"),"utf8"));
console.log(embedded?"Actual Next application with embedded PostgreSQL/RLS and simulated Auth/REST (not native Supabase).":"Actual Next application with genuine native Supabase Auth/REST.");
const cap=randomBytes(32).toString("hex"),hash=createHash("sha256").update(cap).digest("hex");
const secret=randomBytes(32).toString("hex"),webhook=randomBytes(32).toString("hex");
const appOrigin="http://127.0.0.1:3115",prefix="synthetic-commerce-"+randomUUID().slice(0,8);
const scenarios=["purchase","late","dispute","reconcile","expired",...(process.env.ACADEMY_COMMERCE_BROWSER_TEST==="1"?["browser-paid"]:[])].map(name=>({name,course:randomUUID(),price:randomUUID(),module:randomUUID(),lesson:randomUUID(),slug:prefix+"-"+name}));
const sessions=[],jars=new Map();
let app,provider,enabled=false,created=false,ownerAdded=false;
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
async function login(role){
 const email=fixture[role+"Email"];
 assert.match(email,/^academy-browser-(staff|other|learner)-[0-9a-f]{8}@example[.]invalid$/);
 const link=checked(await s.service.auth.admin.generateLink({type:"magiclink",email}),"generate isolated OTP"),jar=new Map();
 const client=createServerClient(s.api,s.key,{cookieOptions:{name:"sb-academy-local-"+new URL(s.api).port+"-auth-token",httpOnly:true,sameSite:"lax",secure:false},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:values=>{for(const {name,value} of values){if(value)jar.set(name,value);else jar.delete(name);}}},global:{fetch:(input,init)=>fetch(input,{...init,redirect:"error",signal:AbortSignal.timeout(15000)})}});
 const result=checked(await client.auth.verifyOtp({email,type:"email",token:link.properties.email_otp}),"verify genuine local OTP");
 assert.equal(result.user.id,fixture[role+"Id"]);sessions.push(client);jars.set(client,jar);return client;
}
async function request(path,client=null,body=null,origin=appOrigin){
 const headers=client?{cookie:[...jars.get(client)].map(([name,value])=>name+"="+encodeURIComponent(value)).join("; ")}:{};
 if(body){headers.origin=origin;headers["content-type"]="application/x-www-form-urlencoded";}
 const r=await fetch(appOrigin+path,{headers,method:body?"POST":"GET",body:body?new URLSearchParams(body):undefined,redirect:"manual",signal:AbortSignal.timeout(35000)});
 const result={status:r.status,location:r.headers.get("location"),text:await r.text()};return result;
}
const access=async(client,c)=>checked(await client.rpc("academy_has_course_access",{p_course_id:c.course}),"check native entitlement");
const record=async(client,id)=>checked(await client.rpc("academy_my_payment_records",{p_order:id}),"read own native ledger")[0];
const lessonPath=c=>"/academy/learn/"+c.course+"/"+c.lesson;
async function startPreview(){
 try{await fetch(appOrigin,{signal:AbortSignal.timeout(1000)});throw Error("Port 3115 is occupied");}catch(e){if(e.message==="Port 3115 is occupied")throw e;}
 const env={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR,NEXT_TELEMETRY_DISABLED:"1",WATCHPACK_POLLING:"1000",ACADEMY_ENABLED:"1",ACADEMY_AUTH_ENABLED:"1",ACADEMY_CATALOGUE_ENABLED:"1",ACADEMY_DEMO_ENABLED:"0",ACADEMY_SIGNUP_ENABLED:"0",ACADEMY_SUPABASE_LOCAL_TEST:"1",ACADEMY_SUPABASE_URL:s.api,ACADEMY_SUPABASE_PUBLISHABLE_KEY:s.key,ACADEMY_COMMERCE_ENABLED:"1",ACADEMY_COMMERCE_PROVIDER:"local-sandbox",ACADEMY_COMMERCE_ORIGIN:appOrigin,ACADEMY_COMMERCE_API_ORIGIN:provider.origin,ACADEMY_COMMERCE_API_SECRET:secret,ACADEMY_COMMERCE_WEBHOOK_SECRET:webhook,ACADEMY_COMMERCE_CAPABILITY:cap,ACADEMY_VIDEO_UPLOAD_ENABLED:"0",ACADEMY_RESOURCE_UPLOAD_ENABLED:"0",ACADEMY_VIDEO_DELIVERY_ENABLED:"0",ACADEMY_RESOURCE_DELIVERY_ENABLED:"0",ACADEMY_STRIPE_TEST_ENABLED:"0"};
 app=spawn(process.execPath,[join(s.website,"node_modules/next/dist/bin/next"),"dev","--webpack","-H","127.0.0.1","-p","3115"],{cwd:s.website,env,stdio:"ignore"});
 for(let i=0;i<60;i++){
  if(app.exitCode!==null)throw Error("Isolated preview exited");
  try{if((await fetch(appOrigin,{signal:AbortSignal.timeout(2000)})).ok)return;}catch{/* boot */}
  await sleep(500);
 }
 throw Error("Isolated preview did not start");
}
try{
 for(const role of ["learner","staff","other"]){
  assert.match(fixture[role+"Email"],/^academy-browser-(learner|staff|other)-[0-9a-f]{8}@example[.]invalid$/);
  assert.equal(await val("select count(*)::int from auth.users where id=$1 and email=$2",[fixture[role+"Id"],fixture[role+"Email"]]),1);
 }
 assert.equal(await val("select count(*)::int from academy_private.admins where user_id=$1",[fixture.staffId]),1);
 assert.equal(await val("select count(*)::int from supabase_migrations.schema_migrations where version='202612070008'"),1,"Apply the guarded local migration first.");
 assert.equal(await val("select not enabled and not refunds_enabled and provider is null and capability_hash is null from academy_private.commerce_adapter_control where singleton"),true);
 assert.equal(await val("select not enabled and provider is null from academy_private.checkout_control where singleton"),true);
 assert.equal(await val("select not enabled from academy_private.release_control where singleton"),true);
 assert.equal(await val("select not video_enabled and not resource_enabled and not allow_live_video from academy_private.media_ingest_control where singleton"),true);
 await db.query("begin");
 for(const c of scenarios){
  await db.query("insert into academy_courses(id,slug,title,summary,description,level,status,published_at) values($1,$2,$3,'Synthetic local fixture','Local synthetic fixture only','beginner','published',now())",[c.course,c.slug,"Synthetic commerce "+c.name]);
  await db.query("insert into academy_modules(id,course_id,title,position,is_published) values($1,$2,'Fixture module',0,true)",[c.module,c.course]);
  await db.query("insert into academy_lessons(id,module_id,course_id,title,kind,position,is_published) values($1,$2,$3,'Fixture protected lesson','text',0,true)",[c.lesson,c.module,c.course]);
  await db.query("insert into academy_lesson_content(lesson_id,course_id,body_text) values($1,$2,'SYNTHETIC LEARNER CONTENT ONLY')",[c.lesson,c.course]);
  await db.query("insert into academy_prices(id,course_id,currency,amount_minor,access_days,active) values($1,$2,'INR',1000,30,true)",[c.price,c.course]);
 }
 const added=await db.query("insert into academy_private.commerce_refund_approvers(user_id) values($1) on conflict do nothing returning user_id",[fixture.otherId]);
 assert.equal(added.rowCount,1,"Refusing existing refund approver");
 await db.query("update academy_private.commerce_adapter_control set enabled=true,provider='local-sandbox',refunds_enabled=true,capability_hash=decode($1,'hex') where singleton",[hash]);
 await db.query("update academy_private.checkout_control set enabled=true,provider='local-sandbox' where singleton");
 await db.query("commit");created=true;ownerAdded=true;enabled=true;
 provider=await startCommerceSandbox({appOrigin,port:3116,apiSecret:secret,webhookSecret:webhook});await startPreview();
 const buyer=await login("learner"),staff=await login("staff"),owner=await login("other");
 const first=scenarios[0],form={course:first.course,price:first.price};
 assert.equal((await request("/academy/commerce/checkout",buyer,form,"http://127.0.0.1:3199")).status,403);
 assert.match((await request("/academy/commerce/checkout",null,form)).location,/\/academy\/sign-in/);
 const page=await request("/academy/checkout/"+first.course,buyer);assert.equal(page.status,200);assert.ok(page.text.includes("Continue to test payment"));
 assert.match((await request("/academy/commerce/checkout",buyer,{course:first.course,price:randomUUID()})).location,/notice=unavailable/);
 async function checkout(c){
  const r=await request("/academy/commerce/checkout",buyer,{course:c.course,price:c.price});
  assert.equal(r.status,303);assert.ok(r.location?.startsWith(provider.origin+"/pay/"),"Expected exact simulator redirect");
  const ck=r.location.split("/").at(-1),id=provider.snapshot(ck).reference;return {ck,id,url:r.location};
 }
 const [a,b]=await Promise.all([checkout(first),checkout(first)]);assert.equal(a.ck,b.ck);assert.equal(a.id,b.id);assert.equal(provider.sessions.size,1);
 assert.equal((await request("/academy/orders/"+a.id,buyer)).status,200);assert.equal((await request("/academy/orders/"+a.id,owner)).status,404);
 assert.equal((await request(lessonPath(first),buyer)).status,404);assert.equal(await access(buyer,first),false);
 assert.equal((await provider.emit(a.ck,{badSignature:true})).status,401);
 const eventId="sandboxevent_"+randomUUID().replaceAll("-","");
 assert.equal((await provider.emit(a.ck,{eventId,bodyOverride:JSON.stringify({id:eventId,checkout_id:a.ck,test:true,state:"paid",amount_minor:1000})})).status,204);
 assert.equal(await access(buyer,first),false,"Untrusted event state cannot grant");
 provider.setState(a.ck,"paid");provider.sessions.get(a.ck).amount_minor=999;
 assert.equal((await provider.emit(a.ck)).status,204);assert.equal(await access(buyer,first),false);
 provider.sessions.get(a.ck).amount_minor=1000;
 const captured=await provider.emit(a.ck);assert.equal(captured.status,204);
 assert.equal((await provider.emit(a.ck,{eventId:captured.eventId,bodyOverride:captured.raw})).status,204);
 assert.equal((await provider.emit(a.ck,{eventId:captured.eventId,bodyOverride:JSON.stringify({id:captured.eventId,checkout_id:a.ck,test:true,changed:true})})).status,503);
 assert.equal(await access(buyer,first),true);assert.equal((await record(buyer,a.id)).state,"paid");
 assert.equal(await val("select count(*)::int from academy_private.payments where order_id=$1",[a.id]),1);
 assert.equal(await val("select count(*)::int from academy_entitlements e join academy_order_items i on i.id=e.order_item_id where i.order_id=$1",[a.id]),1);
 const paid=await request("/academy/orders/"+a.id,buyer);assert.equal(paid.status,200);assert.ok(paid.text.includes("Continue learning")&&paid.text.includes("not a tax invoice"));
 const lesson=await request(lessonPath(first),buyer);assert.equal(lesson.status,200);assert.ok(lesson.text.includes("SYNTHETIC LEARNER CONTENT ONLY"));
 assert.equal((await request(lessonPath(first),owner)).status,404);assert.equal((await request(lessonPath(first),staff)).status,404);
 console.log("PASS actual Next checkout, role-scoped Auth/RLS, concurrent reservation, callback signature/authoritative capture/replay, isolated paid lesson and receipt.");
 const staffPage=await request("/academy/admin/commerce",staff),ownerPage=await request("/academy/admin/commerce",owner);
 assert.equal(staffPage.status,200);assert.ok(!staffPage.text.includes("Request test refund"));assert.equal(ownerPage.status,200);assert.ok(ownerPage.text.includes("Request test refund"));
 if(process.env.ACADEMY_COMMERCE_BROWSER_TEST==="1"){
  assert.equal(embedded,null,"Browser acceptance requires the genuine native local stack");
  const {waitForCommerceBrowser}=await import("./helpers/academy-commerce-browser-bridge.mjs");
  const cookiesFor=client=>[...jars.get(client)].map(([name,value])=>({name,value:encodeURIComponent(value),domain:"127.0.0.1",path:"/",httpOnly:true,secure:false,sameSite:"Lax"}));
  await waitForCommerceBrowser({origin:appOrigin,paths:{checkout:"/academy/checkout/"+scenarios[4].course,successCheckout:"/academy/checkout/"+scenarios[5].course,receipt:"/academy/orders/"+a.id,orders:"/academy/orders",studio:"/academy/admin/commerce"},cookies:{learner:cookiesFor(buyer),staff:cookiesFor(staff),owner:cookiesFor(owner)}});
 }
 provider.simulateRefund(a.ck,250);assert.equal((await provider.emit(a.ck)).status,204);
 assert.equal((await record(buyer,a.id)).refunded_minor,250);assert.equal(await access(buyer,first),true);
 const refund={order:a.id,request:randomUUID(),confirm:"synthetic-only"};
 assert.equal((await request("/academy/commerce/refund",staff,refund)).status,404);assert.equal((await request("/academy/commerce/refund",buyer,refund)).status,404);
 assert.match((await request("/academy/commerce/refund",owner,refund)).location,/notice=checked/);
 assert.equal((await record(buyer,a.id)).state,"refunded");assert.equal((await record(buyer,a.id)).refunded_minor,1000);
 await request("/academy/commerce/refund",owner,refund);
 assert.equal(provider.snapshot(a.ck).refunds.length,2);assert.equal(await access(buyer,first),false);
 assert.equal((await request(lessonPath(first),buyer)).status,404);
 console.log("PASS partial/full verified refunds, independent approval, retry idempotency and immediate protected lesson denial.");
 const late=await checkout(scenarios[1]);provider.setState(late.ck,"failed");assert.equal((await provider.emit(late.ck)).status,204);
 provider.setState(late.ck,"paid");assert.equal((await provider.emit(late.ck)).status,204);assert.equal((await record(buyer,late.id)).state,"review");assert.equal(await access(buyer,scenarios[1]),false);
 const disputed=await checkout(scenarios[2]);provider.setState(disputed.ck,"paid");assert.equal((await provider.emit(disputed.ck)).status,204);
 provider.setState(disputed.ck,"disputed");assert.equal((await provider.emit(disputed.ck)).status,204);provider.setState(disputed.ck,"paid");assert.equal((await provider.emit(disputed.ck)).status,204);
 assert.equal((await record(buyer,disputed.id)).state,"disputed");assert.equal(await access(buyer,scenarios[2]),false);
 const verify=await checkout(scenarios[3]);provider.setState(verify.ck,"paid");assert.equal(await access(buyer,scenarios[3]),false);
 assert.equal((await request("/academy/commerce/reconcile",null,{order:verify.id})).status,404);
 assert.match((await request("/academy/commerce/reconcile",buyer,{order:verify.id})).location,/notice=checked/);
 assert.equal(await access(buyer,scenarios[3]),true);
 const expired=await checkout(scenarios[4]);const hosted=await fetch(expired.url,{method:"POST",headers:{origin:provider.origin,"content-type":"application/x-www-form-urlencoded"},body:"scenario=expired",redirect:"manual",signal:AbortSignal.timeout(35000)});assert.equal(hosted.status,303);
 assert.equal((await record(buyer,expired.id)).state,"expired");assert.equal(await access(buyer,scenarios[4]),false);
 console.log("PASS late capture review, dispute revocation, missing callback reconciliation and hosted expiry; all local synthetic only.");
}finally{
 if(app&&app.exitCode===null){app.kill("SIGTERM");await Promise.race([new Promise(resolve=>app.once("exit",resolve)),sleep(5000)]);}
 if(provider)await provider.close();
 await db.query("rollback").catch(()=>{});
 if(enabled){await db.query("begin");try{
  const locked=await db.query("update academy_private.commerce_adapter_control set enabled=false,refunds_enabled=false,provider=null,capability_hash=null where singleton and capability_hash=decode($1,'hex') returning singleton",[hash]);
  if(locked.rowCount===1)await db.query("update academy_private.checkout_control set enabled=false,provider=null where singleton and provider='local-sandbox'");
  else throw Error("Commerce capability changed; refusing to overwrite other test control");
  if(ownerAdded)await db.query("delete from academy_private.commerce_refund_approvers where user_id=$1",[fixture.otherId]);
  if(created)for(const c of scenarios){
   await db.query("update academy_entitlements set revoked_at=coalesce(revoked_at,now()) where course_id=$1",[c.course]);
   await db.query("update academy_courses set status='draft',published_at=null where id=$1 and slug=$2",[c.course,c.slug]);
  }
  await db.query("commit");console.log("Synthetic fixture courses returned to draft, test grants revoked and commerce controls disabled.");
 }catch(e){await db.query("rollback");throw e;}}
 await Promise.allSettled(sessions.map(c=>c.auth.signOut()));
 await db.end();
 if(embedded)await embedded.close();
}
