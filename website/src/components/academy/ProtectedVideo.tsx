"use client";

import { useEffect, useRef, useState } from "react";
import type HlsType from "hls.js";
import { saveVideoProgress } from "@/app/academy/learn/[courseId]/[lessonId]/actions";

type Props={courseId:string;lessonId:string;title:string;duration:number;initialPosition:number;completed:boolean};
function payload(value:unknown):{url:string;expiresAt:number}|null {
  if(typeof value!=="object"||value===null)return null;
  const row=value as Record<string,unknown>;
  if(typeof row.url!=="string"||typeof row.expiresAt!=="number"||!Number.isSafeInteger(row.expiresAt))return null;
  try{
    const u=new URL(row.url);
    if(u.origin!=="https://stream.mux.com"||!/^\/[A-Za-z0-9_-]{8,128}[.]m3u8$/.test(u.pathname)||
      u.username||u.password||u.hash||!u.searchParams.get("token"))return null;
    return {url:row.url,expiresAt:row.expiresAt};
  }catch{return null;}
}
export function ProtectedVideo({courseId,lessonId,title,duration,initialPosition,completed}:Props){
  const videoRef=useRef<HTMLVideoElement>(null);
  const lastSaved=useRef(initialPosition);
  const saveQueue=useRef<Promise<void>>(Promise.resolve());
  const [active,setActive]=useState(false);
  const [status,setStatus]=useState<"idle"|"loading"|"ready"|"error">("idle");
  const [progressMessage,setProgressMessage]=useState(completed?"Completed":"Progress saves during playback.");
  useEffect(()=>{
    if(!active)return;
    const video=videoRef.current;
    if(!video)return;
    let disposed=false,hls:HlsType|null=null,timer:ReturnType<typeof setTimeout>|undefined;
    let abort:AbortController|undefined;
    let detachMetadata:(()=>void)|undefined;
    let requestNumber=0;
    function clearPlayer(){
      if(timer)clearTimeout(timer);
      abort?.abort();
      detachMetadata?.();
      hls?.destroy();hls=null;
      video?.pause();
      video?.removeAttribute("src");video?.load();
    }
    function unavailable(){
      if(disposed)return;
      clearPlayer();
      setStatus("error");
      setActive(false);
    }
    async function load(){
      if(disposed||!video)return;
      const thisRequest=++requestNumber;
      const position=Math.max(0,Math.min(duration,video.readyState>0?video.currentTime:lastSaved.current));
      const playing=!video.paused&&!video.ended;
      abort?.abort();
      abort=new AbortController();
      try {
        const res=await fetch(`/academy/learn/${courseId}/${lessonId}/delivery/video`,{
          cache:"no-store",credentials:"same-origin",redirect:"error",referrerPolicy:"no-referrer",signal:abort.signal
        });
        const signed=res.ok?payload(await res.json()):null;
        if(disposed||requestNumber!==thisRequest)return;
        if(!signed||signed.expiresAt*1000<=Date.now()+30000){unavailable();return;}
        const restore=()=>{
          if(disposed||!video)return;
          if(position>0 && Number.isFinite(video.duration))video.currentTime=Math.min(position,Math.max(0,video.duration-0.25));
          setStatus("ready");
          if(playing)void video.play().catch(()=>{});
        };
        if(video.canPlayType("application/vnd.apple.mpegurl")){
          detachMetadata?.();
          video.addEventListener("loadedmetadata",restore,{once:true});
          detachMetadata=()=>video.removeEventListener("loadedmetadata",restore);
          video.src=signed.url;
          video.load();
        }else{
          const {default:Hls}=await import("hls.js");
          if(disposed||requestNumber!==thisRequest)return;
          if(!Hls.isSupported()){unavailable();return;}
          hls?.destroy();
          hls=new Hls({enableWorker:true,startPosition:position});
          hls.on(Hls.Events.ERROR,(_event,data)=>{if(data.fatal)unavailable();});
          detachMetadata?.();
          video.addEventListener("loadedmetadata",restore,{once:true});
          detachMetadata=()=>video.removeEventListener("loadedmetadata",restore);
          hls.once(Hls.Events.MANIFEST_PARSED,()=>{if(!disposed)setStatus("ready");});
          hls.loadSource(signed.url);
          hls.attachMedia(video);
        }
        // Refresh short-lived playback grants; every refresh rechecks entitlement.
        if(timer)clearTimeout(timer);
        timer=setTimeout(()=>void load(),Math.max(1000,signed.expiresAt*1000-Date.now()-45000));
      }catch{if(!disposed&&requestNumber===thisRequest)unavailable();}
    }
    void load();
    return()=>{disposed=true;clearPlayer();};
  },[active,courseId,lessonId,duration]);
  function save(ended=false,force=false){
    const video=videoRef.current;
    if(!video||!active||status!=="ready")return;
    const position=Math.min(duration,Math.max(0,Math.floor(video.currentTime)));
    if(!ended&&!force&&Math.abs(position-lastSaved.current)<20)return;
    lastSaved.current=position;
    const complete=ended&&position>=Math.max(1,duration-5);
    saveQueue.current=saveQueue.current.then(async()=>{
      try{
        await saveVideoProgress(courseId,lessonId,position,complete);
        setProgressMessage(complete?"Completed":"Progress saved.");
      }catch{setProgressMessage("Progress could not be saved. Access may have changed.");}
    });
  }
  return <section className="ac-box ac-protected-video">
    <h2>Video lesson</h2>
    <video ref={videoRef} controls playsInline preload="none" controlsList="nodownload" aria-label={title}
      onTimeUpdate={()=>void save()} onPause={()=>void save(false,true)} onEnded={()=>void save(true)}
      onError={()=>{setStatus("error");setActive(false);}}/>
    {!active&&<button className="ac-button ac-primary" onClick={()=>{setStatus("loading");setActive(true);}}>{status==="error"?"Retry playback":"Load protected video"}</button>}
    {status==="loading"&&<p role="status">Checking access and loading video…</p>}
    {status==="error"&&<p role="alert">Playback is unavailable or access has changed.</p>}
    <p role="status">{progressMessage}</p>
    <p className="ac-small">Streaming only. Completion is self-reported; use the player’s caption controls when available.</p>
  </section>;
}
