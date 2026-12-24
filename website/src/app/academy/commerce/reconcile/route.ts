import {commerceConfig,commerceIdentity,mayReconcile,lookupCheckout,reconcileCheckout,readCommerceForm,commerceRedirect,COMMERCE_HEADERS} from "@/lib/academy/commerce-server";
import {UUID} from "@/lib/academy/input";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const cfg=commerceConfig();if(!cfg)return Response.json({error:"Commerce unavailable."},{status:404,headers:COMMERCE_HEADERS});
 let form;try{form=await readCommerceForm(request,cfg);}catch{return Response.json({error:"Forbidden request."},{status:403,headers:COMMERCE_HEADERS});}
 const id=form.get("order");if(!id||!UUID.test(id))return Response.json({error:"Invalid order."},{status:400,headers:COMMERCE_HEADERS});
 const identity=await commerceIdentity(cfg);
 if(!identity)return Response.json({error:"Order unavailable."},{status:404,headers:COMMERCE_HEADERS});
 try{if(!await mayReconcile(identity.client,id))return Response.json({error:"Order unavailable."},{status:404,headers:COMMERCE_HEADERS});}
 catch{return Response.json({error:"Order unavailable."},{status:503,headers:COMMERCE_HEADERS});}
 const path=form.get("from")==="staff"?"/academy/admin/commerce":"/academy/orders/"+id;
 try{const order=await lookupCheckout(cfg,id,null);if(!order?.checkout_id)throw Error("Pending reservation");await reconcileCheckout(cfg,order);return commerceRedirect(path+"?notice=checked");}
 catch{return commerceRedirect(path+"?notice=awaiting");}
}
