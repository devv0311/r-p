import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {PGlite} from "@electric-sql/pglite";
const dir=new URL("../supabase/migrations/",import.meta.url);
const db=new PGlite();
await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to anon,authenticated,service_role; grant execute on function auth.uid() to anon,authenticated,service_role;");
for(const file of (await readdir(dir)).filter(n=>n.endsWith(".sql")&&n<="202612070006_academy_release_and_checkout.sql").sort())await db.exec(await readFile(new URL(file,dir),"utf8"));
const [staff,owner,buyer,other,course,mod,lesson,price]=Array.from({length:8},()=>randomUUID());
await db.exec(`insert into auth.users values('${staff}'),('${owner}'),('${buyer}'),('${other}');
insert into academy_private.admins(user_id) values('${staff}');
insert into academy_private.release_approvers(user_id) values('${owner}');
insert into academy_courses(id,slug,title,summary,description,level) values('${course}','release-fixture','Synthetic release review','Summary','Description','beginner');
insert into academy_modules(id,course_id,title,position) values('${mod}','${course}','Draft module',0);
insert into academy_lessons(id,course_id,module_id,title,position,duration_seconds,kind) values('${lesson}','${course}','${mod}','Text lesson',0,60,'text');
insert into academy_lesson_content(lesson_id,course_id,body_text) values('${lesson}','${course}','Synthetic draft only');
insert into academy_prices(id,course_id,currency,amount_minor,access_days,active) values('${price}','${course}','INR',1000,30,true);`);
async function role(role,user=""){await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);if(role)await db.exec("set role "+role);}
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const failure=async(sql,args=[])=>assert.rejects(db.query(sql,args));
const request="select academy_staff_request_release_review($1)",status="select academy_staff_release_review_status($1)",approve="select academy_owner_approve_release($1,true,true,true,'synthetic-review-reference')",publish="select academy_owner_publish_reviewed_course($1)";
const quote="select academy_checkout_quote($1,$2)";
const checkout="select academy_create_pending_checkout($1,$2,$3,$4,$5,$6,$7,$8,$9)";
const args=[buyer,course,price,"synthetic","checkout-1",1000,"INR",30,80];
let review,order;
test("release review and disabled-by-default checkout foundation",async t=>{
 try{
  await t.test("review request scoped to complete drafts; ordinary staff cannot approve or publish",async()=>{
    await role("anon");await failure(request,[course]);await failure(quote,[course,price]);
    await role("authenticated",buyer);await failure(request,[course]);
    await role("authenticated",staff);
    review=await val(request,[course]);assert.equal(await val(request,[course]),review);
    assert.equal((await val(status,[course])).state,"requested");
    await failure(approve,[review]);await failure(publish,[review]);
    await role("anon");assert.equal(Number(await val("select count(*) from academy_courses where id=$1",[course])),0);
  });
  await t.test("snapshot change invalidates review and requires a new request",async()=>{
    await role("authenticated",staff);
    await val("select academy_staff_save_text_lesson($1,$2,$3,'Text lesson',60,'Revised draft')",[course,mod,lesson]);
    assert.equal((await val(status,[course])).state,"stale");
    await role("authenticated",owner);await failure(approve,[review]);
    await role("authenticated",staff);
    const next=await val(request,[course]);assert.notEqual(next,review);review=next;
    await role(null);assert.equal(Number(await val("select count(*) from academy_private.publication_reviews where course_id=$1 and state='stale'",[course])),1);
  });
  await t.test("independent owner attests reviewed content; release gate remains off",async()=>{
    await role("authenticated",owner);
    await failure("select academy_owner_approve_release($1,true,false,true,'reference')",[review]);
    await val(approve,[review]);await failure(publish,[review]);
    await role("authenticated",staff);assert.equal((await val(status,[course])).state,"approved");
    await role(null);assert.equal(await val("select enabled from academy_private.release_control"),false);
  });
  await t.test("approved snapshot is rechecked; isolated explicit synthetic gate permits atomic release only",async()=>{
    await role("authenticated",staff);
    await val("select academy_staff_save_text_lesson($1,$2,$3,'Text lesson',60,'Second revision')",[course,mod,lesson]);
    await role(null);await db.exec("update academy_private.release_control set enabled=true");
    await role("authenticated",owner);await failure(publish,[review]);
    await role("authenticated",staff);review=await val(request,[course]);await failure(publish,[review]);
    await role("authenticated",owner);
    await val(approve,[review]);assert.equal(await val(publish,[review]),course);
    await role(null);await db.exec("update academy_private.release_control set enabled=false");
    assert.equal(await val("select state from academy_private.publication_reviews where id=$1",[review]),"published");
    assert.equal(await val("select is_published from academy_modules where id=$1",[mod]),true);
    assert.equal(await val("select is_published from academy_lessons where id=$1",[lesson]),true);
    await role("anon");assert.equal(Number(await val("select count(*) from academy_courses where id=$1",[course])),1);
    assert.equal(Number(await val("select count(*) from academy_lesson_content where lesson_id=$1",[lesson])),0);
  });
  await t.test("checkout disabled independently of publication and browser cannot write orders",async()=>{
    await role("authenticated",buyer);await failure(quote,[course,price]);await failure(checkout,args);
    await role("service_role");await failure(checkout,args);
    await role(null);assert.equal(await val("select enabled from academy_private.checkout_control"),false);
  });
  await t.test("trusted adapter binds canonical price, buyer, term and tax atomically; retry is idempotent",async()=>{
    await role(null);await db.exec("update academy_private.checkout_control set enabled=true,provider='synthetic'");
    await role("authenticated",buyer);
    const actual=await val(quote,[course,price]);assert.equal(actual.amount_minor,1000);assert.equal(actual.access_days,30);
    await failure(checkout,args);
    await role("service_role");
    await failure(checkout,[...args.slice(0,5),999,"INR",30,80]);
    await failure(checkout,[...args.slice(0,6),"AED",30,80]);
    await failure(checkout,[...args.slice(0,7),90,80]);
    order=await val(checkout,args);assert.equal(await val(checkout,args),order);
    await failure(checkout,[other,...args.slice(1)]);
    await failure(checkout,[...args.slice(0,4),"other-checkout",...args.slice(5)]);
    assert.equal(Number(await val("select total_minor from academy_orders where id=$1",[order])),1080);
    assert.equal(Number(await val("select count(*) from academy_order_items where order_id=$1",[order])),1);
    await role("authenticated",buyer);
    assert.equal(await val("select academy_has_course_access($1)",[course]),false);
  });
  await t.test("verified payment alone grants access and quote refuses already-enrolled buyer",async()=>{
    await role("service_role");
    await failure("select academy_fulfill_verified_order($1,'synthetic','checkout-1','event','payment',1000,'INR')",[order]);
    assert.equal(await val("select academy_fulfill_verified_order($1,'synthetic','checkout-1','event','payment',1080,'INR')",[order]),"fulfilled");
    await role("authenticated",buyer);assert.equal(await val("select academy_has_course_access($1)",[course]),true);
    await failure(quote,[course,price]);
    assert.equal(await val("select body_text from academy_lesson_content where lesson_id=$1",[lesson]),"Second revision");
    await role(null);await db.exec("update academy_private.checkout_control set enabled=false,provider=null");
  });
 }finally{await db.close();}
});
