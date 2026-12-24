/** Strict body limit and shape validation for the public contact endpoint. */
const MAX_BODY_BYTES = 16_384;
export type ContactData = { name: string; company: string; email: string; message: string };
export type ContactValidation = { kind: "accepted"; data:ContactData }|{kind:"honeypot"}|{kind:"invalid";status:400|413|415|422;error:string;errors?:Record<string,string>};
const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export async function validateContactRequest(request:Request): Promise<ContactValidation> {
  if(!request.headers.get("content-type")?.toLowerCase().split(";")[0].trim().endsWith("/json"))return {kind:"invalid",status:415,error:"Expected JSON"};
  const length=request.headers.get("content-length");
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BODY_BYTES))return {kind:"invalid",status:413,error:"Request too large"};
  if(!request.body)return {kind:"invalid",status:400,error:"Invalid request"};
  const reader=request.body.getReader();let bytes=0;const chunks:Uint8Array[]=[];
  try {
    while(true){const next=await reader.read();if(next.done)break;bytes+=next.value.byteLength;if(bytes>MAX_BODY_BYTES){await reader.cancel();return {kind:"invalid",status:413,error:"Request too large"};}chunks.push(next.value);}
  }catch{return {kind:"invalid",status:400,error:"Invalid request"};}finally{reader.releaseLock()}
  let body:unknown;
  try{const all=new Uint8Array(bytes);let start=0;for(const chunk of chunks){all.set(chunk,start);start+=chunk.byteLength}body=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(all));}catch{return {kind:"invalid",status:400,error:"Invalid request"};}
  if(!body||typeof body!=="object"||Array.isArray(body))return {kind:"invalid",status:400,error:"Invalid request"};
  const b=body as Record<string,unknown>;
  if(typeof b.company_url==="string"&&b.company_url.trim()!=="")return {kind:"honeypot"};
  const limits={name:120,company:160,email:254,message:4000} as const;
  const errors:Record<string,string>={},value:Record<string,string>={};
  for(const [key,max] of Object.entries(limits)){
    const raw=b[key];
    if(raw===undefined&&key==="company"){value[key]="";continue;}
    if(typeof raw!=="string"){errors[key]="Enter valid text.";continue;}
    const v=raw.trim();value[key]=v;if(v.length>max)errors[key]=`Use at most ${max} characters.`;
  }
  if(!value.name)errors.name??="Please add your name.";
  if(!value.email||!emailPattern.test(value.email))errors.email??="Enter a valid email.";
  if(!value.message)errors.message??="Add a short message.";
  if(/[\r\n\x00]/.test(value.name??""))errors.name="Enter a valid name.";
  if(/[\r\n\x00]/.test(value.company??""))errors.company="Enter a valid company.";
  if(Object.keys(errors).length)return {kind:"invalid",status:422,error:"Check the highlighted fields.",errors};
  return {kind:"accepted",data:{name:value.name,company:value.company,email:value.email,message:value.message}};
}
