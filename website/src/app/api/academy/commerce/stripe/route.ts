import {stripePreviewWebhookConfig} from "@/lib/academy/commerce-config";
import {commerceConfig,stripeEventOrder,reconcileCheckout,readBoundedBody,COMMERCE_HEADERS} from "@/lib/academy/commerce-server";
import {parseStripeEvent} from "@/lib/academy/stripe-test-contract";
import {verifyStripeTestSignature,sha256Hex} from "@/lib/academy/commerce-signature";
import {obj} from "@/lib/academy/commerce-contract";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(status:number)=>new Response(null,{status,headers:COMMERCE_HEADERS});
export async function POST(request:Request){
 const cfg=commerceConfig() ?? stripePreviewWebhookConfig(process.env,request.url);
 if(!cfg||cfg.provider!=="stripe-test")return reply(404);
 let raw:Buffer;try{raw=await readBoundedBody(request,262144);}catch{return reply(413);}
 if(!verifyStripeTestSignature(raw,request.headers.get("stripe-signature"),cfg.webhook,Math.floor(Date.now()/1000)))return reply(401);
 let data:unknown;try{data=JSON.parse(raw.toString("utf8"));}catch{return reply(400);}
 if(!obj(data)||data.object!=="event"||data.livemode!==false||data.account)return reply(400);
 const event=parseStripeEvent(data);if(!event)return reply(204); // irrelevant verified test event
 try{
  const order=await stripeEventOrder(cfg,event);
  if(!order)return reply(event.checkout?503:204);
  await reconcileCheckout(cfg,order,{id:event.id,digest:sha256Hex(raw)});
  return reply(204);
 }catch{return reply(503);}
}
