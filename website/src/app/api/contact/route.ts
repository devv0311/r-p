import { sendContactEmail } from "@/lib/email";
import { validateContactRequest } from "@/lib/contact-validation";

export async function POST(request: Request) {
  const result=await validateContactRequest(request);
  if(result.kind==="honeypot")return Response.json({ok:true});
  if(result.kind==="invalid")return Response.json({ok:false,error:result.error,...(result.errors?{errors:result.errors}:{})},{status:result.status});
  const delivery=await sendContactEmail(result.data);
  if(!delivery.ok)return Response.json({ok:false,error:"Something went wrong. Please email directly."},{status:delivery.error==="not_configured"?503:502});
  return Response.json({ok:true});
}
