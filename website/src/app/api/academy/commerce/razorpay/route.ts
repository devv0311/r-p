import {commerceConfig,razorpayEventOrder,reconcileCheckout,readBoundedBody,COMMERCE_HEADERS} from "@/lib/academy/commerce-server";
import {parseRazorpayEvent} from "@/lib/academy/razorpay-test-contract";
import {verifyRazorpayTestSignature,sha256Hex} from "@/lib/academy/commerce-signature";
import {obj} from "@/lib/academy/commerce-contract";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(status:number)=>new Response(null,{status,headers:COMMERCE_HEADERS});
export async function POST(request:Request){
 const cfg=commerceConfig();if(!cfg||cfg.provider!=="razorpay-test")return reply(404);
 let raw:Buffer;try{raw=await readBoundedBody(request,262144);}catch{return reply(413);}
 if(!verifyRazorpayTestSignature(raw,request.headers.get("x-razorpay-signature"),cfg.webhook))return reply(401);
 const delivery=request.headers.get("x-razorpay-event-id");if(!delivery||!/^[A-Za-z0-9_-]{8,140}$/.test(delivery))return reply(400);
 let data:unknown;try{data=JSON.parse(raw.toString("utf8"));}catch{return reply(400);}
 if(!obj(data)||data.entity!=="event"||data.livemode===true)return reply(400);
 const event=parseRazorpayEvent(data);if(!event)return reply(204);
 try{
  const order=await razorpayEventOrder(cfg,event);
  if(!order)return reply(event.checkout?503:204);
  await reconcileCheckout(cfg,order,{id:"rzp_"+delivery,digest:sha256Hex(raw)});
  return reply(204);
 }catch{return reply(503);}
}
