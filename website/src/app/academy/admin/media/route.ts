import {ingestConfig,ingestStaff,createMuxUpload,lookupMuxBinding,refreshMuxUpload,boundedBody} from "@/lib/academy/media-ingest-server";
import {validatedUploadFile,safeResourceUploadUrl} from "@/lib/academy/ingest-contract";
import {PRIVATE_DELIVERY_HEADERS} from "@/lib/academy/delivery";
import {UUID} from "@/lib/academy/input";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:object,status=200)=>Response.json(data,{status,headers:PRIVATE_DELIVERY_HEADERS});
const id=(v:unknown):v is string=>typeof v==="string"&&UUID.test(v);

export async function POST(request:Request){
  const cfg=ingestConfig();
  if(!cfg.video&&!cfg.resource)return reply({error:"Media upload unavailable."},404);
  if(request.headers.get("origin")!==cfg.origin||!request.headers.get("content-type")?.startsWith("application/json"))
    return reply({error:"Request denied."},403);
  let input;
  try{ input=JSON.parse(new TextDecoder().decode(await boundedBody(request,4096))); }catch{return reply({error:"Invalid request."},400);}
  if(!input||!id(input.course)||!id(input.lesson)||!["video-start","video-status","resource-start","resource-verify"].includes(input.action))
    return reply({error:"Invalid request."},400);
  const video=input.action.startsWith("video-");
  if(video?!cfg.video:!cfg.resource)return reply({error:"Media upload unavailable."},404);
  const client=await ingestStaff();
  if(!client)return reply({error:"Media upload unavailable."},404);
  try{
    if(input.action==="video-start"){
      if(!validatedUploadFile(input.name,input.size,true))return reply({error:"Select an MP4, MOV or WebM file up to 2 GB."},400);
      const r=await client.rpc("academy_staff_reserve_video_upload",{p_course:input.course,p_lesson:input.lesson,p_test:cfg.test,p_capability:cfg.capability});
      if(r.error||!id(r.data))return reply({error:"Upload not reserved. Check configuration or existing upload."},409);
      const url=await createMuxUpload(cfg,r.data);
      return reply({url,state:"waiting"});
    }
    if(input.action==="video-status"){
      const r=await client.rpc("academy_staff_video_upload_status",{p_course:input.course,p_lesson:input.lesson});
      if(r.error)return reply({error:"Upload unavailable."},404);
      if(!r.data)return reply({state:"empty"});
      if(!id(r.data.job)||!r.data.bound)return reply({state:"reserved"});
      const binding=await lookupMuxBinding(cfg,r.data.job,null);
      if(!binding)return reply({error:"Upload binding unavailable."},409);
      await refreshMuxUpload(cfg,binding);
      const latest=await client.rpc("academy_staff_video_upload_status",{p_course:input.course,p_lesson:input.lesson});
      if(latest.error||!latest.data)return reply({error:"Upload status unavailable."},503);
      return reply({state:latest.data.state,captions:latest.data.captions===true,test:latest.data.test===true});
    }
    if(!id(input.resource))return reply({error:"Invalid attachment."},400);
    if(input.action==="resource-start"){
      const file=validatedUploadFile(input.name,input.size,false);
      if(!file)return reply({error:"Select the reserved file format, up to 25 MB."},400);
      const r=await client.rpc("academy_staff_reserve_resource_upload",{p_course:input.course,p_lesson:input.lesson,p_resource:input.resource});
      const key=input.course+"/"+input.lesson+"/"+input.resource+"."+file.ext;
      if(r.error||r.data!==key)return reply({error:"Attachment unavailable or file format does not match."},409);
      const grant=await client.storage.from("academy-resources").createSignedUploadUrl(key,{upsert:false});
      const url=grant.error?null:safeResourceUploadUrl(grant.data?.signedUrl,cfg.auth?.url??"",key);
      return url?reply({url,state:"waiting",mime:file.mime}):reply({error:"Private Storage unavailable."},503);
    }
    const r=await client.rpc("academy_staff_verify_resource_upload",{p_course:input.course,p_lesson:input.lesson,p_resource:input.resource});
    if(r.error)return reply({error:"Storage verification unavailable."},503);
    return reply({state:r.data===true?"verified":"pending"});
  }catch{return reply({error:"Provider operation unavailable. Refresh status before attempting another upload."},503);}
}
