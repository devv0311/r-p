// Creates unique synthetic fixtures in the owner-started, loopback-only project.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {writeFile,readFile} from "node:fs/promises";
import {join} from "node:path";
import {loadAcademyLocalStack,checked} from "./helpers/academy-local-stack.mjs";

const stack=await loadAcademyLocalStack();
const receipt=join(stack.directory,"browser-fixture.json");
if(process.argv[2]==="refund"){
  const f=JSON.parse(await readFile(receipt,"utf8"));
  assert.match(f.checkout,/^browser-checkout-[0-9a-f]{8}$/);
  const expected=checked(await stack.service.from("academy_orders").select("id,user_id,state,provider,provider_checkout_id").eq("id",f.order).eq("provider","synthetic-browser").eq("provider_checkout_id",f.checkout).maybeSingle(),"locate test order");
  assert.ok(expected&&expected.user_id===f.learnerId&&expected.state==="paid","Refusing to change unspecified or non-paid order");
  checked(await stack.service.from("academy_orders").update({state:"refunded"}).eq("id",f.order).eq("provider","synthetic-browser").eq("provider_checkout_id",f.checkout),"refund synthetic test order");
  console.log("Synthetic browser order marked refunded");process.exit(0);
}
if(process.argv.length!==2)throw Error("Usage: academy-real-browser-fixture.mjs [refund]");
const run=randomUUID().slice(0,8);
const learnerEmail=`academy-browser-learner-${run}@example.invalid`,staffEmail=`academy-browser-staff-${run}@example.invalid`,otherEmail=`academy-browser-other-${run}@example.invalid`;
const create=async email=>checked(await stack.service.auth.admin.createUser({email,email_confirm:true}),"create synthetic test account").user.id;
const [learnerId,staffId,otherId]=await Promise.all([create(learnerEmail),create(staffEmail),create(otherEmail)]);
const course=randomUUID(),moduleId=randomUUID(),lesson=randomUUID(),preview=randomUUID(),price=randomUUID(),order=randomUUID(),item=randomUUID();
const checkout="browser-checkout-"+run,slug="local-browser-"+run,title="Local browser test course "+run;
const db=stack.db();
try {
  await db.connect();
  const paired=await db.query("select count(*)::int as count from auth.users where id=any($1::uuid[])",[[learnerId,staffId,otherId]]);
  assert.equal(paired.rows[0].count,3,"Auth and DB must be the same test stack");
  await db.query("begin");
  await db.query("insert into academy_private.admins(user_id) values($1)",[staffId]);
  await db.query("insert into academy_courses(id,slug,title,summary,description,level,status,published_at) values($1,$2,$3,'Synthetic local browser fixture only.','Not a real course or commercial offer.','beginner','published',now())",[course,slug,title]);
  await db.query("insert into academy_modules(id,course_id,title,position,is_published) values($1,$2,'Test curriculum',0,true)",[moduleId,course]);
  await db.query("insert into academy_lessons(id,course_id,module_id,title,position,duration_seconds,kind,is_published,is_preview) values($1,$3,$4,'Protected browser test lesson',0,60,'text',true,false),($2,$3,$4,'Public browser test preview',1,30,'text',true,true)",[lesson,preview,course,moduleId]);
  await db.query("insert into academy_lesson_content(lesson_id,course_id,body_text) values($1,$3,'Synthetic protected browser lesson content.'),($2,$3,'Synthetic public browser preview.')",[lesson,preview,course]);
  await db.query("insert into academy_prices(id,course_id,currency,amount_minor,active) values($1,$2,'INR',1000,true)",[price,course]);
  await db.query("insert into academy_orders(id,user_id,provider,provider_checkout_id,currency,subtotal_minor,total_minor) values($1,$2,'synthetic-browser',$3,'INR',1000,1000)",[order,learnerId,checkout]);
  await db.query("insert into academy_order_items(id,order_id,course_id,price_id,title_snapshot,amount_minor) values($1,$2,$3,$4,$5,1000)",[item,order,course,price,title]);
  await db.query("commit");
}catch(error){await db.query("rollback").catch(()=>{});throw Error("Synthetic browser SQL fixture failed ("+String(error.code||"test error")+")");}
finally{await db.end();}
assert.equal(checked(await stack.service.rpc("academy_fulfill_verified_order",{p_order_id:order,p_provider:"synthetic-browser",p_checkout_id:checkout,p_event_id:"browser-event-"+run,p_payment_id:"browser-payment-"+run,p_amount_minor:1000,p_currency:"INR"}),"fulfill synthetic browser order"),"fulfilled");
const fixture={run,learnerEmail,staffEmail,otherEmail,learnerId,staffId,otherId,course,lesson,preview,order,checkout,slug,title,mail:stack.mail};
await writeFile(receipt,JSON.stringify(fixture,null,2)+"\n",{mode:0o600});
console.log(JSON.stringify(fixture));
