// Node-only pure verification and provider API contract; no secrets exported.
import { createHmac, timingSafeEqual } from "node:crypto";
import { providerId, safeMuxUploadUrl } from "./ingest-contract";
type RecordValue=Record<string,unknown>;
const record=(v:unknown):RecordValue|null=>typeof v==="object"&&v!==null&&!Array.isArray(v)?v as RecordValue:null;
const validId=(v:unknown):v is string=>typeof v==="string"&&providerId.test(v);
export type UploadBinding={job:string;upload:string;test:boolean};
export type Snapshot={state:"waiting"|"processing"|"ready"|"failed"|"blocked";asset:string|null;playback:string|null;duration:number|null;captions:boolean};
const base=(state:Snapshot["state"],asset:string|null=null):Snapshot=>({state,asset,playback:null,duration:null,captions:false});
export function verifyMuxWebhook(raw:Uint8Array,header:string|null,secret:string,now:number) {
  if(!header||header.length>2048||!secret||!Number.isSafeInteger(now))return false;
  const fields=header.split(",").map(s=>s.trim());
  const ts=fields.filter(s=>s.startsWith("t="));
  if(ts.length!==1||!/^t=\d{1,12}$/.test(ts[0]))return false;
  const timestamp=ts[0].slice(2),seconds=Number(timestamp);
  if(Math.abs(now-seconds)>300)return false;
  const digest=createHmac("sha256",secret).update(timestamp+".").update(raw).digest();
  return fields.filter(s=>/^v1=[a-f0-9]{64}$/.test(s)).some(s=>timingSafeEqual(digest,Buffer.from(s.slice(3),"hex")));
}
export function muxUploadRequest(job:string,origin:string,test:boolean) {
  return {timeout:900,cors_origin:origin,test,new_asset_settings:{test,playback_policies:["signed"],video_quality:"basic",passthrough:job}};
}
export function parseMuxCreated(value:unknown,job:string,test:boolean) {
  const data=record(value),settings=record(data?.new_asset_settings);
  if(!data||!validId(data.id)||data.status!=="waiting"||(data.test===true)!==test||settings?.passthrough!==job||!Array.isArray(settings.playback_policies)||settings.playback_policies.length!==1||settings.playback_policies[0]!=="signed")return null;
  const url=safeMuxUploadUrl(data.url);
  return url?{upload:data.id,url}:null;
}
export function muxUploadState(value:unknown,binding:UploadBinding):{snapshot:Snapshot;assetId?:string}|null {
  const data=record(value),settings=record(data?.new_asset_settings);
  if(!data||data.id!==binding.upload||settings?.passthrough!==binding.job||(data.test===true)!==binding.test||!Array.isArray(settings.playback_policies)||settings.playback_policies.length!==1||settings.playback_policies[0]!=="signed")return null;
  if(data.status==="waiting")return {snapshot:base("waiting")};
  if(["errored","cancelled","timed_out"].includes(String(data.status)))return {snapshot:base("failed")};
  if(data.status==="asset_created"&&validId(data.asset_id))return {snapshot:base("processing",data.asset_id),assetId:data.asset_id};
  return null;
}
export function muxAssetState(value:unknown,binding:UploadBinding,assetId:string):Snapshot|null {
  const data=record(value);
  if(!data||data.id!==assetId||data.upload_id!==binding.upload||data.passthrough!==binding.job||(data.test===true)!==binding.test)return null;
  if(data.status==="errored")return base("failed",assetId);
  if(data.status==="preparing")return base("processing",assetId);
  if(data.status!=="ready")return null;
  const duration=typeof data.duration==="number"?Math.ceil(data.duration):0;
  const ids=Array.isArray(data.playback_ids)?data.playback_ids.map(record):[];
  if(ids.length!==1||ids[0]?.policy!=="signed"||!validId(ids[0]?.id)||!Number.isSafeInteger(duration)||duration<1||duration>86400)
    return base("blocked",assetId);
  // Ready provider text track is necessary, not proof of caption quality.
  const captions=Array.isArray(data.tracks)&&data.tracks.some(t=>{
    const track=record(t);
    return track?.type==="text"&&track.status==="ready"&&["subtitles","captions"].includes(String(track.text_type))&&typeof track.language_code==="string"&&track.language_code.length>0;
  });
  return {state:"ready",asset:assetId,playback:ids[0].id,duration,captions};
}
export function muxWebhookUploadId(value:unknown) {
  const event=record(value),data=record(event?.data);
  if(!event||!data||typeof event.type!=="string")return null;
  if(["video.upload.asset_created","video.upload.errored","video.upload.cancelled","video.upload.timed_out"].includes(event.type)&&validId(data.id))return data.id;
  if(["video.asset.created","video.asset.ready","video.asset.errored","video.asset.track.ready","video.asset.track.errored","video.asset.track.deleted","video.asset.deleted"].includes(event.type)&&validId(data.upload_id))return data.upload_id;
  return null;
}

export function muxWebhookAssetId(value:unknown) {
  const event=record(value),data=record(event?.data),object=record(event?.object);
  if(!event||typeof event.type!=="string"||!["video.asset.created","video.asset.ready","video.asset.errored","video.asset.track.ready","video.asset.track.errored","video.asset.track.deleted","video.asset.deleted"].includes(event.type))return null;
  if(object?.type==="asset"&&validId(object.id))return object.id;
  return validId(data?.asset_id)?data.asset_id:null;
}
