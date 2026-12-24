import {commerceConfig,commerceIdentity,requestSandboxRefund,readCommerceForm,commerceRedirect,COMMERCE_HEADERS} from "@/lib/academy/commerce-server";
import {UUID} from "@/lib/academy/input";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const cfg=commerceConfig();if(!cfg)return Response.json({error:"Commerce unavailable."},{status:404,headers:COMMERCE_HEADERS});
 let form;try{form=await readCommerceForm(request,cfg);}catch{return Response.json({error:"Forbidden request."},{status:403,headers:COMMERCE_HEADERS});}
 const order=form.get("order"),id=form.get("request");
 if(!order||!id||!UUID.test(order)||!UUID.test(id)||form.get("confirm")!=="synthetic-only")return Response.json({error:"Confirmation required."},{status:400,headers:COMMERCE_HEADERS});
 const identity=await commerceIdentity(cfg);if(!identity)return Response.json({error:"Refund unavailable."},{status:404,headers:COMMERCE_HEADERS});
 const role=await identity.client.rpc("academy_staff_commerce_status");
 if(role.error||role.data?.can_refund!==true)return Response.json({error:"Refund unavailable."},{status:404,headers:COMMERCE_HEADERS});
 try{await requestSandboxRefund(cfg,identity.client,order,id);return commerceRedirect("/academy/admin/commerce?notice=checked");}
 catch{return commerceRedirect("/academy/admin/commerce?notice=awaiting");}
}
