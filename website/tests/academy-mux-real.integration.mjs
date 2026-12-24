// Explicit live-network, free TEST-asset acceptance only. No real user content,
// published course, live asset, provider account creation or billable feature.
import assert from "node:assert/strict";
import {readFile,lstat,mkdtemp,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {randomUUID,randomBytes,createHash,createPrivateKey} from "node:crypto";
import {spawn,spawnSync} from "node:child_process";
import {setTimeout as sleep} from "node:timers/promises";
import {createServerClient} from "@supabase/ssr";
import {loadAcademyLocalStack,checked} from "./helpers/academy-local-stack.mjs";
import {muxPlaybackUrl} from "../src/lib/academy/media-signing.ts";
import {safeMuxUploadUrl} from "../src/lib/academy/ingest-contract.ts";
if(process.env.ACADEMY_REAL_MUX_TEST!=="1"||process.env.VERCEL_ENV)throw Error("Explicit isolated Mux test opt-in required");
const s=await loadAcademyLocalStack();
const credentialPath=join(s.website,".env.academy-mux-test");
let stat;
try{stat=await lstat(credentialPath);}catch{console.log("BLOCKED: an authorized dedicated Mux test account and private credentials are required. No external request made.");process.exit(2);}
assert.ok(stat.isFile()&&!stat.isSymbolicLink()&&(stat.mode&0o077)===0,"Private credential file must be a regular mode-0600 file");
const creds=JSON.parse(await readFile(credentialPath,"utf8"));
assert.ok(/^[A-Za-z0-9_-]{8,200}$/.test(creds.tokenId)&&typeof creds.tokenSecret==="string"&&creds.tokenSecret.length>=16&&/^[A-Za-z0-9_-]{8,128}$/.test(creds.keyId),"Missing dedicated Mux test credential");
const signing=createPrivateKey(Buffer.from(creds.privateKeyBase64,"base64"));
assert.ok(signing.asymmetricKeyType==="rsa"&&(signing.asymmetricKeyDetails?.modulusLength??0)>=2048,"Invalid Mux signing key");
assert.equal(spawnSync("ffmpeg",["-version"],{stdio:"ignore"}).status,0,"FFmpeg is required to verify real video decoding");
const f=JSON.parse(await readFile(join(s.directory,"browser-fixture.json"),"utf8"));
assert.match(f.staffEmail,/^academy-browser-staff-[0-9a-f]{8}@example[.]invalid$/);
const appOrigin="http://127.0.0.1:3101",db=s.db();
const [course,draftModule,lesson]=Array.from({length:3},()=>randomUUID());
const capability=randomBytes(32).toString("hex"),hash=createHash("sha256").update(capability).digest("hex");
let child,enabled=false,client;
const work=await mkdtemp(join(tmpdir(),"academy-mux-real-test-"));
const source=join(work,"synthetic.mp4");
let connected=false;
try{
 assert.equal(spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-f","lavfi","-i","testsrc2=size=320x180:rate=15","-f","lavfi","-i","sine=frequency=440:sample_rate=44100","-t","4","-c:v","libx264","-pix_fmt","yuv420p","-c:a","aac","-movflags","+faststart","-y",source],{stdio:"ignore",timeout:20000}).status,0);
 const bytes=await readFile(source);assert.ok(bytes.length>0&&bytes.length<2*1024*1024,"Only short synthetic video allowed");
 // Refuse to use an already bound local preview. No external calls yet.
 try{await fetch(appOrigin,{signal:AbortSignal.timeout(1000)});throw Error("Port 3101 is already occupied");}catch(e){if(e.message==="Port 3101 is already occupied")throw e;}
 await db.connect();connected=true;
 assert.equal((await db.query("select count(*)::int as n from auth.users u join academy_private.admins a on a.user_id=u.id where u.id=$1 and u.email=$2",[f.staffId,f.staffEmail])).rows[0].n,1);
 const control=(await db.query("select video_enabled,resource_enabled,allow_live_video,capability_hash is null as no_capability,(select enabled from academy_private.release_control) as release_enabled,(select enabled from academy_private.checkout_control) as checkout_enabled from academy_private.media_ingest_control")).rows[0];
 assert.deepEqual(control,{video_enabled:false,resource_enabled:false,allow_live_video:false,no_capability:true,release_enabled:false,checkout_enabled:false});
 await db.query("begin");
 await db.query("insert into academy_courses(id,slug,title,summary,description,level) values($1,$2,'Synthetic genuine Mux test','Summary','Local free test asset only','beginner')",[course,"synthetic-mux-real-"+course.slice(0,8)]);
 await db.query("insert into academy_modules(id,course_id,title,position) values($1,$2,'Synthetic fixture module',0)",[draftModule,course]);
 await db.query("insert into academy_lessons(id,module_id,course_id,title,kind,position,duration_seconds) values($1,$2,$3,'Synthetic four-second clip','video',0,4)",[lesson,draftModule,course]);
 await db.query("update academy_private.media_ingest_control set video_enabled=true,capability_hash=decode($1,'hex') where singleton",[hash]);
 await db.query("commit");enabled=true;
 const env={...process.env,NEXT_TELEMETRY_DISABLED:"1",WATCHPACK_POLLING:"1000",ACADEMY_ENABLED:"1",ACADEMY_AUTH_ENABLED:"1",ACADEMY_CATALOGUE_ENABLED:"0",ACADEMY_DEMO_ENABLED:"0",ACADEMY_SIGNUP_ENABLED:"0",ACADEMY_SUPABASE_LOCAL_TEST:"1",ACADEMY_SUPABASE_URL:s.api,ACADEMY_SUPABASE_PUBLISHABLE_KEY:s.key,ACADEMY_VIDEO_UPLOAD_ENABLED:"1",ACADEMY_RESOURCE_UPLOAD_ENABLED:"0",ACADEMY_VIDEO_DELIVERY_ENABLED:"0",ACADEMY_RESOURCE_DELIVERY_ENABLED:"0",ACADEMY_MEDIA_ORIGIN:appOrigin,ACADEMY_MUX_TEST_ASSETS:"1",ACADEMY_MUX_API_TOKEN_ID:creds.tokenId,ACADEMY_MUX_API_TOKEN_SECRET:creds.tokenSecret,ACADEMY_MUX_WEBHOOK_SECRET:randomBytes(32).toString("hex"),ACADEMY_MEDIA_ADAPTER_CAPABILITY:capability};
 // No service-role credentials or mock preload in the web process.
 for(const k of Object.keys(env))if(/^(?:ACADEMY_)?SUPABASE_(?:SECRET_KEY|SERVICE_ROLE_KEY|DB_PASSWORD|ACCESS_TOKEN|JWT_SECRET)$/.test(k)||/ACADEMY_LOCAL_MUX_|NODE_OPTIONS/.test(k))delete env[k];
 delete env.VERCEL_ENV;delete env.ACADEMY_REAL_BROWSER_TEST;delete env.ACADEMY_REAL_MUX_TEST;
 child=spawn(process.execPath,[join(s.website,"node_modules/next/dist/bin/next"),"dev","--webpack","-H","127.0.0.1","-p","3101"],{cwd:s.website,env,stdio:"ignore"});
 const stop=()=>{child?.kill("SIGTERM")};
 process.once("SIGINT",stop);process.once("SIGTERM",stop);
 for(let i=0;i<60;i++){if(child.exitCode!==null)throw Error("Isolated application preview stopped");try{if((await fetch(appOrigin,{signal:AbortSignal.timeout(2000)})).ok)break;}catch{/* startup */}await sleep(500);}
 // Genuine local Auth, real SSR session cookie in memory; no real email or browser secrets.
 const jar=new Map();
 client=createServerClient(s.api,s.key,{
   cookieOptions:{name:"sb-academy-local-"+new URL(s.api).port+"-auth-token",httpOnly:true,sameSite:"lax",secure:false},
   cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:values=>{for(const {name,value} of values){if(value)jar.set(name,value);else jar.delete(name);}}},
   global:{fetch:(input,init)=>fetch(input,{...init,redirect:"error",signal:AbortSignal.timeout(15000)})}
 });
 const link=checked(await s.service.auth.admin.generateLink({type:"magiclink",email:f.staffEmail}),"generate isolated staff OTP");
 checked(await client.auth.verifyOtp({email:f.staffEmail,token:link.properties.email_otp,type:"email"}),"authenticate isolated staff");
 async function action(action,extra={}){
   const r=await fetch(appOrigin+"/academy/admin/media",{method:"POST",headers:{origin:appOrigin,"content-type":"application/json",cookie:[...jar].map(([name,value])=>name+"="+encodeURIComponent(value)).join("; ")},body:JSON.stringify({action,course,lesson,...extra}),redirect:"error",signal:AbortSignal.timeout(60000)});
   if(!r.ok)throw Error("Isolated app media operation failed (HTTP "+r.status+")");
   return r.json();
 }
 const created=await action("video-start",{name:"synthetic.mp4",size:bytes.length});
 const grant=new URL(created.url);
 assert.ok(safeMuxUploadUrl(grant.toString()),"Refusing unexpected upload origin");
 // App requests test:true; pure parser also checks provider test flag and
 // signed-only policy before releasing the upload URL.
 const row=(await db.query("select test_asset,state,provider_upload_id is not null as bound from academy_private.video_uploads where lesson_id=$1",[lesson])).rows[0];
 assert.deepEqual(row,{test_asset:true,state:"waiting",bound:true});
 const put=await fetch(grant,{method:"PUT",body:bytes,headers:{"Content-Type":"video/mp4"},redirect:"error",signal:AbortSignal.timeout(60000)});
 assert.ok(put.ok,"Genuine Mux direct upload failed");
 console.log("PASS real Mux direct upload accepted synthetic video in test mode.");
 let status;
 for(let i=0;i<40;i++){
   status=await action("video-status");
   if(status.state==="ready")break;
   if(["blocked","failed","reserved"].includes(status.state))throw Error("Provider processing did not complete ("+status.state+")");
   await sleep(3000);
 }
 assert.ok(status?.state==="ready"&&status.test===true,"Provider did not return a ready test asset");
 const verified=(await db.query("select test_asset,state,asset_id,playback_id,duration_seconds,captions_ready from academy_private.video_uploads where lesson_id=$1",[lesson])).rows[0];
 assert.ok(verified?.test_asset&&verified.state==="ready"&&verified.duration_seconds>=1&&verified.duration_seconds<=10&&verified.playback_id,"Actual test asset must match local reservation");
 assert.equal((await db.query("select count(*)::int as n from academy_private.lesson_media where lesson_id=$1",[lesson])).rows[0].n,0,"Test asset must never be deliverable or release eligible");
 console.log("PASS genuine authoritative Mux processing and signed-only asset binding; draft remains private and test asset cannot be released.");
 // Direct actual provider streaming, test asset only. No permanent signing key is
 // created or modified by the harness. It uses the authorized test signing key.
 const now=Math.floor(Date.now()/1000);
 const signed=muxPlaybackUrl(verified.playback_id,creds.keyId,creds.privateKeyBase64,now);
 assert.ok(signed,"Could not sign genuine test playback");
 const unsigned=await fetch("https://stream.mux.com/"+verified.playback_id+".m3u8",{signal:AbortSignal.timeout(15000)});
 assert.ok(!unsigned.ok,"Unsigned playback must be denied");
 await unsigned.body?.cancel();
 const expired=muxPlaybackUrl(verified.playback_id,creds.keyId,creds.privateKeyBase64,now-700);
 assert.ok(expired);
 const expiredResult=await fetch(expired.url,{signal:AbortSignal.timeout(15000)});
 assert.ok(!expiredResult.ok,"Expired playback grant must be denied");await expiredResult.body?.cancel();
 const manifest=await fetch(signed.url,{signal:AbortSignal.timeout(15000)});
 assert.ok(manifest.ok,"Genuine signed HLS request failed");
 assert.ok((await manifest.text()).startsWith("#EXTM3U"),"Expected genuine HLS manifest");
 // FFmpeg actually fetches and decodes the test stream. The ephemeral playback
 // URL is only for this synthetic asset; suppress stdout/stderr and never log it.
 const decoded=spawnSync("ffmpeg",["-hide_banner","-loglevel","error","-i",signed.url,"-t","1","-map","0:v:0","-f","null","-"],{stdio:"ignore",timeout:45000});
 assert.equal(decoded.status,0,"Genuine HLS decode failed");
 console.log("PASS genuine Mux HLS manifest and decoded video; unsigned and expired access denied.");
 console.log("Genuine test asset retained only until Mux test expiry; no live or commercial release.");
}finally{
 if(child&&child.exitCode===null){child.kill("SIGTERM");await Promise.race([new Promise(resolve=>child.once("exit",resolve)),sleep(5000)]);}
 if(connected){
   await db.query("rollback").catch(()=>{});
   if(enabled)await db.query("update academy_private.media_ingest_control set video_enabled=false,resource_enabled=false,allow_live_video=false,capability_hash=null where capability_hash=decode($1,'hex')",[hash]);
   await db.end();
 }
 if(client)await client.auth.signOut().catch(()=>{});
 await rm(work,{recursive:true,force:true});
 console.log("Local test gate restored to disabled. No production change.");
}
