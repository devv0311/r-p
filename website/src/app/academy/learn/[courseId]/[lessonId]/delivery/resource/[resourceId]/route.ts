import { authorizeDelivery, PRIVATE_DELIVERY_HEADERS } from "@/lib/academy/delivery";
import { safeResourceSignedUrl, RESOURCE_TOKEN_TTL } from "@/lib/academy/media-signing";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(_:Request,{params}:{params:Promise<{courseId:string;lessonId:string;resourceId:string}>}) {
  const {courseId,lessonId,resourceId}=await params;
  const allowed=await authorizeDelivery(courseId,lessonId,"resource",resourceId);
  if(!allowed||allowed.target.provider!=="supabase-storage"||typeof allowed.target.object_key!=="string")return Response.json({error:"Resource unavailable"},{status:404,headers:PRIVATE_DELIVERY_HEADERS});
  const expectedPrefix=`${courseId}/${lessonId}/${resourceId}.`;
  if(!allowed.target.object_key.startsWith(expectedPrefix))return Response.json({error:"Resource unavailable"},{status:404,headers:PRIVATE_DELIVERY_HEADERS});
  // User-scoped SDK: Storage RLS independently checks entitlement and rights.
  const {data,error}=await allowed.client.storage.from("academy-resources").createSignedUrl(allowed.target.object_key,RESOURCE_TOKEN_TTL,{download:true});
  const url=error?null:safeResourceSignedUrl(data?.signedUrl,allowed.cfg.providerOrigin??"",allowed.target.object_key);
  if(!url)return Response.json({error:"Resource unavailable"},{status:503,headers:PRIVATE_DELIVERY_HEADERS});
  return new Response(null,{status:303,headers:{...PRIVATE_DELIVERY_HEADERS,Location:url}});
}
