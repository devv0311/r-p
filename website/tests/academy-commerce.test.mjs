import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {randomUUID,randomBytes,createHash} from "node:crypto";
import {PGlite} from "@electric-sql/pglite";
const dir=new URL("../supabase/migrations/",import.meta.url),db=new PGlite();
await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to anon,authenticated,service_role; grant execute on function auth.uid() to anon,authenticated,service_role;");
for(const file of (await readdir(dir)).filter(n=>n.endsWith(".sql")).sort())await db.exec(await readFile(new URL(file,dir),"utf8"));
const [buyer,staff,owner,other,course,price,secondPrice,draft,semantic]=Array.from({length:9},()=>randomUUID());
const cap=randomBytes(32).toString("hex"),hash=createHash("sha256").update(cap).digest("hex");
await db.exec(`insert into auth.users values('${buyer}'),('${staff}'),('${owner}'),('${other}');
insert into academy_private.admins(user_id) values('${staff}');insert into academy_private.commerce_refund_approvers(user_id) values('${owner}');
insert into academy_courses(id,slug,title,summary,description,level,status,published_at) values('${course}','synthetic-commerce-main','Synthetic commerce course','Summary','Description','beginner','published',now()),('${draft}','synthetic-commerce-draft','Draft','Summary','Description','beginner','draft',null),('${semantic}','not-a-test-course','Real-looking not allowed','Summary','Description','beginner','published',now());
insert into academy_prices(id,course_id,currency,amount_minor,access_days,active) values('${price}','${course}','INR',1000,30,true),('${secondPrice}','${course}','USD',200,60,true);`);
async function role(r,u=""){await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u]);if(r)await db.exec("set role "+r);}
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0],deny=async(sql,args=[])=>assert.rejects(db.query(sql,args));
const reserve="select academy_sandbox_reserve_checkout($1,$2,$3)",bind="select academy_sandbox_bind_checkout($1,$2,$3,$4,$5)",snapshot="select academy_sandbox_record_snapshot($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",refund="select academy_sandbox_reserve_refund($1,$2,$3)",lookup="select academy_sandbox_lookup($1,$2,$3)",records="select academy_my_payment_records($1)";
let o,checkout="sandbox_checkout001",payment="sandboxpay_payment001";
const args=(order=o,session=checkout,event="sandboxevent_"+randomUUID().replaceAll("-",""),state="paid",pay=payment,refunds=[],amount=1000,currency="INR",digest="a".repeat(64))=>[cap,order,session,event,digest,amount,currency,state,pay,JSON.stringify(refunds)];
test("synthetic checkout order and authoritative ledger",async t=>{
 try{
 await t.test("gates default locked, role scope and test course only",async()=>{
  await role("authenticated",buyer);await deny(reserve,[course,price,cap]);await deny(refund,[cap,randomUUID(),randomUUID()]);
  await role(null);await db.query("update academy_private.commerce_adapter_control set enabled=true,provider='local-sandbox',capability_hash=decode($1,'hex')",[hash]);
  await db.exec("update academy_private.checkout_control set enabled=true,provider='local-sandbox'");
  await role("anon");await deny(reserve,[course,price,cap]);await deny(lookup,["0".repeat(64),randomUUID(),null]);
  await role("authenticated",buyer);await deny(reserve,[draft,price,cap]);await deny(reserve,[semantic,price,cap]);await deny(reserve,[course,price,"0".repeat(64)]);
  await deny("insert into public.academy_orders(user_id,provider,provider_checkout_id,currency,subtotal_minor,total_minor) values($1,'local-sandbox','forged','INR',1,1)",[buyer]);
 });
 await t.test("durable order reservation snapshots canonical price and stable retry, no grant before capture",async()=>{
  await role("authenticated",buyer);
  const row=await val(reserve,[course,price,cap]);o=row.order_id;assert.equal(row.amount_minor,1000);assert.equal(row.access_days,30);assert.equal(row.checkout_id,null);
  assert.equal((await val(reserve,[course,price,cap])).order_id,o);
  await deny(reserve,[course,secondPrice,cap]);
  await role(null);await db.query("update academy_prices set amount_minor=1200 where id=$1",[price]);
  await role("authenticated",buyer);assert.equal((await val(reserve,[course,price,cap])).amount_minor,1000);
  await role("anon");await deny(bind,[cap,o,checkout,1200,"INR"]);
  await val(bind,[cap,o,checkout,1000,"INR"]);assert.equal((await val(bind,[cap,o,checkout,1000,"INR"])).checkout_id,checkout);
  await deny(bind,[cap,o,"sandbox_other001",1000,"INR"]);
  await role("authenticated",buyer);assert.equal(await val("select academy_has_course_access($1)",[course]),false);
  assert.equal((await val(records,[o]))[0].state,"pending");
  await role("authenticated",other);assert.deepEqual(await val(records,[o]),[]);await deny("select academy_staff_commerce_status()");
 });
 await t.test("wrong amount, currency, replay and forged adapter capability never grant access",async()=>{
  await role("anon");
  await deny(snapshot,["0".repeat(64),...args().slice(1)]);
  assert.equal(await val(snapshot,args(o,checkout,"sandboxevent_mismatch01","paid",payment,[],999,"INR")),"needs_review");
  assert.equal(await val(snapshot,args(o,checkout,"sandboxevent_mismatch02","paid",payment,[],1000,"USD")),"needs_review");
  await deny(snapshot,args(o,"sandbox_wrong001"));
  await role("authenticated",buyer);assert.equal(await val("select academy_has_course_access($1)",[course]),false);
  await role("authenticated",staff);assert.equal((await val("select academy_staff_commerce_status()")).orders[0].issues.includes("amount_or_currency_mismatch"),true);
 });
 await t.test("verified capture atomic, duplicate events idempotent, stale status cannot downgrade paid",async()=>{
  await role("anon");const event=args(o,checkout,"sandboxevent_capture001");
  assert.equal(await val(snapshot,event),"processed");assert.equal(await val(snapshot,event),"replayed");
  await deny(snapshot,[...event.slice(0,4),"b".repeat(64),...event.slice(5)]);
  await val(snapshot,args(o,checkout,"sandboxevent_delayed001","expired",null,[]));
  await val(snapshot,args(o,checkout,"sandboxevent_second001","paid",payment,[]));
  await role(null);assert.equal(await val("select count(*)::int from academy_private.payments where order_id=$1",[o]),1);
  assert.equal(await val("select count(*)::int from academy_entitlements e join academy_order_items i on i.id=e.order_item_id where i.order_id=$1",[o]),1);
  await role("authenticated",buyer);assert.equal(await val("select academy_has_course_access($1)",[course]),true);assert.equal((await val(records,[o]))[0].total_minor,1000);await deny(reserve,[course,price,cap]);
 });
 await t.test("partial refund ledger bounded and independent owner full refund request",async()=>{
  await role("anon");
  await val(snapshot,args(o,checkout,"sandboxevent_partial001","paid",payment,[{id:"sandboxrefund_partial1",amount_minor:250,state:"succeeded"}]));
  await deny(snapshot,args(o,checkout,"sandboxevent_excess001","paid",payment,[{id:"sandboxrefund_over001",amount_minor:800,state:"succeeded"}]));
  await deny(snapshot,args(o,checkout,"sandboxevent_change001","paid",payment,[{id:"sandboxrefund_partial1",amount_minor:251,state:"succeeded"}]));
  await role("authenticated",buyer);assert.equal((await val(records,[o]))[0].refunded_minor,250);assert.equal(await val("select academy_has_course_access($1)",[course]),true);
  await role("authenticated",owner);await deny(refund,[cap,o,randomUUID()]);
  await role(null);await db.exec("update academy_private.commerce_adapter_control set refunds_enabled=true");
  await role("authenticated",staff);await deny(refund,[cap,o,randomUUID()]);
  await role("authenticated",owner);const id=randomUUID();const req=await val(refund,[cap,o,id]);assert.equal(req.amount_minor,750);
  assert.equal((await val(refund,[cap,o,id])).request_id,id);assert.equal((await val(refund,[cap,o,randomUUID()])).request_id,id);
  await role("anon");await val(snapshot,args(o,checkout,"sandboxevent_fullrefund1","paid",payment,[{id:"sandboxrefund_partial1",amount_minor:250,state:"succeeded"},{id:req.refund_id,amount_minor:750,state:"succeeded"}]));
  await val(snapshot,args(o,checkout,"sandboxevent_stalepaid1","paid",payment,[]));
  await role("authenticated",buyer);assert.equal(await val("select academy_has_course_access($1)",[course]),false);
  const record=(await val(records,[o]))[0];assert.equal(record.state,"refunded");assert.equal(record.refunded_minor,1000);assert.equal(JSON.stringify(record).includes(payment),false);
 });
 await t.test("decline and late capture do not grant access; verified dispute revokes",async()=>{
  await role("authenticated",other);const declined=await val(reserve,[course,price,cap]);
  await role("anon");await val(bind,[cap,declined.order_id,"sandbox_declined001",1200,"INR"]);
  await val(snapshot,args(declined.order_id,"sandbox_declined001","sandboxevent_decline001","failed",null,[],1200));
  await val(snapshot,args(declined.order_id,"sandbox_declined001","sandboxevent_late001","paid","sandboxpay_late0001",[],1200));
  await role("authenticated",other);assert.equal((await val(records,[declined.order_id]))[0].state,"review");assert.equal(await val("select academy_has_course_access($1)",[course]),false);
  await deny(reserve,[course,price,cap]);await role("authenticated",buyer);const d=await val(reserve,[course,price,cap]);await role("anon");await val(bind,[cap,d.order_id,"sandbox_dispute001",1200,"INR"]);
  await val(snapshot,args(d.order_id,"sandbox_dispute001","sandboxevent_paydispute1","paid","sandboxpay_dispute1",[],1200));
  await val(snapshot,args(d.order_id,"sandbox_dispute001","sandboxevent_disputed1","disputed","sandboxpay_dispute1",[],1200));
  await val(snapshot,args(d.order_id,"sandbox_dispute001","sandboxevent_staledisp1","paid","sandboxpay_dispute1",[],1200));
  await role("authenticated",buyer);assert.equal((await val(records,[d.order_id]))[0].state,"disputed");assert.equal(await val("select academy_has_course_access($1)",[course]),false);
 });
 await t.test("disabling checkout does not stop authorized reconciliation; adapter off denies all",async()=>{
  await role(null);await db.exec("update academy_private.checkout_control set enabled=false,provider=null");
  await role("authenticated",buyer);await deny(reserve,[course,price,cap]);
  await role("anon");assert.equal(await val(snapshot,args(o,checkout,"sandboxevent_final001","paid",payment,[])),"processed");
  await role(null);await db.exec("update academy_private.commerce_adapter_control set enabled=false,refunds_enabled=false,capability_hash=null,provider=null");
  await role("anon");await deny(lookup,[cap,o,null]);
 });
 await t.test("Stripe test adapter scope refuses live IDs and binds a verified refund to its request",async()=>{
  const c=randomUUID(),p=randomUUID(),cap2=randomBytes(32).toString("hex"),hash2=createHash("sha256").update(cap2).digest("hex");
  await role(null);await db.query("update academy_private.commerce_adapter_control set enabled=true,provider='stripe-test',refunds_enabled=true,capability_hash=decode($1,'hex')",[hash2]);
  await db.exec("update academy_private.checkout_control set enabled=true,provider='stripe-test'");
  await db.query("insert into academy_courses(id,slug,title,status,published_at) values($1,'synthetic-commerce-stripe','Synthetic Stripe','published',now())",[c]);await db.query("insert into academy_prices(id,course_id,currency,amount_minor,active) values($1,$2,'USD',1000,true)",[p,c]);
  await role("authenticated",owner);const row=await val(reserve,[c,p,cap2]);assert.equal(row.provider,"stripe-test");
  await role("anon");assert.equal(await val(lookup,[cap2,o,null]),null);
  await deny(bind,[cap2,row.order_id,"cs_live_forbidden123",1000,"USD"]);
  const session="cs_test_example123456",pay="pi_payexample123";
  await val(bind,[cap2,row.order_id,session,1000,"USD"]);
  const snap=(event,state,payment,refunds)=>[cap2,row.order_id,session,event,"c".repeat(64),1000,"USD",state,payment,JSON.stringify(refunds)];
  await deny(snapshot,snap("evt_wrong_test_01","paid","sandboxpay_wrong001",[]));
  await val(snapshot,snap("evt_capture_test_01","paid",pay,[]));
  await role("authenticated",owner);const req=await val(refund,[cap2,row.order_id,randomUUID()]);assert.equal(req.amount_minor,1000);assert.equal(req.payment_id,pay);
  await role("anon");const re="re_refundexample123";await val(snapshot,snap("evt_refund_test_001","paid",pay,[{id:re,amount_minor:1000,state:"succeeded"}]));
  assert.equal(await val("select academy_sandbox_bind_refund($1,$2,$3,$4,$5)",[cap2,row.order_id,req.request_id,re,1000]),true);
  await role(null);assert.equal(await val("select state from academy_private.commerce_refund_requests where id=$1",[req.request_id]),"succeeded");
  await role("authenticated",owner);assert.equal(await val("select academy_has_course_access($1)",[c]),false);
  await role(null);await db.exec("update academy_private.checkout_control set enabled=false,provider=null;update academy_private.commerce_adapter_control set enabled=false,refunds_enabled=false,provider=null,capability_hash=null");
 });
 }finally{await db.close();}
});
