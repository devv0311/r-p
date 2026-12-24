import {test} from "node:test";
import assert from "node:assert/strict";
import {createHmac,randomUUID} from "node:crypto";
// TS imports in this module are extensionless for Next. Use the same installed
// TypeScript compiler transpilation as the test suite's local contract loader.
import ts from "typescript";
import {readFile} from "node:fs/promises";
const contract=await readFile(new URL("../src/lib/academy/ingest-contract.ts",import.meta.url),"utf8");
const compile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const uri=s=>"data:text/javascript;base64,"+Buffer.from(s).toString("base64");
const contractUri=uri(compile(contract));
const {validatedUploadFile,safeMuxUploadUrl,safeResourceUploadUrl}=await import(contractUri);
const mux=await import(uri(compile(await readFile(new URL("../src/lib/academy/mux-ingest.ts",import.meta.url),"utf8")).replace('"./ingest-contract"',JSON.stringify(contractUri))));
const {verifyMuxWebhook,muxUploadRequest,parseMuxCreated,muxUploadState,muxAssetState,muxWebhookUploadId}=mux;
const job=randomUUID(),upload="syntheticUpload001",asset="syntheticAsset001",playback="syntheticSigned001",binding={job,upload,test:true};
const u={id:upload,status:"waiting",test:true,new_asset_settings:{passthrough:job,playback_policies:["signed"]},url:"https://storage.googleapis.com/mux-upload/test-video?signature=opaque"};
const a={id:asset,upload_id:upload,test:true,passthrough:job,status:"ready",duration:100.2,playback_ids:[{id:playback,policy:"signed"}],tracks:[{type:"text",text_type:"subtitles",status:"ready",language_code:"en"}]};
test("Mux direct upload request is signed-only, exact CORS and test-by-default contract",()=>{
 assert.deepEqual(muxUploadRequest(job,"https://isolated.example",true),{timeout:900,cors_origin:"https://isolated.example",test:true,new_asset_settings:{test:true,playback_policies:["signed"],video_quality:"basic",passthrough:job}});
 assert.ok(parseMuxCreated(u,job,true));assert.equal(parseMuxCreated({...u,new_asset_settings:{passthrough:job,playback_policies:["public"]}},job,true),null);assert.equal(parseMuxCreated(u,job,false),null);
 assert.equal(parseMuxCreated({...u,new_asset_settings:{passthrough:randomUUID()}},job,true),null);
 assert.equal(safeMuxUploadUrl("https://storage.googleapis.com.evil.example/file?sig=x"),null);
 assert.equal(safeMuxUploadUrl("https://user@storage.googleapis.com/file?sig=x"),null);
 assert.equal(safeMuxUploadUrl("https://storage.googleapis.com/file"),null);
 assert.ok(safeMuxUploadUrl("https://direct-uploads-oci-us-ashburn-1-vop1.mux.com/upload?token=opaque"));
 assert.ok(parseMuxCreated({...u,url:"https://direct-uploads-oci-us-ashburn-1-vop1.mux.com/upload?token=opaque"},job,true));
 assert.equal(safeMuxUploadUrl("https://direct-uploads-oci-us-ashburn-1-vop1.mux.com.attacker.example/upload?token=opaque"),null);
 assert.equal(safeMuxUploadUrl("https://unrelated.mux.com/upload?token=opaque"),null);
 assert.equal(safeMuxUploadUrl("https://direct-uploads-oci.mux.com:8443/upload?token=opaque"),null);
});
test("authoritative upload and asset linkage, caption result and playback policy validation",()=>{
 assert.equal(muxUploadState(u,binding).snapshot.state,"waiting");
 assert.equal(muxUploadState({...u,status:"asset_created",asset_id:asset},binding).assetId,asset);
 assert.equal(muxUploadState({...u,status:"timed_out"},binding).snapshot.state,"failed");
 assert.equal(muxUploadState({...u,id:"unrelatedUpload"},binding),null);
 assert.deepEqual(muxAssetState(a,binding,asset),{state:"ready",asset,playback,duration:101,captions:true});
 assert.equal(muxAssetState({...a,tracks:[]},binding,asset).captions,false);
 assert.equal(muxAssetState({...a,playback_ids:[...a.playback_ids,{id:"publicPlayback",policy:"public"}]},binding,asset).state,"blocked");
 assert.equal(muxAssetState({...a,upload_id:"unrelatedUpload"},binding,asset),null);
 assert.equal(muxAssetState({...a,test:false},binding,asset),null);
 assert.equal(muxAssetState({...a,status:"preparing"},binding,asset).state,"processing");
});
test("webhook HMAC authenticates exact raw bytes and a bounded timestamp",()=>{
 const secret="synthetic-webhook-key",now=1800000000,raw=Buffer.from(JSON.stringify({type:"video.asset.ready",data:{upload_id:upload}}));
 const sig=createHmac("sha256",secret).update(now+".").update(raw).digest("hex"),header="t="+now+",v1="+sig;
 assert.equal(verifyMuxWebhook(raw,header,secret,now),true);
 assert.equal(verifyMuxWebhook(Buffer.concat([raw,Buffer.from(" ")]),header,secret,now),false);
 assert.equal(verifyMuxWebhook(raw,header,secret,now+301),false);
 assert.equal(verifyMuxWebhook(raw,header+",t="+now,secret,now),false);
 assert.equal(verifyMuxWebhook(raw,header,"wrong",now),false);
 assert.equal(muxWebhookUploadId(JSON.parse(raw)),upload);
 assert.equal(muxWebhookUploadId({type:"video.upload.asset_created",data:{id:upload}}),upload);
 assert.equal(muxWebhookUploadId({type:"unrelated",data:{upload_id:upload}}),null);
});
test("resource link exact origin and path; upload format and size allowlist",()=>{
 const origin="https://isolated.supabase.co",key="course/lesson/file.pdf",url=origin+"/storage/v1/object/upload/sign/academy-resources/"+key+"?token=opaque";
 assert.equal(safeResourceUploadUrl(url,origin,key),url);
 assert.equal(safeResourceUploadUrl(url.replace(origin,"https://evil.example"),origin,key),null);
 assert.equal(safeResourceUploadUrl(url+"&token=invalid",origin,key),null);
 assert.equal(safeResourceUploadUrl(url.replace("file.pdf","other.pdf"),origin,key),null);
 assert.equal(validatedUploadFile("slide.pdf",123,false).mime,"application/pdf");
 assert.equal(validatedUploadFile("script.html",123,false),null);
 assert.equal(validatedUploadFile("movie.mp4",3*1024**3,true),null);
 assert.equal(validatedUploadFile("slide.pdf",26*1024**2,false),null);
});
