// Explicit, isolated native-stack verification. Does not contact Mux/Storage
// vendors, publish actual content, charge money, or enable a persistent gate.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {createClient} from "@supabase/supabase-js";
import {loadAcademyLocalStack,checked} from "./helpers/academy-local-stack.mjs";

const stack=await loadAcademyLocalStack();
const source=JSON.parse(await readFile(join(stack.directory,"browser-fixture.json"),"utf8"));
assert.match(source.slug,/^local-browser-[0-9a-f]{8}$/);
assert.match(source.checkout,/^browser-checkout-[0-9a-f]{8}$/);
const {course,learnerEmail,staffEmail,otherEmail,learnerId,staffId,otherId}=source;
const db=stack.db();await db.connect();
const video=randomUUID(),resourceLesson=randomUUID(),resource=randomUUID();
const playbackId="syntheticPlayback"+source.run;
try{
  const courseRow=(await db.query("select c.id,m.id as module_id from academy_courses c join academy_modules m on m.course_id=c.id where c.id=$1 and c.slug=$2 and c.title like 'Local browser test course %'",[course,source.slug])).rows[0];
  const paid=(await db.query("select 1 from academy_orders where id=$1 and user_id=$2 and provider='synthetic-browser' and provider_checkout_id=$3 and state='paid'",[source.order,learnerId,source.checkout])).rowCount;
  assert.ok(courseRow&&paid===1,"Use a fresh synthetic browser fixture with paid test entitlement");
  const position=(await db.query("select coalesce(max(position)+1,0) as n from academy_lessons where module_id=$1",[courseRow.module_id])).rows[0].n;
  await db.query("begin");
  await db.query("insert into academy_lessons(id,course_id,module_id,title,position,duration_seconds,kind,is_published) values($1,$3,$4,'Synthetic protected video',$5,12,'video',true),($2,$3,$4,'Synthetic protected resource',$6,60,'resource',true)",[video,resourceLesson,course,courseRow.module_id,position,position+1]);
  await db.query("insert into academy_lesson_content(lesson_id,course_id,transcript_text) values($1,$3,'Synthetic video transcript.'),($2,$3,'Synthetic worksheet instructions.')",[video,resourceLesson,course]);
  await db.query("insert into academy_private.lesson_media(lesson_id,provider,provider_asset_id,provider_playback_id,state,rights_approved,captions_ready,playback_policy,verified_at) values($1,'mux',$2,$3,'ready',true,true,'signed',now())",[video,"synthetic-browser-"+source.run,playbackId]);
  await db.query("insert into academy_private.resources(id,lesson_id,title,object_key,rights_approved,verified_at) values($1,$2,'Synthetic worksheet',$3,true,now())",[resource,resourceLesson,`${course}/${resourceLesson}/${resource}.pdf`]);
  await db.query("commit");
}catch(e){await db.query("rollback").catch(()=>{});throw e;}finally{await db.end();}
const fixture={...source,video,resourceLesson,resource,playbackId};
await writeFile(join(stack.directory,"media-browser-fixture.json"),JSON.stringify(fixture,null,2)+"\n",{mode:0o600});
const sdk=()=>createClient(stack.api,stack.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,redirect:"error",signal:AbortSignal.timeout(15000)})}});
async function login(email){
  // Genuine provider-generated numeric OTP; no actual message is sent here.
  const link=checked(await stack.service.auth.admin.generateLink({type:"magiclink",email}),"generate local test OTP");
  const client=sdk();
  checked(await client.auth.verifyOtp({email,type:"email",token:link.properties.email_otp}),"verify local test OTP");
  assert.ok(checked(await client.auth.getUser(),"verified identity").user);
  return client;
}
const learner=await login(learnerEmail),staff=await login(staffEmail),other=await login(otherEmail);
const summary=(client,lesson)=>client.rpc("academy_lesson_delivery_summary",{p_course_id:course,p_lesson_id:lesson});
const target=(client,lesson,kind,id)=>client.rpc("academy_lesson_delivery_target",{p_course_id:course,p_lesson_id:lesson,p_kind:kind,p_resource_id:id});
for(const client of [stack.anon,other,staff])assert.ok((await summary(client,video)).error);
assert.deepEqual(checked(await summary(learner,video),"video metadata"),{video_ready:true,resources:[]});
assert.deepEqual(checked(await summary(learner,resourceLesson),"resource metadata"),{video_ready:false,resources:[{id:resource,title:"Synthetic worksheet"}]});
assert.deepEqual(checked(await target(learner,video,"video",null),"signed playback target"),{provider:"mux",playback_id:playbackId});
assert.equal(checked(await target(learner,video,"resource",resource),"cross-lesson resource denial"),null);
assert.ok((await target(other,resourceLesson,"resource",resource)).error);
checked(await learner.rpc("academy_save_video_progress",{p_course_id:course,p_lesson_id:video,p_position:5,p_completed:false}),"video progress");
assert.equal(checked(await learner.from("academy_progress").select("position_seconds").eq("lesson_id",video).single(),"stored video progress").position_seconds,5);
assert.ok((await learner.rpc("academy_save_video_progress",{p_course_id:course,p_lesson_id:video,p_position:1,p_completed:true})).error);
checked(await learner.rpc("academy_complete_resource_lesson",{p_course_id:course,p_lesson_id:resourceLesson}),"complete resource lesson");
assert.ok((await learner.rpc("academy_checkout_quote",{p_course_id:course,p_price_id:randomUUID()})).error);
assert.ok((await staff.rpc("academy_owner_publish_reviewed_course",{p_review_id:randomUUID()})).error);
console.log("PASS genuine REST media targets, role denial, saved progress and locked checkout/release");

const draft=checked(await staff.rpc("academy_staff_save_draft",{p_course_id:null,p_slug:"synthetic-media-draft-"+source.run,p_title:"Synthetic media draft",p_summary:"Summary",p_description:"Description",p_level:"beginner"}),"create media draft");
const draftModule=checked(await staff.rpc("academy_staff_save_module",{p_course_id:draft,p_module_id:null,p_title:"Draft module"}),"create draft module");
const draftVideo=checked(await staff.rpc("academy_staff_save_media_lesson",{p_course_id:draft,p_module_id:draftModule,p_lesson_id:null,p_kind:"video",p_title:"Draft media",p_duration_seconds:30,p_transcript:"Synthetic transcript"}),"create media draft");
const attachment=checked(await staff.rpc("academy_staff_add_resource_draft",{p_course_id:draft,p_lesson_id:draftVideo,p_title:"Draft worksheet",p_extension:"pdf"}),"reserve private resource");
const delivery=checked(await staff.rpc("academy_staff_delivery_drafts",{p_course_id:draft}),"draft delivery display");
assert.deepEqual(delivery[0].resources,[{id:attachment,title:"Draft worksheet",ready:false}]);
assert.ok((await staff.rpc("academy_staff_request_release_review",{p_course_id:draft})).error);
assert.ok((await other.rpc("academy_staff_delivery_drafts",{p_course_id:draft})).error);
console.log("PASS genuine REST media authoring and incomplete release review denied");

// Exercise positive release and checkout on the genuine database, but keep every
// gate, synthetic course, approval, order and entitlement inside one transaction
// that is always rolled back. No release becomes visible to any other session.
const real=stack.db();await real.connect();
const c=randomUUID(),m=randomUUID(),l=randomUUID(),p=randomUUID();
const actor=async(role,id="")=>{await real.query("reset role");await real.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[id,JSON.stringify(id?{sub:id,role}: {role})]);if(role)await real.query("set local role "+role);};
const val=async(sql,args=[])=>Object.values((await real.query(sql,args)).rows[0])[0];
async function denied(sql,args=[]){
  await real.query("savepoint expected_denial");
  let failed=false;try{await real.query(sql,args);}catch{failed=true;}
  await real.query("rollback to savepoint expected_denial");await real.query("release savepoint expected_denial");
  assert.ok(failed,"Expected access to be denied");
}
try{
 await real.query("begin");
 assert.equal(await val("select enabled from academy_private.release_control"),false);
 assert.equal(await val("select enabled from academy_private.checkout_control"),false);
 await real.query("insert into academy_private.release_approvers(user_id) values($1)",[otherId]);
 await real.query("insert into academy_courses(id,slug,title,summary,description,level) values($1,$2,'Synthetic transactional release','Summary','Description','beginner')",[c,"synthetic-transaction-"+source.run]);
 await real.query("insert into academy_modules(id,course_id,title,position) values($1,$2,'Module',0)",[m,c]);
 await real.query("insert into academy_lessons(id,course_id,module_id,title,position,duration_seconds,kind) values($1,$2,$3,'Text',0,30,'text')",[l,c,m]);
 await real.query("insert into academy_lesson_content(lesson_id,course_id,body_text) values($1,$2,'Synthetic content')",[l,c]);
 await real.query("insert into academy_prices(id,course_id,currency,amount_minor,active) values($1,$2,'INR',1000,true)",[p,c]);
 await actor("authenticated",staffId);
 const review=await val("select academy_staff_request_release_review($1)",[c]);
 await denied("select academy_owner_approve_release($1,true,true,true,'synthetic')",[review]);
 await actor("authenticated",otherId);
 await val("select academy_owner_approve_release($1,true,true,true,'synthetic-transactional-review')",[review]);
 await denied("select academy_owner_publish_reviewed_course($1)",[review]);
 await actor(null);
 await real.query("update academy_private.release_control set enabled=true");
 await actor("authenticated",otherId);
 assert.equal(await val("select academy_owner_publish_reviewed_course($1)",[review]),c);
 await actor(null);
 await real.query("update academy_private.checkout_control set enabled=true,provider='synthetic'");
 await actor("authenticated",learnerId);
 assert.equal((await val("select academy_checkout_quote($1,$2)",[c,p])).amount_minor,1000);
 await actor("service_role");
 const args=[learnerId,c,p,"synthetic","rollback-"+source.run,1000,"INR",null,80];
 const order=await val("select academy_create_pending_checkout($1,$2,$3,$4,$5,$6,$7,$8,$9)",args);
 assert.equal(await val("select academy_create_pending_checkout($1,$2,$3,$4,$5,$6,$7,$8,$9)",args),order);
 assert.equal(await val("select academy_fulfill_verified_order($1,'synthetic',$2,'rollback-event','rollback-payment',1080,'INR')",[order,args[4]]),"fulfilled");
 await actor("authenticated",learnerId);assert.equal(await val("select academy_has_course_access($1)",[c]),true);
 console.log("PASS genuine PostgreSQL transactional release and checkout with uncommitted synthetic gates");
}finally{await real.query("rollback").catch(()=>{});await real.end();}
const confirm=stack.db();await confirm.connect();try{
 assert.equal((await confirm.query("select enabled from academy_private.release_control")).rows[0].enabled,false);
 assert.equal((await confirm.query("select enabled from academy_private.checkout_control")).rows[0].enabled,false);
 assert.equal((await confirm.query("select count(*)::int as n from academy_courses where id=$1",[c])).rows[0].n,0);
}finally{await confirm.end();}
console.log("PASS no release/checkout gate or synthetic transactional order persisted");
for(const client of [learner,staff,other])await client.auth.signOut({scope:"local"});
console.log(JSON.stringify({run:source.run,course,video,resourceLesson,resource,learnerEmail,staffEmail,otherEmail,mail:stack.mail,playbackId}));
