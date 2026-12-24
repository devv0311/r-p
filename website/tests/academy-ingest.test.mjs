import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {randomUUID,randomBytes,createHash} from "node:crypto";
import {PGlite} from "@electric-sql/pglite";
const dir=new URL("../supabase/migrations/",import.meta.url);
const db=new PGlite();
await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to anon,authenticated,service_role; grant execute on function auth.uid() to anon,authenticated,service_role;");
for(const file of (await readdir(dir)).filter(n=>n.endsWith(".sql")&&n<="202612070007_academy_media_ingest.sql").sort())await db.exec(await readFile(new URL(file,dir),"utf8"));
const [staff,owner,other,course,otherCourse,draftModule,testVideo,liveVideo,resourceLesson,attachment,unsafeAttachment]=Array.from({length:11},()=>randomUUID());
const capability=randomBytes(32).toString("hex"),hash=createHash("sha256").update(capability).digest("hex");
const key=course+"/"+resourceLesson+"/"+attachment+".pdf",badKey=course+"/"+resourceLesson+"/"+unsafeAttachment+".pdf";
await db.exec(`insert into auth.users values('${staff}'),('${owner}'),('${other}');
insert into academy_private.admins(user_id) values('${staff}');
insert into academy_private.release_approvers(user_id) values('${owner}');
insert into academy_courses(id,slug,title,summary,description,level) values('${course}','ingest-fixture','Synthetic media','Summary','Description','beginner'),('${otherCourse}','another-draft','Other','Summary','Description','beginner');
insert into academy_modules(id,course_id,title,position) values('${draftModule}','${course}','Draft module',0);
insert into academy_lessons(id,course_id,module_id,title,position,duration_seconds,kind) values
('${testVideo}','${course}','${draftModule}','Test video',0,60,'video'),
('${liveVideo}','${course}','${draftModule}','Synthetic non-test video',1,60,'video'),
('${resourceLesson}','${course}','${draftModule}','Resources',2,60,'resource');
insert into academy_private.resources(id,lesson_id,title,object_key) values('${attachment}','${resourceLesson}','Worksheet','${key}'),('${unsafeAttachment}','${resourceLesson}','Unsafe example','${badKey}');
`);
async function role(role,user=""){await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);if(role)await db.exec("set role "+role);}
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const deny=async(sql,args=[])=>assert.rejects(db.query(sql,args));
const reserve="select academy_staff_reserve_video_upload($1,$2,$3,$4)",bind="select academy_media_bind_upload($1,$2,$3)",lookup="select academy_media_lookup($1,$2,$3)",snapshot="select academy_media_record_snapshot($1,$2,$3,$4,$5,$6,$7,$8,$9)";
const videoStatus="select academy_staff_video_upload_status($1,$2)",ownerVideo="select academy_owner_approve_video($1,$2,true,true)";
const resReserve="select academy_staff_reserve_resource_upload($1,$2,$3)",resVerify="select academy_staff_verify_resource_upload($1,$2,$3)",resApprove="select academy_owner_approve_resource($1,$2,$3,true,true)";
let testJob,liveJob;
const testUpload="syntheticUploadTest",liveUpload="syntheticUploadLive",testAsset="syntheticAssetTest",liveAsset="syntheticAssetLive",playback="syntheticSignedPlayback";
test("draft upload reservations, narrow adapter and optional private Storage contract",async t=>{
 try{
 await t.test("all persistent ingest gates initially disabled; staff, scope and capability required",async()=>{
  await role("authenticated",staff);await deny(reserve,[course,testVideo,true,capability]);await deny(resReserve,[course,resourceLesson,attachment]);
  await role(null);await db.query("update academy_private.media_ingest_control set video_enabled=true,resource_enabled=true,capability_hash=decode($1,'hex')",[hash]);
  await role("anon");await deny(reserve,[course,testVideo,true,capability]);await deny(lookup,["0".repeat(64),randomUUID(),null]);
  await role("authenticated",other);await deny(reserve,[course,testVideo,true,capability]);
  await role("authenticated",staff);await deny(reserve,[otherCourse,testVideo,true,capability]);await deny(reserve,[course,resourceLesson,true,capability]);await deny(reserve,[course,testVideo,false,capability]);await deny(reserve,[course,testVideo,true,"0".repeat(64)]);
  testJob=await val(reserve,[course,testVideo,true,capability]);
  await deny(reserve,[course,testVideo,true,capability]);await deny("select * from academy_private.video_uploads");
  assert.deepEqual(await val(videoStatus,[course,testVideo]),{job:testJob,state:"reserved",captions:false,test:true,bound:false});
 });
 await t.test("adapter identity binding and signed-only test media never becomes deliverable",async()=>{
  await role("anon");await deny(bind,["0".repeat(64),testJob,testUpload]);assert.equal(await val(bind,[capability,testJob,testUpload]),true);
  assert.equal(await val(bind,[capability,testJob,testUpload]),true);await deny(bind,[capability,testJob,"wrongUploadId"]);
  assert.deepEqual(await val(lookup,[capability,null,testUpload]),{job:testJob,upload:testUpload,test:true});
  await deny(snapshot,[capability,testJob,testUpload,false,"ready",testAsset,playback,90,true]);
  await deny(snapshot,[capability,testJob,"wrongUploadId",true,"ready",testAsset,playback,90,true]);
  assert.equal(await val(snapshot,[capability,testJob,testUpload,true,"processing",testAsset,null,null,false]),"processing");
  assert.equal(await val(snapshot,[capability,testJob,testUpload,true,"ready",testAsset,playback,90,true]),"ready");
  assert.equal(await val(snapshot,[capability,testJob,testUpload,true,"processing",testAsset,null,null,false]),"ready");
  await role("authenticated",owner);await deny(ownerVideo,[course,testVideo]);
  await role(null);assert.equal(await val("select academy_private.video_deliverable($1)",[testVideo]),false);
  assert.equal(await val("select count(*)::int from academy_private.lesson_media where lesson_id=$1",[testVideo]),0);
 });
 await t.test("non-test ready snapshot cannot bypass owner rights; same event preserves independent approval",async()=>{
  await role(null);await db.exec("update academy_private.media_ingest_control set allow_live_video=true");
  await role("authenticated",staff);liveJob=await val(reserve,[course,liveVideo,false,capability]);await deny(ownerVideo,[course,liveVideo]);
  await role("anon");await val(bind,[capability,liveJob,liveUpload]);
  await val(snapshot,[capability,liveJob,liveUpload,false,"ready",liveAsset,playback,100,false]);
  await role("authenticated",owner);await deny(ownerVideo,[course,liveVideo]);
  await role("anon");await val(snapshot,[capability,liveJob,liveUpload,false,"ready",liveAsset,playback,100,true]);
  await role(null);assert.equal(await val("select academy_private.video_deliverable($1)",[liveVideo]),false);
  assert.equal(await val("select duration_seconds from academy_lessons where id=$1",[liveVideo]),100);
  await role("authenticated",owner);assert.equal(await val(ownerVideo,[course,liveVideo]),true);
  await role("anon");await val(snapshot,[capability,liveJob,liveUpload,false,"ready",liveAsset,playback,100,true]);
  await role(null);assert.equal(await val("select academy_private.video_deliverable($1)",[liveVideo]),true);
  await role("authenticated",staff);const status=await val("select academy_staff_ingest_status($1)",[course]);assert.equal(status.videos.length,2);assert.equal(JSON.stringify(status).includes(playback),false);
  await val("select academy_staff_save_media_lesson($1,$2,$3,'video','Changed estimate',101,'Transcript')",[course,draftModule,liveVideo]);
  await role(null);assert.equal(await val("select academy_private.video_deliverable($1)",[liveVideo]),false);
  await role("anon");await val(snapshot,[capability,liveJob,liveUpload,false,"blocked",liveAsset,null,null,false]);
  await role(null);assert.equal(await val("select rights_approved from academy_private.lesson_media where lesson_id=$1",[liveVideo]),false);
 });
 await t.test("resource grants restricted to exact unverified draft; even broad policies cannot overwrite",async()=>{
  await role(null);await db.exec("create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb,unique(bucket_id,name)); alter table storage.objects enable row level security; grant usage on schema storage to anon,authenticated; grant select,insert,update,delete on storage.objects to anon,authenticated; create policy broad on storage.objects for all to public using(true) with check(true);");
  await db.exec(await readFile(new URL("../supabase/optional/academy_private_resource_bucket.sql",import.meta.url),"utf8"));
  await db.exec(await readFile(new URL("../supabase/optional/academy_private_resource_ingest.sql",import.meta.url),"utf8"));
  await role("authenticated",other);await deny(resReserve,[course,resourceLesson,attachment]);
  await role("authenticated",staff);await deny(resReserve,[otherCourse,resourceLesson,attachment]);assert.equal(await val(resReserve,[course,resourceLesson,attachment]),key);
  await deny("insert into storage.objects(bucket_id,name) values('academy-resources',$1)",[badKey]);
  await role("authenticated",other);await deny("insert into storage.objects(bucket_id,name) values('academy-resources',$1)",[key]);
  await role("authenticated",staff);assert.equal(await val(resVerify,[course,resourceLesson,attachment]),false);
  await db.query("insert into storage.objects(bucket_id,name,metadata) values('academy-resources',$1,'{\"size\":123,\"mimetype\":\"application/pdf\"}')",[key]);
  assert.equal((await db.query("update storage.objects set metadata='{}' where name=$1 returning id",[key])).rows.length,0);
  assert.equal((await db.query("select name from storage.objects where name=$1",[key])).rows.length,0);
  assert.equal(await val(resVerify,[course,resourceLesson,attachment]),true);await deny(resReserve,[course,resourceLesson,attachment]);await deny(resApprove,[course,resourceLesson,attachment]);
  await role(null);assert.equal(await val("select academy_private.resource_deliverable($1)",[attachment]),false);
  await role("authenticated",owner);assert.equal(await val(resApprove,[course,resourceLesson,attachment]),true);
  await role(null);assert.equal(await val("select academy_private.resource_deliverable($1)",[attachment]),true);
  await db.query("delete from storage.objects where name=$1",[key]);assert.equal(await val("select academy_private.resource_deliverable($1)",[attachment]),false);
 });
 await t.test("invalid object MIME is not verified even by staff; gate revocation denies new calls",async()=>{
  await role("authenticated",staff);await val(resReserve,[course,resourceLesson,unsafeAttachment]);
  await db.query("insert into storage.objects(bucket_id,name,metadata) values('academy-resources',$1,'{\"size\":123,\"mimetype\":\"text/html\"}')",[badKey]);
  assert.equal(await val(resVerify,[course,resourceLesson,unsafeAttachment]),false);
  await role("authenticated",owner);await deny(resApprove,[course,resourceLesson,unsafeAttachment]);
  await role(null);await db.exec("update academy_private.media_ingest_control set video_enabled=false,resource_enabled=false,allow_live_video=false,capability_hash=null");
  await role("anon");await deny(lookup,[capability,testJob,null]);
  await role("authenticated",staff);await deny(resReserve,[course,resourceLesson,unsafeAttachment]);
 });
 }finally{await db.close();}
});
