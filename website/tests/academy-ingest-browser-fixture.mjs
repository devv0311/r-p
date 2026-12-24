// Guarded genuine local Auth/DB + mocked Mux preview, no actual provider account.
import assert from "node:assert/strict";
import {randomBytes,randomUUID,createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {spawn} from "node:child_process";
import {loadAcademyLocalStack} from "./helpers/academy-local-stack.mjs";
const s=await loadAcademyLocalStack();
const db=s.db();await db.connect();
const f=JSON.parse(await readFile(join(s.directory,"browser-fixture.json"),"utf8"));
assert.match(f.staffEmail,/^academy-browser-staff-[0-9a-f]{8}@example[.]invalid$/);
const capability=randomBytes(32).toString("hex"),hash=createHash("sha256").update(capability).digest("hex");
const [course,draftModule,lesson,attachment]=Array.from({length:4},()=>randomUUID());
const mfile=join(s.directory,"mux-ingest-mock.json");
const mock={upload:"syntheticUpload"+course.slice(0,8),asset:"syntheticAsset"+course.slice(0,8),playback:"syntheticPlayback"+course.slice(0,8),phase:"waiting",job:null,creates:0};
const {rows:[control]}=await db.query("select video_enabled,resource_enabled,allow_live_video,capability_hash is null as no_capability from academy_private.media_ingest_control");
assert.deepEqual(control,{video_enabled:false,resource_enabled:false,allow_live_video:false,no_capability:true});
const pair=await db.query("select 1 from auth.users u join academy_private.admins a on a.user_id=u.id where u.id=$1 and u.email=$2",[f.staffId,f.staffEmail]);assert.equal(pair.rowCount,1);
let child;
try{
 await db.query("begin");
 await db.query("insert into academy_courses(id,slug,title,summary,description,level) values($1,$2,'Synthetic media ingestion browser','Summary','Local fixture only','beginner')",[course,"synthetic-ingest-"+course.slice(0,8)]);
 await db.query("insert into academy_modules(id,course_id,title,position) values($1,$2,'Upload fixture module',0)",[draftModule,course]);
 await db.query("insert into academy_lessons(id,course_id,module_id,title,position,duration_seconds,kind) values($1,$2,$3,'Synthetic upload lesson',0,3,'video')",[lesson,course,draftModule]);
 await db.query("insert into academy_lesson_content(lesson_id,course_id,transcript_text) values($1,$2,'Synthetic test transcript')",[lesson,course]);
 await db.query("insert into academy_private.resources(id,lesson_id,title,object_key) values($1,$2,'Synthetic test worksheet',$3)",[attachment,lesson,course+"/"+lesson+"/"+attachment+".pdf"]);
 // Test-only uploads. No live-video authority or release/checkout gate.
 await db.query("update academy_private.media_ingest_control set video_enabled=true,resource_enabled=true,capability_hash=decode($1,'hex') where singleton",[hash]);
 await db.query("commit");
 await writeFile(mfile,JSON.stringify(mock),{mode:0o600});
 await writeFile(join(s.directory,"ingest-browser-fixture.json"),JSON.stringify({course,lesson,attachment,staffEmail:f.staffEmail,learnerEmail:f.learnerEmail,mail:s.mail,upload:mock.upload,asset:mock.asset}),{mode:0o600});
 const env={...process.env,ACADEMY_ENABLED:"1",ACADEMY_AUTH_ENABLED:"1",ACADEMY_CATALOGUE_ENABLED:"1",ACADEMY_DEMO_ENABLED:"0",ACADEMY_SIGNUP_ENABLED:"0",ACADEMY_SUPABASE_LOCAL_TEST:"1",ACADEMY_SUPABASE_URL:s.api,ACADEMY_SUPABASE_PUBLISHABLE_KEY:s.key,ACADEMY_VIDEO_UPLOAD_ENABLED:"1",ACADEMY_RESOURCE_UPLOAD_ENABLED:"1",ACADEMY_VIDEO_DELIVERY_ENABLED:"0",ACADEMY_RESOURCE_DELIVERY_ENABLED:"0",ACADEMY_MEDIA_ORIGIN:"http://127.0.0.1:3099",ACADEMY_MUX_TEST_ASSETS:"1",ACADEMY_MUX_API_TOKEN_ID:"synthetic-mux-id",ACADEMY_MUX_API_TOKEN_SECRET:"synthetic-mux-secret",ACADEMY_MUX_WEBHOOK_SECRET:"synthetic-webhook-fixture-only",ACADEMY_MEDIA_ADAPTER_CAPABILITY:capability,ACADEMY_LOCAL_MUX_MOCK:"1",ACADEMY_LOCAL_MUX_STATE:mfile,WEBPACK_POLLING:"1000",WATCHPACK_POLLING:"1000",NEXT_TELEMETRY_DISABLED:"1",NODE_OPTIONS:'--require="'+join(s.website,"tests/fixtures/academy-mux-provider-mock.cjs")+'"'};
 // No privileged fixture credentials passed to Next.
 for(const n of Object.keys(env))if(/^(?:ACADEMY_)?SUPABASE_(?:SECRET_KEY|SERVICE_ROLE_KEY|DB_PASSWORD|ACCESS_TOKEN|JWT_SECRET)$/.test(n))delete env[n];
 delete env.ACADEMY_REAL_BROWSER_TEST;delete env.VERCEL_ENV;
 child=spawn(process.execPath,[join(s.website,"node_modules/next/dist/bin/next"),"dev","--webpack","-H","127.0.0.1","-p","3099"],{cwd:s.website,env,stdio:"inherit"});
 console.log("Synthetic ingest fixture:",JSON.stringify({course,lesson,attachment,staffEmail:f.staffEmail,mail:s.mail}));
 const stop=()=>child?.kill("SIGTERM");
 const expiry=setTimeout(stop,360000);
 process.once("SIGINT",stop);process.once("SIGTERM",stop);
 await new Promise((resolve,reject)=>{child.once("exit",resolve);child.once("error",reject);});
 clearTimeout(expiry);
}finally{
 await db.query("rollback").catch(()=>{});
 await db.query("update academy_private.media_ingest_control set video_enabled=false,resource_enabled=false,allow_live_video=false,capability_hash=null where capability_hash=decode($1,'hex')",[hash]);
 await db.end();
 console.log("Synthetic ingest gates restored to disabled.");
}
