import "server-only";
import {createClient} from "@supabase/supabase-js";
import {academyAuthConfig} from "./auth-config";
import {academyAuthClient} from "./auth-server";
import {UUID} from "./input";
import {providerId} from "./ingest-contract";
import {muxUploadRequest,parseMuxCreated,muxUploadState,muxAssetState,type Snapshot,type UploadBinding} from "./mux-ingest";

export function ingestConfig(){
  const auth=academyAuthConfig(),origin=process.env.ACADEMY_MEDIA_ORIGIN?.trim()??"";
  let validOrigin=false;
  try{
    const url=new URL(origin);
    validOrigin=url.origin===origin&&!url.username&&!url.password&&(url.protocol==="https:"||
      Boolean(auth?.localTest&&url.protocol==="http:"&&url.hostname==="127.0.0.1"&&url.port));
  }catch{/* invalid */}
  const capability=process.env.ACADEMY_MEDIA_ADAPTER_CAPABILITY?.trim()??"";
  const id=process.env.ACADEMY_MUX_API_TOKEN_ID?.trim()??"",secret=process.env.ACADEMY_MUX_API_TOKEN_SECRET?.trim()??"";
  const webhook=process.env.ACADEMY_MUX_WEBHOOK_SECRET?.trim()??"";
  const ready=Boolean(auth&&validOrigin);
  return {auth,origin,capability,id,secret,webhook,test:process.env.ACADEMY_MUX_TEST_ASSETS!=="0",
    video:ready&&process.env.ACADEMY_VIDEO_UPLOAD_ENABLED==="1"&&/^[0-9a-f]{64}$/.test(capability)&&Boolean(id&&secret&&webhook),
    resource:ready&&process.env.ACADEMY_RESOURCE_UPLOAD_ENABLED==="1"};
}
type Config=ReturnType<typeof ingestConfig>;
export async function ingestStaff() {
  const client=await academyAuthClient();
  const identity=await client.auth.getUser();
  if(identity.error||!identity.data.user)return null;
  const staff=await client.rpc("academy_is_staff");
  return !staff.error&&staff.data===true?client:null;
}
export function adapterClient(cfg:Config) {
  if(!cfg.auth||!cfg.video)throw Error("Ingest unavailable");
  return createClient(cfg.auth.url,cfg.auth.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)})}});
}
async function muxRequest(cfg:Config,path:string,body?:object) {
  const response=await fetch("https://api.mux.com/video/v1/"+path,{
    method:body?"POST":"GET",headers:{Authorization:"Basic "+Buffer.from(cfg.id+":"+cfg.secret).toString("base64"),"Content-Type":"application/json"},
    ...(body?{body:JSON.stringify(body)}:{}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)
  });
  if(response.status===404&&!body)return null;
  if(!response.ok)throw Error("Provider unavailable");
  const result=await response.json();
  return result?.data??null;
}
export async function createMuxUpload(cfg:Config,job:string){
  if(!UUID.test(job))throw Error("Invalid job");
  const data=parseMuxCreated(await muxRequest(cfg,"uploads",muxUploadRequest(job,cfg.origin,cfg.test)),job,cfg.test);
  if(!data)throw Error("Provider response unavailable");
  const bound=await adapterClient(cfg).rpc("academy_media_bind_upload",{p_capability:cfg.capability,p_job:job,p_upload:data.upload});
  if(bound.error||bound.data!==true)throw Error("Upload requires reconciliation");
  return data.url;
}
export async function lookupMuxBinding(cfg:Config,job:string|null,upload:string|null,asset:string|null=null):Promise<UploadBinding|null>{
  const result=await adapterClient(cfg).rpc("academy_media_lookup",{p_capability:cfg.capability,p_job:job,p_upload:upload,p_asset:asset});
  if(result.error)throw Error("Provider binding lookup unavailable");
  const row=result.data;
  if(row===null)return null;
  if(!row||!UUID.test(row.job)||!providerId.test(row.upload)||typeof row.test!=="boolean")throw Error("Invalid binding");
  return {job:row.job,upload:row.upload,test:row.test};
}
export async function refreshMuxUpload(cfg:Config,binding:UploadBinding){
  const value=await muxRequest(cfg,"uploads/"+binding.upload);
  const status=muxUploadState(value,binding);
  const blocked=(asset:string|null):Snapshot=>({state:"blocked",asset,playback:null,duration:null,captions:false});
  let snapshot=status?.snapshot??blocked(null);
  if(status?.assetId){
    const asset=await muxRequest(cfg,"assets/"+status.assetId);
    snapshot=muxAssetState(asset,binding,status.assetId)??blocked(status.assetId);
  }
  const result=await adapterClient(cfg).rpc("academy_media_record_snapshot",{
    p_capability:cfg.capability,p_job:binding.job,p_upload:binding.upload,p_test:binding.test,
    p_state:snapshot.state,p_asset:snapshot.asset,p_playback:snapshot.playback,p_duration:snapshot.duration,p_captions:snapshot.captions
  });
  if(result.error||typeof result.data!=="string")throw Error("Media state could not be saved");
  return result.data;
}
export async function boundedBody(request:Request,limit:number){
  const reader=request.body?.getReader();
  if(!reader)throw Error("Missing body");
  let size=0;const values:Uint8Array[]=[];
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit){await reader.cancel();throw Error("Oversized request");}
      values.push(value);
    }
  }finally{reader.releaseLock();}
  const output=new Uint8Array(size);let offset=0;
  for(const v of values){output.set(v,offset);offset+=v.byteLength;}
  return output;
}
