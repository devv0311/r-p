import "server-only";
import { academyAuthClient } from "./auth-server";
import { academyAuthConfig } from "./auth-config";
import { UUID } from "./input";

export function deliveryConfig() {
  const auth=academyAuthConfig();
  const keyId=process.env.ACADEMY_MUX_SIGNING_KEY_ID?.trim();
  const privateKey=process.env.ACADEMY_MUX_SIGNING_PRIVATE_KEY_BASE64?.trim();
  return {
    video:Boolean(auth && process.env.ACADEMY_VIDEO_DELIVERY_ENABLED==="1" && keyId && privateKey),
    resources:Boolean(auth && process.env.ACADEMY_RESOURCE_DELIVERY_ENABLED==="1"),
    keyId,privateKey,providerOrigin:auth?.url
  };
}
export type DeliverySummary = {video_ready:boolean;resources:{id:string;title:string}[]};
export function parseDeliverySummary(value: unknown): DeliverySummary | null {
  if(typeof value!=="object"||value===null)return null;
  const row=value as Record<string,unknown>;
  if(typeof row.video_ready!=="boolean"||!Array.isArray(row.resources)||row.resources.length>1000)return null;
  const resources:DeliverySummary["resources"]=[];
  for(const resource of row.resources){
    if(typeof resource!=="object"||resource===null||typeof resource.id!=="string"||!UUID.test(resource.id)||typeof resource.title!=="string"||resource.title.length>180)return null;
    resources.push({id:resource.id,title:resource.title});
  }
  return {video_ready:row.video_ready,resources};
}
export async function authorizeDelivery(courseId:string,lessonId:string,kind:"video"|"resource",resourceId:string|null) {
  const cfg=deliveryConfig();
  if(!UUID.test(courseId)||!UUID.test(lessonId)||(resourceId!==null&&!UUID.test(resourceId))||
    (kind==="video"?!cfg.video:!cfg.resources))return null;
  const client=await academyAuthClient();
  const {data:identity,error:authError}=await client.auth.getUser();
  if(authError||!identity.user)return null;
  const {data,error}=await client.rpc("academy_lesson_delivery_target",{p_course_id:courseId,p_lesson_id:lessonId,p_kind:kind,p_resource_id:resourceId});
  if(error||typeof data!=="object"||data===null)return null;
  return {client,target:data as Record<string,unknown>,cfg};
}
export const PRIVATE_DELIVERY_HEADERS={"Cache-Control":"private, no-store, max-age=0","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
