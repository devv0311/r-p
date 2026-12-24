"use client";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {validatedUploadFile} from "@/lib/academy/ingest-contract";

const descriptions:Record<string,string>={
 empty:"No upload reserved.",reserved:"Reservation created. Ask the operator to reconcile before retrying.",
 waiting:"Awaiting upload or processing. Refresh status after the transfer.",
 processing:"Video is processing.",ready:"Provider reports ready. Caption and independent rights review still required.",
 failed:"Upload or processing failed. Operator reconciliation is required.",blocked:"Provider verification failed. Replacement or review required.",
 verified:"Private object metadata verified. Independent file-safety and rights review still required.",
 pending:"File has not been verified. Check that the transfer completed."
};
type Props={course:string;lesson:string;resource?:string;enabled:boolean;initial?:string;verified?:boolean;test?:boolean;captions?:boolean};
export default function MediaUpload({course,lesson,resource,enabled,initial,verified,test,captions}:Props){
  const video=!resource,router=useRouter(),file=useRef<HTMLInputElement>(null);
  const [state,setState]=useState(initial??(verified?"verified":"empty"));
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[isTest,setIsTest]=useState(test??false),[hasCaptions,setHasCaptions]=useState(captions??false);
  async function action(action:string,extra:object={}){
    const response=await fetch("/academy/admin/media",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,course,lesson,resource,...extra}),cache:"no-store",redirect:"error"});
    const result=await response.json();
    if(!response.ok)throw Error(typeof result.error==="string"?result.error:"Media operation unavailable.");
    return result;
  }
  async function refresh(){
    setBusy(true);setMessage("");
    try{
      const result=await action(video?"video-status":"resource-verify");
      setState(result.state);if(video){setHasCaptions(result.captions===true);setIsTest(result.test===true);}
      router.refresh();
    }catch(error){setMessage(error instanceof Error?error.message:"Status unavailable.");}
    finally{setBusy(false);}
  }
  async function upload(){
    const selected=file.current?.files?.[0],details=selected?validatedUploadFile(selected.name,selected.size,video):null;
    if(!selected||!details){setMessage(video?"Choose an MP4, MOV or WebM file up to 2 GB.":"Choose the matching attachment format up to 25 MB.");return;}
    setBusy(true);setMessage("");
    try{
      const grant=await action(video?"video-start":"resource-start",{name:selected.name,size:selected.size});
      setState("waiting");setMessage("Transferring the file. Keep this page open.");
      let result:Response;
      if(video){
        result=await fetch(grant.url,{method:"PUT",body:selected,headers:{"Content-Type":details.mime},credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
      }else{
        // Signed Storage upload: no client Auth credential or service-role key.
        const body=new FormData();
        body.append("cacheControl","0");body.append("",new File([selected],selected.name,{type:grant.mime}));
        result=await fetch(grant.url,{method:"PUT",body,headers:{"x-upsert":"false"},credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
      }
      if(!result.ok)throw Error("Transfer failed. Check status before retrying.");
      setMessage("Transfer accepted. Checking provider status…");
      const latest=await action(video?"video-status":"resource-verify");
      setState(latest.state);if(video){setIsTest(latest.test===true);setHasCaptions(latest.captions===true);}
      setMessage("");router.refresh();
    }catch(error){
      if(video)setState(current=>current==="empty"?"reserved":current);
      setMessage(error instanceof Error?error.message:"Transfer unavailable.");
    }finally{setBusy(false);}
  }
  const complete=state==="verified"||verified||state==="ready";
  // Existing provider-verified records are not replaced from this form.
  if(!enabled)return <p className="ac-small">{verified?"Verified delivery.":"Media upload not enabled in this environment."}</p>;
  return <div className="ac-upload-panel">
    <p className="ac-small" role="status" aria-live="polite">{verified?"Verified delivery.":descriptions[state]??"Status unavailable."}
      {video&&state==="ready"&&<span> {hasCaptions?"Caption track detected.":"Caption track missing."}{isTest?" Test asset — not eligible for release.":""}</span>}
    </p>
    {!complete&&(!video||state==="empty")&&<div className="ac-upload-controls">
      <label className="ac-field">{video?"Choose video file":"Choose attachment"}<input ref={file} type="file" accept={video?".mp4,.mov,.webm":".pdf,.zip,.txt,.csv,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.pptx"} disabled={busy}/></label>
      <button type="button" className="ac-button ac-secondary" disabled={busy} onClick={upload}>{busy?"Working…":"Upload privately"}</button>
    </div>}
    {!verified&&<button type="button" className="ac-button ac-secondary" disabled={busy} onClick={refresh}>{video?"Refresh video status":"Verify uploaded file"}</button>}
    {message&&<p className="ac-small" role="status">{message}</p>}
  </div>;
}
