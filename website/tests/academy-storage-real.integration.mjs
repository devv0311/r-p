// Genuine native Storage test, only on the disposable loopback stack. No
// vendor credentials, actual user files, public release or real payment.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {createClient} from "@supabase/supabase-js";
import {createServerClient} from "@supabase/ssr";
import {spawn} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
import {safeResourceSignedUrl,RESOURCE_TOKEN_TTL} from "../src/lib/academy/media-signing.ts";
import {loadAcademyLocalStack,checked} from "./helpers/academy-local-stack.mjs";
const s=await loadAcademyLocalStack();
const list=await s.service.storage.listBuckets();
if(list.error){
  console.log("BLOCKED: genuine Storage is not available in the retained local stack; no Storage data or policies changed.");
  process.exit(2);
}
const fixture=JSON.parse(await readFile(join(s.directory,"browser-fixture.json"),"utf8"));
assert.match(fixture.staffEmail,/^academy-browser-staff-[0-9a-f]{8}@example[.]invalid$/);
const db=s.db();await db.connect();
const [course,draftModule,lesson,resource,price,order,item]=Array.from({length:7},()=>randomUUID());
const key=course+"/"+lesson+"/"+resource+".txt",bytes=Buffer.from("Synthetic local file fixture.\n");
let enabled=false,created=false,ownerAdded=false,courseCreated=false,orderCreated=false;
const clients=[],jars=new Map();
const appTest=process.env.ACADEMY_STORAGE_APP_TEST==="1";
let preview;
const appOrigin="http://127.0.0.1:3102";
const syntheticProvider="synthetic-local-storage",checkout="storage-"+course;
const sdk=()=>createClient(s.api,s.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,redirect:"error",signal:AbortSignal.timeout(15000)})}});
async function login(email){
  assert.match(email,/^academy-browser-(staff|other|learner)-[0-9a-f]{8}@example[.]invalid$/);
  const link=checked(await s.service.auth.admin.generateLink({type:"magiclink",email}),"generate local OTP");
  const jar=new Map();
  const client=appTest?createServerClient(s.api,s.key,{
    cookieOptions:{name:"sb-academy-local-"+new URL(s.api).port+"-auth-token",httpOnly:true,sameSite:"lax",secure:false},
    cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:values=>{for(const {name,value} of values){if(value)jar.set(name,value);else jar.delete(name);}}},
    global:{fetch:(input,init)=>fetch(input,{...init,redirect:"error",signal:AbortSignal.timeout(15000)})}
  }):sdk();
  jars.set(client,jar);
  checked(await client.auth.verifyOtp({email,type:"email",token:link.properties.email_otp}),"verify local OTP");clients.push(client);return client;
}
async function appDelivery(client=null){
  const headers=client?{cookie:[...jars.get(client)].map(([name,value])=>name+"="+encodeURIComponent(value)).join("; ")}:{};
  return fetch(appOrigin+"/academy/learn/"+course+"/"+lesson+"/delivery/resource/"+resource,{headers,redirect:"manual",signal:AbortSignal.timeout(30000)});
}
async function startPreview(){
  try{await fetch(appOrigin,{signal:AbortSignal.timeout(1000)});throw Error("Port 3102 already occupied");}catch(e){if(e.message==="Port 3102 already occupied")throw e;}
  const env={...process.env,NEXT_TELEMETRY_DISABLED:"1",WATCHPACK_POLLING:"1000",ACADEMY_ENABLED:"1",ACADEMY_AUTH_ENABLED:"1",ACADEMY_CATALOGUE_ENABLED:"0",ACADEMY_DEMO_ENABLED:"0",ACADEMY_SIGNUP_ENABLED:"0",ACADEMY_SUPABASE_LOCAL_TEST:"1",ACADEMY_SUPABASE_URL:s.api,ACADEMY_SUPABASE_PUBLISHABLE_KEY:s.key,ACADEMY_VIDEO_UPLOAD_ENABLED:"0",ACADEMY_RESOURCE_UPLOAD_ENABLED:"0",ACADEMY_VIDEO_DELIVERY_ENABLED:"0",ACADEMY_RESOURCE_DELIVERY_ENABLED:"1"};
  for(const k of Object.keys(env))if(/^(?:ACADEMY_)?SUPABASE_(?:SECRET_KEY|SERVICE_ROLE_KEY|DB_PASSWORD|ACCESS_TOKEN|JWT_SECRET)$/.test(k)||/ACADEMY_LOCAL_MUX_|NODE_OPTIONS/.test(k))delete env[k];
  delete env.VERCEL_ENV;delete env.ACADEMY_REAL_BROWSER_TEST;
  preview=spawn(process.execPath,[join(s.website,"node_modules/next/dist/bin/next"),"dev","--webpack","-H","127.0.0.1","-p","3102"],{cwd:s.website,env,stdio:"ignore"});
  for(let i=0;i<40;i++){
    if(preview.exitCode!==null)throw Error("Isolated local preview exited");
    try{if((await fetch(appOrigin,{signal:AbortSignal.timeout(1500)})).ok)return;}catch{/* boot */}
    await sleep(500);
  }
  throw Error("Isolated local preview did not start");
}
try{
 if(appTest)await startPreview();
 const pair=await db.query("select 1 from auth.users u join academy_private.admins a on a.user_id=u.id where u.id=$1 and u.email=$2",[fixture.staffId,fixture.staffEmail]);assert.equal(pair.rowCount,1);
 assert.deepEqual((await db.query("select video_enabled,resource_enabled,allow_live_video,capability_hash is null as no_capability from academy_private.media_ingest_control")).rows[0],{video_enabled:false,resource_enabled:false,allow_live_video:false,no_capability:true});
 const policy=(await db.query("select policyname from pg_policies where schemaname='storage' and tablename='objects' and policyname in ('academy_resource_read_guard','academy_resource_staff_insert')")).rows.map(r=>r.policyname);
 if(!policy.includes("academy_resource_read_guard"))await db.query(await readFile(new URL("../supabase/optional/academy_private_resource_bucket.sql",import.meta.url),"utf8"));
 if(!policy.includes("academy_resource_staff_insert"))await db.query(await readFile(new URL("../supabase/optional/academy_private_resource_ingest.sql",import.meta.url),"utf8"));
 const bucket=(await db.query("select public,file_size_limit::int as file_size_limit,allowed_mime_types from storage.buckets where id='academy-resources'")).rows[0];
 assert.ok(bucket&&!bucket.public&&bucket.file_size_limit===26214400&&bucket.allowed_mime_types.includes("text/plain"),"Refusing unexpected bucket settings");
 await db.query("notify pgrst, 'reload schema'");
 await db.query("begin");
 await db.query("insert into academy_courses(id,slug,title,summary,description,level) values($1,$2,'Synthetic Storage draft','Summary','Local fixture only','beginner')",[course,"synthetic-storage-"+course.slice(0,8)]);
 await db.query("insert into academy_modules(id,course_id,title,position) values($1,$2,'Fixture module',0)",[draftModule,course]);
 await db.query("insert into academy_lessons(id,module_id,course_id,title,kind,position,duration_seconds) values($1,$2,$3,'Fixture attachment','resource',0,60)",[lesson,draftModule,course]);
 await db.query("insert into academy_private.resources(id,lesson_id,title,object_key) values($1,$2,'Synthetic file',$3)",[resource,lesson,key]);
 await db.query("update academy_private.media_ingest_control set resource_enabled=true where singleton");
 await db.query("commit");enabled=true;courseCreated=true;
 const staff=await login(fixture.staffEmail),other=await login(fixture.otherEmail),learner=await login(fixture.learnerEmail);
 const args={p_course:course,p_lesson:lesson,p_resource:resource};
 assert.ok((await other.rpc("academy_staff_reserve_resource_upload",args)).error);
 assert.equal(checked(await staff.rpc("academy_staff_reserve_resource_upload",args),"reserve exact attachment"),key);
 const bucketClient=staff.storage.from("academy-resources");
 assert.ok((await staff.storage.from("academy-resources").createSignedUploadUrl(key.replace(resource,randomUUID()),{upsert:false})).error);
 const grant=checked(await bucketClient.createSignedUploadUrl(key,{upsert:false}),"create user-scoped upload grant");
 assert.equal(grant.path,key);
 checked(await bucketClient.uploadToSignedUrl(key,grant.token,bytes,{contentType:"text/plain",upsert:false}),"actual private upload");created=true;
 assert.ok((await bucketClient.uploadToSignedUrl(key,grant.token,Buffer.from("overwrite"),{contentType:"text/plain",upsert:false})).error);
 assert.ok((await other.storage.from("academy-resources").createSignedUrl(key,120)).error);
 assert.ok((await bucketClient.createSignedUrl(key,120)).error);
 assert.equal(checked(await staff.rpc("academy_staff_verify_resource_upload",args),"verify actual object metadata"),true);
 const status=(await db.query("select verified_at is not null as verified,rights_approved from academy_private.resources where id=$1",[resource])).rows[0];
 assert.deepEqual(status,{verified:true,rights_approved:false});
 assert.ok((await staff.rpc("academy_owner_approve_resource",{...args,p_rights:true,p_file_reviewed:true})).error);
 const download=checked(await s.service.storage.from("academy-resources").download(key),"trusted test-only byte verification");
 assert.deepEqual(Buffer.from(await download.arrayBuffer()),bytes);
 console.log("PASS genuine local Storage signed upload, exact path/role denial, overwrite denial, byte verification, metadata check, owner-rights separation and draft download denial.");
 // Use only the known synthetic other identity as a temporary independent
 // approver. Never enable the release or checkout controls.
 const paired=await db.query("select count(*)::int as n from auth.users where (id=$1 and email=$2) or (id=$3 and email=$4)",[fixture.otherId,fixture.otherEmail,fixture.learnerId,fixture.learnerEmail]);
 assert.equal(paired.rows[0].n,2);
 const added=await db.query("insert into academy_private.release_approvers(user_id) values($1) on conflict do nothing returning user_id",[fixture.otherId]);ownerAdded=added.rowCount===1;
 assert.ok(ownerAdded,"Expected an ordinary synthetic non-owner fixture");
 assert.equal(checked(await other.rpc("academy_owner_approve_resource",{...args,p_rights:true,p_file_reviewed:true}),"synthetic independent approval"),true);
 await db.query("delete from academy_private.release_approvers where user_id=$1",[fixture.otherId]);ownerAdded=false;
 assert.ok((await learner.storage.from("academy-resources").createSignedUrl(key,RESOURCE_TOKEN_TTL,{download:true})).error,"Draft is not deliverable even after rights approval");
 // Trusted local fixture publication and order ONLY in this disposable database.
 // Do not enable the app publication gate or checkout engine.
 await db.query("begin");
 await db.query("update public.academy_courses set status='published',published_at=now() where id=$1 and slug=$2",[course,"synthetic-storage-"+course.slice(0,8)]);
 await db.query("update public.academy_modules set is_published=true where id=$1 and course_id=$2",[draftModule,course]);
 await db.query("update public.academy_lessons set is_published=true where id=$1 and course_id=$2",[lesson,course]);
 await db.query("insert into public.academy_prices(id,course_id,currency,amount_minor,active) values($1,$2,'INR',1000,true)",[price,course]);
 await db.query("insert into public.academy_orders(id,user_id,provider,provider_checkout_id,currency,subtotal_minor,total_minor) values($1,$2,$3,$4,'INR',1000,1000)",[order,fixture.learnerId,syntheticProvider,checkout]);
 await db.query("insert into public.academy_order_items(id,order_id,course_id,price_id,title_snapshot,amount_minor) values($1,$2,$3,$4,'Synthetic Storage fixture',1000)",[item,order,course,price]);
 await db.query("commit");orderCreated=true;
 assert.ok((await learner.storage.from("academy-resources").createSignedUrl(key,RESOURCE_TOKEN_TTL,{download:true})).error,"Pending checkout cannot deliver");
 assert.equal(checked(await s.service.rpc("academy_fulfill_verified_order",{p_order_id:order,p_provider:syntheticProvider,p_checkout_id:checkout,p_event_id:"storage-event-"+course,p_payment_id:"storage-payment-"+course,p_amount_minor:1000,p_currency:"INR"}),"synthetic verified fulfillment"),"fulfilled");
 const target=checked(await learner.rpc("academy_lesson_delivery_target",{p_course_id:course,p_lesson_id:lesson,p_kind:"resource",p_resource_id:resource}),"learner delivery target");
 assert.equal(target?.object_key,key);
 assert.ok((await s.anon.storage.from("academy-resources").createSignedUrl(key,RESOURCE_TOKEN_TTL,{download:true})).error,"Anonymous must be denied");
 assert.ok((await other.storage.from("academy-resources").createSignedUrl(key,RESOURCE_TOKEN_TTL,{download:true})).error,"Other student must be denied");
 assert.ok((await staff.storage.from("academy-resources").createSignedUrl(key,RESOURCE_TOKEN_TTL,{download:true})).error,"Staff must not bypass entitlement");
 const signed=checked(await learner.storage.from("academy-resources").createSignedUrl(key,RESOURCE_TOKEN_TTL,{download:true}),"entitled learner signed grant");
 const url=safeResourceSignedUrl(signed.signedUrl,s.api,key);assert.ok(url,"Storage URL must match exact route and download parameters");
 const response=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(15000)});
 assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
 if(appTest){
   assert.equal((await appDelivery()).status,404);
   assert.equal((await appDelivery(other)).status,404);
   assert.equal((await appDelivery(staff)).status,404);
   const redirect=await appDelivery(learner);
   assert.equal(redirect.status,303,"Actual protected resource route must redirect only to a signed URL");
   assert.ok(redirect.headers.get("cache-control")?.includes("no-store"));
   const targetUrl=safeResourceSignedUrl(redirect.headers.get("location"),s.api,key);
   assert.ok(targetUrl,"Actual application signed redirect must be narrowly scoped");
   const actual=await fetch(targetUrl,{redirect:"error",signal:AbortSignal.timeout(15000)});
   assert.equal(actual.status,200);assert.deepEqual(Buffer.from(await actual.arrayBuffer()),bytes);
   console.log("PASS actual Next protected resource route served genuine signed Storage bytes; anonymous, unrelated learner and staff denied.");
 }
 await db.query("update public.academy_orders set state='refunded' where id=$1 and provider=$2 and provider_checkout_id=$3 and state='paid'",[order,syntheticProvider,checkout]);
 assert.ok((await learner.storage.from("academy-resources").createSignedUrl(key,RESOURCE_TOKEN_TTL,{download:true})).error,"Refund must prevent new download grants");
 const denied=await learner.rpc("academy_lesson_delivery_target",{p_course_id:course,p_lesson_id:lesson,p_kind:"resource",p_resource_id:resource});
 assert.ok(denied.error||denied.data===null,"Refund must deny app delivery target");
 if(appTest){assert.equal((await appDelivery(learner)).status,404);console.log("PASS actual Next resource route denied a fresh grant after refund.");}
 console.log("PASS genuine paid learner signed download returned exact bytes; anonymous, other student, staff and pending-order denied; refund immediately denied new grants.");

}finally{
 if(preview&&preview.exitCode===null){preview.kill("SIGTERM");await Promise.race([new Promise(resolve=>preview.once("exit",resolve)),sleep(5000)]);}
 await db.query("rollback").catch(()=>{});
 if(ownerAdded)await db.query("delete from academy_private.release_approvers where user_id=$1",[fixture.otherId]);
 if(orderCreated)await db.query("update public.academy_orders set state=case when state='paid' then 'refunded' else 'failed' end where id=$1 and provider=$2 and provider_checkout_id=$3 and state in ('pending','paid')",[order,syntheticProvider,checkout]);
 if(courseCreated)await db.query("update public.academy_courses set status='draft',published_at=null where id=$1 and slug=$2",[course,"synthetic-storage-"+course.slice(0,8)]);
 if(created){const removed=await s.service.storage.from("academy-resources").remove([key]);if(removed.error)console.log("Synthetic fixture object remains for local operator cleanup.");}
 if(enabled)await db.query("update academy_private.media_ingest_control set resource_enabled=false where singleton");
 await Promise.allSettled(clients.map(c=>c.auth.signOut()));
 await db.end();
}
