import {commerceConfig,commerceIdentity,beginCheckout,readCommerceForm,commerceRedirect,COMMERCE_HEADERS} from "@/lib/academy/commerce-server";
import {UUID} from "@/lib/academy/input";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const cfg=commerceConfig();if(!cfg)return Response.json({error:"Checkout unavailable."},{status:404,headers:COMMERCE_HEADERS});
 let form;try{form=await readCommerceForm(request,cfg);}catch{return Response.json({error:"Forbidden request."},{status:403,headers:COMMERCE_HEADERS});}
 const course=form.get("course"),price=form.get("price");
 if(!course||!price||!UUID.test(course)||!UUID.test(price))return Response.json({error:"Invalid selection."},{status:400,headers:COMMERCE_HEADERS});
 const identity=await commerceIdentity(cfg);if(!identity)return commerceRedirect("/academy/sign-in?next="+encodeURIComponent("/academy/checkout/"+course));
 try{
  const result=await beginCheckout(cfg,identity.client,course,price);
  return commerceRedirect(result.url??"/academy/orders/"+result.orderId+"?notice=awaiting");
 }catch{return commerceRedirect("/academy/checkout/"+course+"?notice=unavailable");}
}
