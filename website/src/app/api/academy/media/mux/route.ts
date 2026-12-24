import {ingestConfig,lookupMuxBinding,refreshMuxUpload,boundedBody} from "@/lib/academy/media-ingest-server";
import {verifyMuxWebhook,muxWebhookUploadId,muxWebhookAssetId} from "@/lib/academy/mux-ingest";
import {PRIVATE_DELIVERY_HEADERS} from "@/lib/academy/delivery";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(status:number)=>new Response(null,{status,headers:PRIVATE_DELIVERY_HEADERS});
export async function POST(request:Request){
  const cfg=ingestConfig();
  if(!cfg.video)return reply(404);
  let raw:Uint8Array;
  try{raw=await boundedBody(request,131072);}catch{return reply(413);}
  if(!verifyMuxWebhook(raw,request.headers.get("mux-signature"),cfg.webhook,Math.floor(Date.now()/1000)))return reply(401);
  let payload:unknown;
  try{payload=JSON.parse(new TextDecoder().decode(raw));}catch{return reply(400);}
  const upload=muxWebhookUploadId(payload);
  const asset=upload?null:muxWebhookAssetId(payload);
  if(!upload&&!asset)return reply(204);
  try{
    const binding=await lookupMuxBinding(cfg,null,upload,asset);
    if(!binding)return reply(204);
    await refreshMuxUpload(cfg,binding);
    // Duplicate deliveries fetch the current provider state and are idempotent.
    return reply(204);
  }catch{return reply(503);}
}
