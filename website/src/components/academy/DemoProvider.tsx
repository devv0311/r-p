"use client";
import { createContext, useContext, useState } from "react";

export const demoModules = [
  { title:"Read the brief", lessons:[{title:"Understand the brief",duration:"06:20",description:"Identify the property context, audience and desired outcome."},{title:"Find your story",duration:"08:10",description:"Choose a visual narrative that makes the space distinct."}] },
  { title:"Plan and capture", lessons:[{title:"Plan the sequence",duration:"10:40",description:"Prepare a shot sequence before picking up the camera."},{title:"Capture the angles",duration:"11:20",description:"Review framing, composition and movement."}] },
  { title:"Edit and deliver", lessons:[{title:"Shape the edit",duration:"12:00",description:"Assemble the sequence and refine rhythm and sound."},{title:"Deliver the film",duration:"07:30",description:"Review the output against the production brief."}] },
];
export const demoLessons=demoModules.flatMap(m=>m.lessons);
type DemoState={ current:number; setCurrent:(i:number)=>void; completed:number[]; markComplete:(i:number)=>void };
const DemoContext=createContext<DemoState|null>(null);
export function DemoProvider({children}:{children:React.ReactNode}){
  const [current,setCurrent]=useState(2);
  const [completed,setCompleted]=useState([0,1]);
  return <DemoContext.Provider value={{current,setCurrent,completed,markComplete:i=>setCompleted(old=>old.includes(i)?old:[...old,i])}}>{children}</DemoContext.Provider>;
}
export function useDemo(){const ctx=useContext(DemoContext);if(!ctx)throw Error("Demo provider missing");return ctx;}
