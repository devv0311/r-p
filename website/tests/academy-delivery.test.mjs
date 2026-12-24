import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {PGlite} from "@electric-sql/pglite";
const migrations=new URL("../supabase/migrations/",import.meta.url);
const files=(await readdir(migrations)).filter(n=>n.endsWith(".sql")&&n<="202612070005_academy_protected_delivery.sql").sort();
const ids=Object.fromEntries(["learner","other","staff","course","module","video","resourceLesson","r","unverified","price","order","item","otherCourse","otherModule","otherLesson"].map(x=>[x,randomUUID()]));
const db=new PGlite();
await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to anon,authenticated,service_role; grant execute on function auth.uid() to anon,authenticated,service_role;");
for(const f of files)await db.exec(await readFile(new URL(f,migrations),"utf8"));
const {learner,other,staff,course,module,video,resourceLesson,r,unverified,price,order,item,otherCourse,otherModule,otherLesson}=ids;
const key=`${course}/${resourceLesson}/${r}.pdf`,badKey=`${course}/${resourceLesson}/${unverified}.txt`;
await db.exec(`
insert into auth.users values('${learner}'),('${other}'),('${staff}');
insert into academy_private.admins(user_id) values('${staff}');
insert into academy_courses(id,slug,title,summary,description,level,status,published_at) values
('${course}','delivery-test','Local test','Summary','Description','beginner','published',now()),
('${otherCourse}','other-draft','Other draft','Summary','Description','beginner','draft',null);
insert into academy_modules(id,course_id,title,position,is_published) values
('${module}','${course}','Module',0,true),('${otherModule}','${otherCourse}','Draft module',0,false);
insert into academy_lessons(id,course_id,module_id,title,position,duration_seconds,kind,is_published) values
('${video}','${course}','${module}','Video',0,120,'video',true),
('${resourceLesson}','${course}','${module}','Resource',1,60,'resource',true),
('${otherLesson}','${otherCourse}','${otherModule}','Draft text',0,40,'text',false);
insert into academy_private.lesson_media(lesson_id,provider,provider_asset_id,provider_playback_id,state,rights_approved,captions_ready,playback_policy,verified_at)
values('${video}','mux','synthetic-asset','syntheticPlayback12','ready',true,true,'signed',now());
insert into academy_private.resources(id,lesson_id,title,object_key,rights_approved,verified_at) values
('${r}','${resourceLesson}','Verified handout','${key}',true,now()),
('${unverified}','${resourceLesson}','Unverified','${badKey}',true,null);
insert into academy_prices(id,course_id,currency,amount_minor,active) values('${price}','${course}','INR',1000,true);
insert into academy_orders(id,user_id,provider,provider_checkout_id,currency,subtotal_minor,total_minor) values('${order}','${learner}','synthetic','checkout','INR',1000,1000);
insert into academy_order_items(id,order_id,course_id,price_id,title_snapshot,amount_minor) values('${item}','${order}','${course}','${price}','Local test',1000);
select academy_fulfill_verified_order('${order}','synthetic','checkout','event','payment',1000,'INR');
`);
async function role(role,user=""){await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);if(role)await db.exec("set role "+role);}
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const failure=async(sql,args=[])=>assert.rejects(db.query(sql,args));
const summary="select academy_lesson_delivery_summary($1,$2)";
const target="select academy_lesson_delivery_target($1,$2,$3,$4)";
test("protected delivery and staff media drafts",async t=>{
 try{
  await t.test("anonymous, unrelated users and staff without purchase denied",async()=>{
    for(const [actor,id] of [["anon",""],["authenticated",other],["authenticated",staff]]){
      await role(actor,id);
      await failure(summary,[course,video]);await failure(target,[course,resourceLesson,"resource",r]);
      assert.equal(await val("select academy_private.can_read_resource_object($1)",[key]),false);
    }
  });
  await t.test("authorized delivery metadata excludes private locators and only verified signed media is issued",async()=>{
    await role("authenticated",learner);
    assert.deepEqual(await val(summary,[course,video]),{video_ready:true,resources:[]});
    assert.deepEqual(await val(summary,[course,resourceLesson]),{video_ready:false,resources:[{id:r,title:"Verified handout"}]});
    assert.deepEqual(await val(target,[course,video,"video",null]),{provider:"mux",playback_id:"syntheticPlayback12"});
    assert.deepEqual(await val(target,[course,resourceLesson,"resource",r]),{provider:"supabase-storage",object_key:key});
    assert.equal(await val(target,[course,resourceLesson,"resource",unverified]),null);
    assert.equal(await val(target,[course,video,"resource",r]),null);
    await failure(summary,[course,otherLesson]);await failure(summary,[otherCourse,otherLesson]);
    assert.equal(await val("select academy_private.can_read_resource_object($1)",[key]),true);
    await failure("select * from academy_private.lesson_media");
    await role(null);
    await db.query("update academy_private.lesson_media set playback_policy='public' where lesson_id=$1",[video]);
    await role("authenticated",learner);assert.equal(await val(target,[course,video,"video",null]),null);
    await role(null);await db.query("update academy_private.lesson_media set playback_policy='signed' where lesson_id=$1",[video]);
  });
  await t.test("video progress is bounded self-report; resource completion uses verified access",async()=>{
    await role("authenticated",learner);
    await failure("select academy_save_video_progress($1,$2,5,true)",[course,video]);
    await val("select academy_save_video_progress($1,$2,60,false)",[course,video]);
    assert.equal(await val("select position_seconds from academy_progress where lesson_id=$1",[video]),60);
    await val("select academy_save_video_progress($1,$2,121,true)",[course,video]);
    assert.equal(await val("select position_seconds from academy_progress where lesson_id=$1",[video]),120);
    assert.ok(await val("select completed_at from academy_progress where lesson_id=$1",[video]));
    await val("select academy_complete_resource_lesson($1,$2)",[course,resourceLesson]);
    assert.ok(await val("select completed_at from academy_progress where lesson_id=$1",[resourceLesson]));
    await failure("select academy_save_video_progress($1,$2,1,false)",[course,resourceLesson]);
  });
  await t.test("staff media shells and opaque attachment placeholders never approve rights or expose pointers",async()=>{
    await role("authenticated",other);
    await failure("select academy_staff_save_media_lesson($1,$2,null,'video','Draft',60,'')",[otherCourse,otherModule]);
    await role("authenticated",staff);
    const draftVideo=await val("select academy_staff_save_media_lesson($1,$2,null,'video','Draft video',120,'Transcript')",[otherCourse,otherModule]);
    const draftResource=await val("select academy_staff_save_media_lesson($1,$2,null,'resource','Draft resource',60,'Instructions')",[otherCourse,otherModule]);
    const attachment=await val("select academy_staff_add_resource_draft($1,$2,'Worksheet','pdf')",[otherCourse,draftResource]);
    await failure("select academy_staff_add_resource_draft($1,$2,'Unsafe','html')",[otherCourse,draftResource]);
    await failure("select academy_staff_add_resource_draft($1,$2,'Wrong course','pdf')",[otherCourse,video]);
    await failure("select academy_staff_save_media_lesson($1,$2,$3,'resource','Wrong kind',60,'')",[otherCourse,otherModule,draftVideo]);
    assert.equal(await val("select academy_staff_move_lesson($1,$2,$3,'up')",[otherCourse,otherModule,draftVideo]),true);
    const drafts=await val("select academy_staff_delivery_drafts($1)",[otherCourse]);
    assert.deepEqual(drafts.find(x=>x.lesson_id===draftResource).resources,[{id:attachment,title:"Worksheet",ready:false}]);
    assert.equal(drafts.find(x=>x.lesson_id===draftVideo).video_ready,false);
    assert.equal(JSON.stringify(drafts).includes("object_key"),false);
    assert.equal(await val("select academy_staff_draft_readiness($1)",[otherCourse]).then(x=>x.unapproved_resources),1);
    await failure("update academy_private.resources set rights_approved=true where id=$1",[attachment]);
  });
  await t.test("optional bucket guards deny broad-policy access and writes; unrelated buckets unaffected",async()=>{
    await role(null);
    await db.exec("create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text); alter table storage.objects enable row level security; grant usage on schema storage to anon,authenticated; grant select,insert,update,delete on storage.objects to anon,authenticated; create policy broad on storage.objects for all to public using(true) with check(true);");
    await db.exec(await readFile(new URL("../supabase/optional/academy_private_resource_bucket.sql",import.meta.url),"utf8"));
    await db.query("insert into storage.objects(bucket_id,name) values('academy-resources',$1),('academy-resources',$2),('unrelated','safe')",[key,badKey]);
    await role("anon");
    assert.deepEqual((await db.query("select bucket_id from storage.objects order by bucket_id")).rows,[{bucket_id:"unrelated"}]);
    await role("authenticated",learner);
    assert.deepEqual((await db.query("select name from storage.objects where bucket_id='academy-resources'")).rows,[{name:key}]);
    await failure("insert into storage.objects(bucket_id,name) values('academy-resources','unauthorized')");
    const updated=await db.query("update storage.objects set name='changed' where bucket_id='academy-resources' returning id");
    assert.equal(updated.rows.length,0);
    await role("authenticated",other);
    assert.equal(Number(await val("select count(*) from storage.objects where bucket_id='academy-resources'")),0);
  });
  await t.test("refunded access stops new signing, Storage authorization and progress",async()=>{
    await role(null);await db.query("update academy_orders set state='refunded' where id=$1",[order]);
    await role("authenticated",learner);
    await failure(summary,[course,video]);await failure(target,[course,resourceLesson,"resource",r]);
    assert.equal(await val("select academy_private.can_read_resource_object($1)",[key]),false);
    assert.equal(Number(await val("select count(*) from storage.objects where bucket_id='academy-resources'")),0);
    await failure("select academy_save_video_progress($1,$2,110,false)",[course,video]);
  });
 }finally{await db.close();}
});
