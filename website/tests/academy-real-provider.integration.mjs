// Optional explicit test; never loaded by npm test or the web application.
// Exercises real local Auth, Mailpit, PostgREST and the actual migration stack.
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import pg from "pg";
import {randomUUID} from "node:crypto";
import {setTimeout as sleep} from "node:timers/promises";
import {createClient} from "@supabase/supabase-js";

const env = process.env;
if (env.ACADEMY_REAL_TEST !== "1" || !env.ACADEMY_REAL_TEST_STATUS ||
    !env.ACADEMY_REAL_TEST_DIR || env.VERCEL_ENV) {
  throw new Error("Run only using the isolated academy-real-test.sh runner.");
}
const status = Object.fromEntries((await readFile(env.ACADEMY_REAL_TEST_STATUS,"utf8")).split(/\r?\n/).flatMap(line=>{
  const m=/^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line.trim());
  if (!m) return [];
  const value=m[2].trim().replace(/^"|"$/g,"").replace(/^'|'$/g,"");
  return [[m[1],value]];
}));
function loopback(input,label){
  const url = new URL(input);
  assert.equal(url.protocol,"http:",label+" must be HTTP loopback");
  assert.ok(url.hostname==="127.0.0.1" || url.hostname==="localhost",label+" must be local");
  assert.ok(url.port && Number(url.port)>=1024 && Number(url.port)<=65535,label+" must have an unprivileged port");
  assert.ok(!url.username&&!url.password&&url.pathname==="/"&&!url.search&&!url.hash,label+" must be a bare origin");
  url.hostname="127.0.0.1";
  return url.origin;
}
const api=loopback(status.API_URL,"API");
const mail=loopback(status.MAILPIT_URL || status.INBUCKET_URL || status.MAIL_URL || status.LOCAL_SMTP_URL,"local mail");
// Read only loopback PostgreSQL credentials returned by this isolated CLI stack.
function localDatabase(input){
  let url;
  try { url=new URL(input); } catch { throw new Error("Local database URL missing or invalid."); }
  assert.ok(["postgresql:","postgres:"].includes(url.protocol),"Expected a PostgreSQL connection");
  assert.ok(["127.0.0.1","localhost"].includes(url.hostname),"Refusing a non-loopback database");
  assert.ok(url.port && Number(url.port)>=1024 && Number(url.port)<=65535,"Expected an unprivileged local database port");
  assert.ok(url.pathname==="/postgres" && url.username && url.password && !url.search && !url.hash,"Expected the isolated CLI database");
  url.hostname="127.0.0.1";
  return url.toString();
}
const dbUrl=localDatabase(status.DB_URL);
const pub=status.PUBLISHABLE_KEY;
const secret=status.SECRET_KEY || status.SERVICE_ROLE_KEY;
assert.ok(/^sb_publishable_[A-Za-z0-9_-]+$/.test(pub||""),"Expected a local publishable key");
assert.ok(secret,"Local privileged test key missing");
function sdk(key){return createClient(api,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,redirect:"error",signal:AbortSignal.timeout(15000)})}});}
const service=sdk(secret), anon=sdk(pub);
const run=randomUUID().slice(0,8);
const learnerEmail=`academy-learner-${run}@example.invalid`, staffEmail=`academy-staff-${run}@example.invalid`, otherEmail=`academy-other-${run}@example.invalid`;
function ok(result,label){
  // Do not print provider error payloads/tokens.
  if (result.error) throw new Error(label+" failed ("+(result.error.code || result.error.status || "provider error")+")");
  return result.data;
}
function step(label){console.log("PASS  "+label);}
async function createUser(email){return ok(await service.auth.admin.createUser({email,email_confirm:true}),"local test user provisioning").user.id;}
const [learner,staff,other]=await Promise.all([createUser(learnerEmail),createUser(staffEmail),createUser(otherEmail)]);
for (const id of [learner,staff,other]) assert.match(id,/^[0-9a-f-]{36}$/i);
const state = {course:randomUUID(),module:randomUUID(),lesson:randomUUID(),preview:randomUUID(),price:randomUUID(),order:randomUUID(),item:randomUUID()};
for (const id of Object.values(state)) assert.match(id,/^[0-9a-f-]{36}$/i);
// Staff assignment uses a local trusted SQL operator; the private schema is not exposed via REST.
const fixture = `begin;
insert into academy_private.admins(user_id) values ('${staff}');
insert into public.academy_courses(id,slug,title,summary,level,status,published_at)
values ('${state.course}','synthetic-${run}','Synthetic course','Local integration only.','beginner','published',now());
insert into public.academy_modules(id,course_id,title,position,is_published)
values ('${state.module}','${state.course}','Synthetic module',0,true);
insert into public.academy_lessons(id,course_id,module_id,title,position,duration_seconds,kind,is_published,is_preview) values
('${state.lesson}','${state.course}','${state.module}','Protected text',0,60,'text',true,false),
('${state.preview}','${state.course}','${state.module}','Preview text',1,30,'text',true,true);
insert into public.academy_lesson_content(lesson_id,course_id,body_text) values
('${state.lesson}','${state.course}','Synthetic protected content'),('${state.preview}','${state.course}','Synthetic preview');
insert into public.academy_prices(id,course_id,currency,amount_minor,active) values ('${state.price}','${state.course}','INR',1000,true);
insert into public.academy_orders(id,user_id,provider,provider_checkout_id,currency,subtotal_minor,total_minor)
values ('${state.order}','${learner}','synthetic','checkout-${run}','INR',1000,1000);
insert into public.academy_order_items(id,order_id,course_id,price_id,title_snapshot,amount_minor)
values ('${state.item}','${state.order}','${state.course}','${state.price}','Synthetic course',1000);
commit;`;
const fixturePath=env.ACADEMY_REAL_TEST_DIR+"/seed-test.sql";
await writeFile(fixturePath,fixture,{mode:0o600});
// A multi-statement CLI query can fail even when the SQL is valid. Use the
// real PostgreSQL wire protocol, only after verifying Auth and DB are paired.
const db=new pg.Client({connectionString:dbUrl,ssl:false,connectionTimeoutMillis:10000,query_timeout:15000,statement_timeout:12000,application_name:"academy-isolated-integration"});
try {
  await db.connect();
  const paired=await db.query("select count(*)::int as count from auth.users where id=any($1::uuid[])",[[learner,staff,other]]);
  assert.equal(paired.rows[0].count,3,"Auth and SQL endpoints must belong to the same isolated database");
  // The fixture is a transaction and contains only generated UUIDs and fixed
  // synthetic strings. No prepared-statement mode for a multi-command string.
  await db.query(fixture);
} catch(error) {
  try { await db.query("rollback"); } catch { /* connection may have failed */ }
  const stateCode=String(error?.code||"unknown").replace(/[^A-Za-z0-9_]/g,"").slice(0,40);
  const message=String(error?.message||"Unknown provisioning error");
  // Private diagnostics, no connection URL, credentials, or token in chat.
  const safeMessage=message.replace(/postgres(?:ql)?:\/\/[^\s]+/gi,"[database URL redacted]").replace(/sb_(?:secret|publishable)_[A-Za-z0-9_-]+/g,"[key redacted]");
  await writeFile(env.ACADEMY_REAL_TEST_DIR+"/seed-error.log",stateCode+" "+safeMessage.slice(0,1000)+"\n",{mode:0o600});
  throw new Error("Local SQL fixture failed ("+stateCode+"); see private seed-error.log.");
} finally {
  await db.end().catch(()=>{});
}
step("local users and synthetic data provisioned (no actual identities or charges)");

async function mailbox(email){
  const deadline=Date.now()+15000;
  while(Date.now()<deadline){
    const res=await fetch(mail+"/api/v1/messages",{redirect:"error",signal:AbortSignal.timeout(3000)});
    assert.ok(res.ok,"Local mail capture API unavailable");
    const data=await res.json();
    const message=(data.messages||data.Messages||[]).find(m=>(m.To||[]).some(to=>to.Address===email));
    if(message){
      const body=await fetch(mail+"/api/v1/message/"+encodeURIComponent(message.ID),{redirect:"error",signal:AbortSignal.timeout(3000)});
      assert.ok(body.ok,"Local captured message unavailable");
      return body.json();
    }
    await sleep(500);
  }
  throw new Error("No captured local email for test user.");
}
let numericMailVerified=true;
async function otpLogin(email){
  const client=sdk(pub);
  ok(await client.auth.signInWithOtp({email,options:{shouldCreateUser:false}}),"request local email code");
  const message=await mailbox(email);
  const combined=`${message.Text||""}\n${message.HTML||""}`;
  let token=/Verification code:\s*(\d{6,10})\b/i.exec(combined)?.[1];
  if(!token){
    // CLI native versions can capture the default magic-link email but not serve
    // custom templates. Generate a genuine GoTrue email OTP in this isolated
    // test only, preserving a clear partial-result distinction.
    assert.ok(/auth\/v1\/verify|Sign in|Log in/i.test(combined),"Expected a captured local sign-in email");
    numericMailVerified=false;
    await sleep(1200);
    token=ok(await service.auth.admin.generateLink({type:"magiclink",email}),"generate genuine local test OTP").properties.email_otp;
    assert.ok(/^\d{6,10}$/.test(token||""),"Provider did not generate a numeric code");
  }
  const wrong=token==="00000000"?"11111111":"00000000";
  assert.ok((await client.auth.verifyOtp({email,token:wrong,type:"email"})).error,"Wrong OTP must fail");
  const {session,user}=ok(await client.auth.verifyOtp({email,token,type:"email"}),"verify captured numeric OTP");
  assert.equal(user.email,email);
  assert.equal(ok(await client.auth.getUser(),"verify real session").user.id,user.id);
  return {client,session};
}
const unknown=await anon.auth.signInWithOtp({email:`academy-uninvited-${run}@example.invalid`,options:{shouldCreateUser:true}});
assert.ok(unknown.error,"Provider signup must be disabled, not just the app flag");
step("uninvited provider signup denied");
const learnerSession=await otpLogin(learnerEmail);
const staffSession=await otpLogin(staffEmail);
const otherSession=await otpLogin(otherEmail);
step("real local email capture, invalid codes rejected and valid provider sessions verified");
if(!numericMailVerified)console.log("PARTIAL  Numeric-code email body still requires custom template support; verification used genuine provider-generated OTP.");
const student=learnerSession.client, editor=staffSession.client, stranger=otherSession.client;
assert.equal(ok(await student.rpc("academy_is_staff"),"student role"),false);
assert.equal(ok(await editor.rpc("academy_is_staff"),"staff role"),true);
assert.equal(ok(await stranger.rpc("academy_is_staff"),"unrelated role"),false);
assert.deepEqual(ok(await anon.from("academy_lesson_content").select("body_text").eq("lesson_id",state.preview),"anonymous preview"),[{body_text:"Synthetic preview"}]);
assert.deepEqual(ok(await anon.from("academy_lesson_content").select("body_text").eq("lesson_id",state.lesson),"anonymous protected denial"),[]);
assert.deepEqual(ok(await student.from("academy_lesson_content").select("body_text").eq("lesson_id",state.lesson),"unpaid protected denial"),[]);
assert.ok((await student.rpc("academy_fulfill_verified_order",{p_order_id:state.order,p_provider:"synthetic",p_checkout_id:"checkout-"+run,p_event_id:"event-"+run,p_payment_id:"payment-"+run,p_amount_minor:1000,p_currency:"INR"})).error);
step("role checks, preview-only anonymous access and forged-payment denial");
const event={p_order_id:state.order,p_provider:"synthetic",p_checkout_id:"checkout-"+run,p_event_id:"event-"+run,p_payment_id:"payment-"+run,p_amount_minor:1000,p_currency:"INR"};
assert.equal(ok(await service.rpc("academy_fulfill_verified_order",event),"verified synthetic fulfilment"),"fulfilled");
assert.equal(ok(await service.rpc("academy_fulfill_verified_order",event),"idempotent replay"),"already_processed");
assert.equal(ok(await student.rpc("academy_has_course_access",{p_course_id:state.course}),"learner grant"),true);
assert.equal(ok(await stranger.rpc("academy_has_course_access",{p_course_id:state.course}),"unrelated grant"),false);
assert.equal(ok(await editor.rpc("academy_has_course_access",{p_course_id:state.course}),"staff without grant"),false);
assert.deepEqual(ok(await student.from("academy_lesson_content").select("body_text").eq("lesson_id",state.lesson),"paid access"),[{body_text:"Synthetic protected content"}]);
assert.deepEqual(ok(await stranger.from("academy_lesson_content").select("body_text").eq("lesson_id",state.lesson),"unrelated denial"),[]);
step("real PostgREST paid access, idempotent fulfilment and isolation");
ok(await student.rpc("academy_complete_text_lesson",{p_course_id:state.course,p_lesson_id:state.lesson}),"complete text");
assert.equal(ok(await student.from("academy_progress").select("lesson_id,completed_at").eq("lesson_id",state.lesson).single(),"own progress").lesson_id,state.lesson);
assert.deepEqual(ok(await stranger.from("academy_progress").select("lesson_id").eq("lesson_id",state.lesson),"other progress"),[]);
assert.ok((await student.from("academy_progress").update({position_seconds:0}).eq("lesson_id",state.lesson)).error);
const draftArgs={p_course_id:null,p_slug:"synthetic-draft-"+run,p_title:"Synthetic draft",p_summary:"",p_description:"",p_level:"beginner"};
assert.ok((await student.rpc("academy_staff_save_draft",draftArgs)).error);
const draft=ok(await editor.rpc("academy_staff_save_draft",draftArgs),"staff draft");
assert.deepEqual(ok(await anon.from("academy_courses").select("id").eq("id",draft),"draft invisibility"),[]);
const first=ok(await editor.rpc("academy_staff_save_module",{p_course_id:draft,p_module_id:null,p_title:"First"}),"first draft module");
const second=ok(await editor.rpc("academy_staff_save_module",{p_course_id:draft,p_module_id:null,p_title:"Second"}),"second draft module");
assert.equal(ok(await editor.rpc("academy_staff_move_module",{p_course_id:draft,p_module_id:second,p_direction:"up"}),"move draft module"),true);
assert.deepEqual(ok(await editor.from("academy_modules").select("id").eq("course_id",draft).order("position"),"draft order").map(x=>x.id),[second,first]);
assert.ok((await editor.from("academy_courses").update({status:"published",published_at:new Date().toISOString()}).eq("id",draft)).error);
assert.ok((await stranger.rpc("academy_staff_draft_readiness",{p_course_id:draft})).error);
const readiness=ok(await editor.rpc("academy_staff_draft_readiness",{p_course_id:draft}),"staff draft readiness");
assert.equal(readiness.module_count,2);
assert.equal(readiness.empty_modules,2);
assert.equal(readiness.active_prices,0);
step("progress persistence, direct-write denial and reviewed draft-only staff operations");
ok(await service.from("academy_orders").update({state:"refunded"}).eq("id",state.order),"synthetic refund state");
assert.equal(ok(await student.rpc("academy_has_course_access",{p_course_id:state.course}),"refund access check"),false);
assert.deepEqual(ok(await student.from("academy_lesson_content").select("body_text").eq("lesson_id",state.lesson),"refunded content denial"),[]);
assert.ok((await student.rpc("academy_complete_text_lesson",{p_course_id:state.course,p_lesson_id:state.lesson})).error);
step("refunded order immediately loses protected access");
// The isolated fixture has short-lived JWTs. Wait for the actual access
// token to expire (never override provider expiry or fake a production clock).
const firstSession=learnerSession.session;
const delay=Math.max(0,firstSession.expires_at*1000-Date.now()+2000);
assert.ok(delay<=180000,"Unexpected JWT lifetime; verify isolated config before testing expiry.");
if(delay>0) { console.log("Waiting for the short-lived local access token to expire…"); await sleep(delay); }
assert.ok((await sdk(pub).auth.getUser(firstSession.access_token)).error,"Expired access token must be rejected");
step("expired access token rejected by real Auth");
const refreshed=ok(await student.auth.refreshSession(),"real refresh");
assert.equal(refreshed.user.id,learner);
const oldRefresh=refreshed.session.refresh_token;
ok(await student.auth.signOut({scope:"global"}),"real logout/revocation");
assert.ok((await sdk(pub).auth.refreshSession({refresh_token:oldRefresh})).error,"Signed-out refresh token must be invalid");
step("refresh and global sign-out revoke refresh credentials");
console.log(numericMailVerified?"All real local Auth/Mail/PostgREST checks passed. No public services or real users touched.":"Real Auth/PostgREST checks passed; numeric-code email delivery is separately unresolved. No public services or real users touched.");
