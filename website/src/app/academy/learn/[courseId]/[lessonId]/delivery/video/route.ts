import { authorizeDelivery, PRIVATE_DELIVERY_HEADERS } from "@/lib/academy/delivery";
import { muxPlaybackUrl } from "@/lib/academy/media-signing";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(_: Request,{params}:{params:Promise<{courseId:string;lessonId:string}>}) {
  const {courseId,lessonId}=await params;
  const allowed=await authorizeDelivery(courseId,lessonId,"video",null);
  if(!allowed||allowed.target.provider!=="mux"||typeof allowed.target.playback_id!=="string")return Response.json({error:"Video unavailable"},{status:404,headers:PRIVATE_DELIVERY_HEADERS});
  const signed=muxPlaybackUrl(allowed.target.playback_id,allowed.cfg.keyId??"",allowed.cfg.privateKey??"",Math.floor(Date.now()/1000));
  if(!signed)return Response.json({error:"Video unavailable"},{status:503,headers:PRIVATE_DELIVERY_HEADERS});
  return Response.json(signed,{headers:PRIVATE_DELIVERY_HEADERS});
}
