// Shared pure contract: no credentials or server-only imports.
export const providerId = /^[A-Za-z0-9_-]{8,128}$/;
export const RESOURCE_LIMIT = 25 * 1024 * 1024;
export const VIDEO_LIMIT = 2 * 1024 * 1024 * 1024;
export const resourceMime: Record<string,string> = {
  pdf:"application/pdf",zip:"application/zip",txt:"text/plain",csv:"text/csv",
  png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp",
  docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation"
};
export const videoMime: Record<string,string> = {mp4:"video/mp4",mov:"video/quicktime",webm:"video/webm"};
export function validatedUploadFile(name:unknown,size:unknown,video:boolean) {
  if(typeof name!=="string"||name.length>255||typeof size!=="number"||!Number.isSafeInteger(size)||size<1||size>(video?VIDEO_LIMIT:RESOURCE_LIMIT))return null;
  const ext=name.split(".").pop()?.toLowerCase()??"";
  const mime=(video?videoMime:resourceMime)[ext];
  return typeof mime==="string"?{ext,mime}:null;
}
// Mux moved direct uploads from GCS to its own subdomains (June 2025).
// Allow only direct-uploads hostnames, not arbitrary mux.com subdomains.
export function safeMuxUploadUrl(raw:unknown) {
  if(typeof raw!=="string"||raw.length>16384)return null;
  try{
    const url=new URL(raw);
    if(url.protocol!=="https:"||url.port||url.username||url.password||url.hash||!url.search||
       !(url.hostname==="storage.googleapis.com"||url.hostname.endsWith(".storage.googleapis.com")||
         /^direct-uploads(?:-[a-z0-9]+)*[.]mux[.]com$/.test(url.hostname)))return null;
    return url.toString();
  }catch{return null;}
}
export function safeResourceUploadUrl(raw:unknown,origin:string,key:string) {
  if(typeof raw!=="string"||raw.length>16384)return null;
  try{
    const url=new URL(raw);
    return url.origin===origin&&!url.username&&!url.password&&!url.hash&&
      url.pathname==="/storage/v1/object/upload/sign/academy-resources/"+key&&
      url.searchParams.getAll("token").length===1&&url.searchParams.get("token")&&
      [...url.searchParams.keys()].every(k=>k==="token")?url.toString():null;
  }catch{return null;}
}
