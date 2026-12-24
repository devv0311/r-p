import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PGlite} from "@electric-sql/pglite";
const fixture = `create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $fn$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $fn$;
 grant usage on schema auth to anon,authenticated,service_role;
 grant execute on function auth.uid() to anon,authenticated,service_role;`;
const foundation = await readFile(new URL("../supabase/migrations/202612060001_academy_foundation.sql", import.meta.url),"utf8");
const migration = await readFile(new URL("../supabase/migrations/202612060002_academy_auth_and_drafts.sql",import.meta.url),"utf8");
const ordering = await readFile(new URL("../supabase/migrations/202612060003_academy_draft_ordering.sql",import.meta.url),"utf8");
const admin="00000000-0000-4000-8000-000000000001";
const learner="00000000-0000-4000-8000-000000000002";
const other="00000000-0000-4000-8000-000000000003";
const published="10000000-0000-4000-8000-000000000001";
const liveModule="20000000-0000-4000-8000-000000000001";
const liveLesson="30000000-0000-4000-8000-000000000001";
const videoLesson="30000000-0000-4000-8000-000000000002";
const emptyLesson="30000000-0000-4000-8000-000000000003";
const preview="30000000-0000-4000-8000-000000000004";
const order="40000000-0000-4000-8000-000000000001";
const item="50000000-0000-4000-8000-000000000001";
const entitlement="60000000-0000-4000-8000-000000000001";
const db = new PGlite();
await db.exec(fixture);
await db.exec(foundation);
await db.exec(migration);
await db.exec(ordering);
await db.exec(await readFile(new URL("../supabase/migrations/202612060004_academy_draft_readiness.sql",import.meta.url),"utf8"));
await db.exec(`
insert into auth.users values ('${admin}'),('${learner}'),('${other}');
insert into academy_private.admins(user_id) values ('${admin}');
insert into public.academy_courses(id,slug,title,level,status,published_at)
 values ('${published}','public-test','Test-only title','beginner','published',now());
insert into public.academy_modules(id,course_id,title,position,is_published)
 values ('${liveModule}','${published}','Test module',0,true);
insert into public.academy_lessons(id,course_id,module_id,title,position,duration_seconds,kind,is_published)
 values ('${liveLesson}','${published}','${liveModule}','Text',0,60,'text',true),
 ('${videoLesson}','${published}','${liveModule}','Video',1,90,'video',true),
 ('${emptyLesson}','${published}','${liveModule}','Empty',2,60,'text',true),
 ('${preview}','${published}','${liveModule}','Preview',3,60,'text',true);
update public.academy_lessons set is_preview=true where id='${preview}';
insert into public.academy_lesson_content(lesson_id,course_id,body_text) values ('${liveLesson}','${published}','Test body'),('${emptyLesson}','${published}','   '),('${preview}','${published}','Synthetic preview');
insert into public.academy_prices(id,course_id,currency,amount_minor,active)
 values ('70000000-0000-4000-8000-000000000001','${published}','INR',1000,true);
insert into public.academy_orders(id,user_id,state,provider,provider_checkout_id,currency,subtotal_minor,total_minor,paid_at)
 values ('${order}','${learner}','pending','synthetic','test-checkout','INR',1000,1000,null);
insert into public.academy_order_items(id,order_id,course_id,price_id,title_snapshot,amount_minor)
 values ('${item}','${order}','${published}','70000000-0000-4000-8000-000000000001','Test course',1000);
select public.academy_fulfill_verified_order('${order}','synthetic','test-checkout','test-event','test-payment',1000,'INR');
update public.academy_entitlements set id='${entitlement}' where order_item_id='${item}';

`);
async function role(role, user="") {
 await db.exec("reset role");
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
 if (role) await db.exec("set role "+role);
}
const val=async (sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const failure=async (sql,args=[])=>assert.rejects(db.query(sql,args));
const saveCourse="select academy_staff_save_draft($1,$2,$3,$4,$5,$6)";
const saveModule="select academy_staff_save_module($1,$2,$3)";
const saveLesson="select academy_staff_save_text_lesson($1,$2,$3,$4,$5,$6)";
const complete="select academy_complete_text_lesson($1,$2)";
let draft,mod,mod2,lesson;
test("authentication and drafts — all real migrations",async t=>{
 await t.test("payment idempotency and preview permissions survive the second migration",async()=>{
  await role("service_role");
  const fulfill="select public.academy_fulfill_verified_order($1,'synthetic','test-checkout',$2,'test-payment',1000,'INR')";
  assert.equal(await val(fulfill,[order,"test-event"]),"already_processed");
  assert.equal(await val(fulfill,[order,"test-event-new"]),"already_fulfilled");
  assert.equal(Number(await val("select count(*) from academy_entitlements")),1);
  await role("anon");
  assert.equal(await val("select body_text from academy_lesson_content where lesson_id=$1",[preview]),"Synthetic preview");
  assert.equal(Number(await val("select count(*) from academy_lesson_content where lesson_id=$1",[liveLesson])),0);
  await failure(fulfill,[order,"test-event-new"]);
 });
 await t.test("anonymous cannot execute staff, progress, or access RPCs",async()=>{
  await role("anon");
  await failure(saveCourse,[null,"draft","Draft","","","beginner"]);
  await failure(complete,[published,liveLesson]);
  await failure("select academy_has_course_access($1)",[published]);
 });
 await t.test("learners cannot elevate privileges or write drafts",async()=>{
  await role("authenticated",learner);
  assert.equal(await val("select academy_is_staff()"),false);
  await failure(saveCourse,[null,"draft","Draft","","","beginner"]);
  await failure(saveModule,[published,null,"Module"]);
  await failure(saveLesson,[published,liveModule,null,"Lesson",60,"Test"]);
  await failure("insert into academy_private.admins(user_id) values ($1)",[learner]);
 });
 await t.test("staff creates and edits a course, modules and text lessons, all remain drafts",async()=>{
  await role("authenticated",admin);
  assert.equal(await val("select academy_is_staff()"),true);
  draft=await val(saveCourse,[null,"draft-test","Draft title","","","beginner"]);
  assert.equal(await val(saveCourse,[draft,"draft-test","Updated title","Summary","Description","intermediate"]),draft);
  mod=await val(saveModule,[draft,null,"First module"]);
  assert.equal(await val(saveModule,[draft,mod,"Updated module"]),mod);
  mod2=await val(saveModule,[draft,null,"Second module"]);
  assert.equal(await val("select position from academy_modules where id=$1",[mod2]),1);
  lesson=await val(saveLesson,[draft,mod,null,"First lesson",90,"Draft lesson text"]);
  assert.equal(await val(saveLesson,[draft,mod,lesson,"Updated lesson",120,"Updated draft text"]),lesson);
  assert.equal(await val("select status from academy_courses where id=$1",[draft]),"draft");
  assert.equal(await val("select is_published from academy_modules where id=$1",[mod]),false);
  assert.equal(await val("select is_published from academy_lessons where id=$1",[lesson]),false);
  assert.equal(await val("select body_text from academy_lesson_content where lesson_id=$1",[lesson]),"Updated draft text");
  await role(null);
  assert.equal(Number(await val("select count(*) from academy_private.audit_log where actor_id=$1",[admin])),7);
 });
 await t.test("draft ordering swaps adjacent rows atomically without publication",async()=>{
  const moveModule="select academy_staff_move_module($1,$2,$3)";
  const moveLesson="select academy_staff_move_text_lesson($1,$2,$3,$4)";
  await role("anon");
  await failure(moveModule,[draft,mod,"down"]);
  await role("authenticated",learner);
  await failure(moveModule,[draft,mod,"down"]);
  await role("authenticated",admin);
  assert.equal(await val(moveModule,[draft,mod,"up"]),false);
  assert.equal(await val(moveModule,[draft,mod,"down"]),true);
  assert.equal(await val("select position from academy_modules where id=$1",[mod]),1);
  assert.equal(await val("select position from academy_modules where id=$1",[mod2]),0);
  assert.equal(await val(moveModule,[draft,mod,"down"]),false);
  await failure(moveModule,[published,liveModule,"up"]);
  await failure(moveModule,[draft,liveModule,"down"]);
  await failure(moveModule,[draft,mod,"sideways"]);
  const lesson2=await val(saveLesson,[draft,mod,null,"Second text draft",20,"Text"]);
  const lesson3=await val(saveLesson,[draft,mod2,null,"Other module",30,"Text"]);
  assert.equal(await val(moveLesson,[draft,mod,lesson,"down"]),true);
  assert.equal(await val("select position from academy_lessons where id=$1",[lesson]),1);
  assert.equal(await val("select position from academy_lessons where id=$1",[lesson2]),0);
  assert.equal(await val(moveLesson,[draft,mod,lesson,"up"]),true);
  await failure(moveLesson,[draft,mod,lesson3,"up"]);
  await failure(moveLesson,[published,liveModule,liveLesson,"down"]);
  await role(null);
  assert.equal(Number(await val("select count(*) from academy_private.audit_log where action in ('academy.module.draft_moved','academy.lesson.draft_moved')")),3);
 });
 await t.test("readiness is staff-only, read-only and tracks actual draft content",async()=>{
  const readiness="select academy_staff_draft_readiness($1)";
  await role("anon");
  await failure(readiness,[draft]);
  await role("authenticated",learner);
  await failure(readiness,[draft]);
  await role("authenticated",admin);
  const report=await val(readiness,[draft]);
  assert.deepEqual(report,{overview_ready:true,module_count:2,lesson_count:3,empty_modules:0,incomplete_text:0,incomplete_video:0,incomplete_resource:0,unapproved_resources:0,missing_durations:0,active_prices:0});
  const blank=await val(saveLesson,[draft,mod,null,"Incomplete text",60,""]);
  assert.ok(blank);
  assert.equal((await val(readiness,[draft])).incomplete_text,1);
  await failure(readiness,[published]);
  await role(null);
  const v="30000000-0000-4000-8000-000000000021", r="30000000-0000-4000-8000-000000000022";
  await db.query("insert into academy_lessons(id,course_id,module_id,title,position,kind) values($1,$3,$4,'Video fixture',3,'video'),($2,$3,$4,'Resource fixture',4,'resource')",[v,r,draft,mod]);
  await db.query("insert into academy_private.lesson_media(lesson_id,provider,provider_asset_id,state) values($1,'synthetic','fixture','pending')",[v]);
  await db.query("insert into academy_private.resources(lesson_id,title,object_key) values($1,'Fixture','synthetic-only')",[r]);
  await role("authenticated",admin);
  let flags=await val(readiness,[draft]);
  assert.equal(flags.incomplete_video,1);
  assert.equal(flags.incomplete_resource,1);
  assert.equal(flags.unapproved_resources,1);
  assert.equal(flags.missing_durations,2);
  assert.equal(Object.hasOwn(flags,"provider_asset_id"),false);
  await role(null);
  await db.query("update academy_private.lesson_media set state='ready',rights_approved=true,captions_ready=true,provider_playback_id='synthetic' where lesson_id=$1",[v]);
  await db.query("update academy_private.resources set rights_approved=true where lesson_id=$1",[r]);
  await db.query("update academy_lessons set duration_seconds=60 where id in ($1,$2)",[v,r]);
  await role("authenticated",admin);
  flags=await val(readiness,[draft]);
  assert.equal(flags.incomplete_video,0);
  assert.equal(flags.incomplete_resource,0);
  assert.equal(flags.unapproved_resources,0);
  assert.equal(flags.missing_durations,0);
  assert.equal(await val("select status from academy_courses where id=$1",[draft]),"draft");
 });
 await t.test("staff cannot edit published course, mismatched ids, or bypass publication controls",async()=>{
  await role("authenticated",admin);
  await failure(saveCourse,[published,"moved","Published","","","beginner"]);
  await failure(saveModule,[published,null,"Invalid"]);
  await failure(saveModule,[draft,liveModule,"Invalid"]);
  await failure(saveLesson,[draft,liveModule,null,"Invalid",60,"Text"]);
  await failure(saveLesson,[draft,mod,liveLesson,"Invalid",60,"Text"]);
  await failure(saveLesson,[draft,mod,null,"Invalid",0,"Text"]);
  await failure("update academy_courses set status='published',published_at=now() where id=$1",[draft]);
 });
 await t.test("anonymous and other learner cannot read draft content",async()=>{
  await role("anon");
  assert.equal(Number(await val("select count(*) from academy_courses where id=$1",[draft])),0);
  await role("authenticated",other);
  assert.equal(Number(await val("select count(*) from academy_lesson_content where lesson_id=$1",[lesson])),0);
  assert.equal(await val("select academy_has_course_access($1)",[published]),false);
  await failure(complete,[published,liveLesson]);
 });
 await t.test("only enrolled learner may mark published non-empty text complete; repeated completion is idempotent",async()=>{
  await role("authenticated",learner);
  assert.equal(await val("select academy_has_course_access($1)",[published]),true);
  await val(complete,[published,liveLesson]);
  const first=await val("select completed_at from academy_progress where lesson_id=$1",[liveLesson]);
  assert.ok(first);
  await val(complete,[published,liveLesson]);
  assert.deepEqual(await val("select completed_at from academy_progress where lesson_id=$1",[liveLesson]),first);
  assert.equal(await val("select position_seconds from academy_progress where lesson_id=$1",[liveLesson]),60);
  await failure(complete,[published,videoLesson]);
  await failure(complete,[published,emptyLesson]);
  await failure(complete,[published,lesson]);
  await failure("update academy_progress set position_seconds=1 where lesson_id=$1",[liveLesson]);
  await failure("insert into academy_progress(user_id,lesson_id,course_id,position_seconds,completed_at) values($1,$2,$3,60,now())",[learner,videoLesson,published]);
  await role("authenticated",other);
  assert.equal(Number(await val("select count(*) from academy_progress")),0);
  await role("authenticated",admin);
  await failure(complete,[published,liveLesson]);
 });
 await t.test("refund, revoked, expired, future and mismatched grants fail closed",async()=>{
  for (const update of [
   "update academy_orders set state='refunded';",
   "update academy_orders set state='pending';",
   "update academy_orders set state='paid',user_id='"+other+"';",
   "update academy_orders set user_id='"+learner+"'; update academy_entitlements set revoked_at=now();",
   "update academy_entitlements set revoked_at=null,granted_at=now()-interval '2 days',expires_at=now()-interval '1 day';",
   "update academy_entitlements set expires_at=null,granted_at=now()+interval '1 hour';",
  ]) {
   await role(null); await db.exec(update); await role("authenticated",learner);
   assert.equal(await val("select academy_has_course_access($1)",[published]),false);
   assert.equal(Number(await val("select count(*) from academy_lesson_content where lesson_id=$1",[liveLesson])),0);
   await failure(complete,[published,liveLesson]);
  }
 });
 await db.close();
});
