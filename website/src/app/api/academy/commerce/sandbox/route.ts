import {commerceConfig,lookupCheckout,reconcileCheckout,readBoundedBody,COMMERCE_HEADERS} from "@/lib/academy/commerce-server";
import {parseSandboxEvent} from "@/lib/academy/commerce-contract";
import {verifySandboxSignature,sha256Hex} from "@/lib/academy/commerce-signature";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(status:number)=>new Response(null,{status,headers:COMMERCE_HEADERS});
export async function POST(request:Request){
 const cfg=commerceConfig();if(!cfg||cfg.provider!=="local-sandbox")return reply(404);
 let raw:Buffer;try{raw=await readBoundedBody(request,65536);}catch{return reply(413);}
 if(!verifySandboxSignature(raw,request.headers.get("sandbox-signature"),cfg.webhook,Math.floor(Date.now()/1000)))return reply(401);
 let event;
 try{event=parseSandboxEvent(JSON.parse(raw.toString("utf8")));}catch{return reply(400);}
 if(!event)return reply(400);
 try{
  const order=await lookupCheckout(cfg,null,event.checkout_id);
  if(!order)return reply(503); // callback may arrive before durable binding
  // Never trust payment status/amount from event JSON. Fetch current gateway state.
  await reconcileCheckout(cfg,order,{id:event.id,digest:sha256Hex(raw)});
  return reply(204);
 }catch{return reply(503);}
}
