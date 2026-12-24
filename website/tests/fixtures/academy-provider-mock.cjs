/**
 * Optional local browser smoke fixture. It never talks to a real Auth/REST
 * service, and is not imported by the application. Use only via NODE_OPTIONS
 * on a separately bound loopback test server. Database guarantees are tested
 * separately against both SQL migrations; this is not a replacement for RLS.
 */
if (process.env.ACADEMY_LOCAL_PROVIDER_MOCK !== "1" ||
    process.env.ACADEMY_SUPABASE_URL !== "https://checkpoint-test.supabase.co" ||
    process.env.ACADEMY_SUPABASE_PUBLISHABLE_KEY !== "sb_publishable_test" ||
    process.env.VERCEL_ENV === "production" ||
    !process.argv.includes("start") ||
    process.argv[process.argv.indexOf("-H")+1] !== "127.0.0.1") {
  throw new Error("Refusing to start local-only academy test fixture outside the synthetic configuration.");
}
const originalFetch = globalThis.fetch;
const learner = "00000000-0000-4000-8000-000000000001";
const staff = "00000000-0000-4000-8000-000000000002";
const courseId = "10000000-0000-4000-8000-000000000001";
const moduleId = "20000000-0000-4000-8000-000000000001";
const lessonId = "30000000-0000-4000-8000-000000000001";
const randomUUID = () => globalThis.crypto.randomUUID();
const now = () => new Date().toISOString();
const users = {
  "learner@example.invalid": { id: learner, email: "learner@example.invalid" },
  "staff@example.invalid": { id: staff, email: "staff@example.invalid" },
};
const user = id => {
  const identity = Object.values(users).find(row => row.id === id);
  return identity && { ...identity, aud:"authenticated", role:"authenticated", app_metadata:{provider:"email",providers:["email"]},
    user_metadata:{}, created_at:"2026-01-01T00:00:00Z" };
};
const sessions = new Map();
const issuedCodes = new Set();
const courses = [{id:courseId,slug:"synthetic-course",title:"Synthetic training course",summary:"Local test fixture only.",description:"",level:"beginner",status:"published",published_at:"2026-01-01T00:00:00Z",created_at:"2026-01-01T00:00:00Z"}];
const modules = [{id:moduleId, course_id:courseId,title:"Synthetic module",position:0,is_published:true}];
const lessons = [{id:lessonId,course_id:courseId,module_id:moduleId,title:"Synthetic text lesson",kind:"text",position:0,duration_seconds:60,is_published:true}];
const contents = [{lesson_id:lessonId,course_id:courseId,body_text:"Synthetic protected lesson content — not actual course material.",transcript_text:null}];
const progress = [];
const resourceDrafts = [];
const grants = [{course_id:courseId,user_id:learner,expires_at:null,revoked_at:null}];
const json = (value,status=200) => new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json"}});
const err = (message,status=403) => json({message,code:status===401?"bad_jwt":"42501",details:null,hint:null},status);
const segment = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const sessionFor = id => {
  const exp=Math.floor(Date.now()/1000)+3600;
  const access_token=[segment({alg:"HS256",typ:"JWT"}),segment({sub:id,exp,role:"authenticated",aud:"authenticated"}),"synthetic"].join(".");
  sessions.set(access_token,id);
  return {access_token,refresh_token:"synthetic-"+id,expires_in:3600,expires_at:exp,token_type:"bearer",user:user(id)};
};
const eq = (url,row,key) => {
  const raw=url.searchParams.get(key);
  if(!raw)return true;
  if(raw.startsWith("eq."))return raw==="eq."+String(row[key]);
  if(raw.startsWith("is."))return raw==="is."+String(row[key]);
  if(raw.startsWith("lte."))return row[key]!=null&&String(row[key])<=raw.slice(4);
  return false;
};
const filter = (url, rows) => rows.filter(row=> Object.keys(row).every(key=>eq(url,row,key)));
globalThis.fetch=async (input,init)=>{
  const url=new URL(typeof input==="string"||input instanceof URL?input:input.url);
  if(url.hostname!=="checkpoint-test.supabase.co") return originalFetch(input,init);
  const req=new Request(input,init);
  const method=req.method;
  const token=req.headers.get("authorization")?.replace(/^Bearer /i,"");
  const id=sessions.get(token);
  const isStaff=id===staff;
  const body=method==="POST" ? await req.json().catch(()=>({})) : {};
  const path=url.pathname;
  if(path==="/auth/v1/otp"){
    if(users[body.email] && body.create_user===false) issuedCodes.add(body.email);
    return json({});
  }
  if(path==="/auth/v1/verify"){
    if(body.token!=="246810"||!issuedCodes.has(body.email)||!users[body.email]) return err("Synthetic code invalid",400);
    issuedCodes.delete(body.email);
    return json(sessionFor(users[body.email].id));
  }
  if(path==="/auth/v1/user") return id?json(user(id)):err("Synthetic session required",401);
  if(path==="/auth/v1/logout"){if(token)sessions.delete(token);return new Response(null,{status:204});}
  if(!id) return err("Synthetic authentication required",401);
  if(path==="/rest/v1/rpc/academy_is_staff")return json(isStaff);
  if(path==="/rest/v1/rpc/academy_has_course_access")return json(id===learner&&body.p_course_id===courseId);
  if(path==="/rest/v1/rpc/academy_complete_text_lesson"){
    if(id!==learner||body.p_course_id!==courseId||body.p_lesson_id!==lessonId)return err("Synthetic access denied");
    if(!progress.some(row=>row.user_id===id))progress.push({user_id:id,course_id:courseId,lesson_id:lessonId,position_seconds:60,completed_at:now()});
    return new Response(null,{status:204});
  }
  if(path.startsWith("/rest/v1/rpc/academy_staff_")){
    if(!isStaff)return err("Synthetic staff required");
    if(path.endsWith("draft_readiness")){
      const course=courses.find(row=>row.id===body.p_course_id&&row.status==="draft");
      if(!course)return err("Synthetic draft unavailable");
      const ms=modules.filter(row=>row.course_id===course.id);
      const ls=lessons.filter(row=>row.course_id===course.id);
      return json({overview_ready:Boolean(course.summary?.trim()&&course.description?.trim()&&course.level),
        module_count:ms.length,lesson_count:ls.length,empty_modules:ms.filter(m=>!ls.some(l=>l.module_id===m.id)).length,
        incomplete_text:ls.filter(l=>l.kind==="text"&&!contents.find(c=>c.lesson_id===l.id)?.body_text?.trim()).length,
        incomplete_video:ls.filter(l=>l.kind==="video").length,incomplete_resource:ls.filter(l=>l.kind==="resource").length,unapproved_resources:resourceDrafts.filter(r=>ls.some(l=>l.id===r.lesson_id)).length,missing_durations:ls.filter(l=>l.duration_seconds==null).length,active_prices:0});
    }
    if(path.endsWith("save_draft")){
      let row=courses.find(row=>row.id===body.p_course_id&&row.status==="draft");
      if(body.p_course_id&&!row)return err("Synthetic draft unavailable");
      if(!row){row={id:randomUUID(),status:"draft",created_at:now()};courses.push(row);}
      Object.assign(row,{slug:body.p_slug,title:body.p_title,summary:body.p_summary,description:body.p_description,level:body.p_level});
      return json(row.id);
    }
    if(!courses.some(row=>row.id===body.p_course_id&&row.status==="draft"))return err("Synthetic draft unavailable");
    if(path.endsWith("delivery_drafts")){
      return json(lessons.filter(l=>l.course_id===body.p_course_id).map(l=>({lesson_id:l.id,video_ready:false,
        resources:resourceDrafts.filter(r=>r.lesson_id===l.id).map(r=>({id:r.id,title:r.title,ready:false}))})));
    }
    if(path.endsWith("release_review_status"))return json(null);
    if(path.endsWith("request_release_review"))return err("Synthetic prices are not configured");
    if(path.endsWith("add_resource_draft")){
      if(!lessons.some(row=>row.id===body.p_lesson_id&&row.course_id===body.p_course_id&&!row.is_published))return err("Synthetic lesson unavailable");
      const row={id:randomUUID(),lesson_id:body.p_lesson_id,title:body.p_title};resourceDrafts.push(row);return json(row.id);
    }
    if(path.endsWith("move_module")||path.endsWith("move_text_lesson")||path.endsWith("move_lesson")){
      const isLesson=!path.endsWith("move_module");
      const list=(isLesson?lessons:modules).filter(row=>row.course_id===body.p_course_id&&(!isLesson||row.module_id===body.p_module_id)).sort((a,b)=>a.position-b.position);
      const index=list.findIndex(row=>row.id===(isLesson?body.p_lesson_id:body.p_module_id)&&!row.is_published);
      if(index<0||!["up","down"].includes(body.p_direction))return err("Synthetic draft unavailable");
      const neighbor=list[index+(body.p_direction==="up"?-1:1)];
      if(!neighbor)return json(false);
      if(neighbor.is_published||(path.endsWith("move_text_lesson")&&neighbor.kind!=="text"))return err("Synthetic neighbor unavailable");
      [list[index].position,neighbor.position]=[neighbor.position,list[index].position];
      return json(true);
    }
    if(path.endsWith("save_module")){
      let row=modules.find(row=>row.id===body.p_module_id&&row.course_id===body.p_course_id&&!row.is_published);
      if(body.p_module_id&&!row)return err("Synthetic module unavailable");
      if(!row){row={id:randomUUID(),course_id:body.p_course_id,position:modules.filter(row=>row.course_id===body.p_course_id).length,is_published:false};modules.push(row);}
      row.title=body.p_title;return json(row.id);
    }
    if(path.endsWith("save_text_lesson")||path.endsWith("save_media_lesson")){
      if(!modules.some(row=>row.id===body.p_module_id&&row.course_id===body.p_course_id&&!row.is_published))return err("Synthetic module unavailable");
      let row=lessons.find(row=>row.id===body.p_lesson_id&&row.module_id===body.p_module_id&&!row.is_published);
      if(body.p_lesson_id&&!row)return err("Synthetic lesson unavailable");
      if(!row){row={id:randomUUID(),course_id:body.p_course_id,module_id:body.p_module_id,kind:path.endsWith("save_text_lesson")?"text":body.p_kind,position:lessons.filter(row=>row.module_id===body.p_module_id).length,is_published:false};lessons.push(row);}
      Object.assign(row,{title:body.p_title,duration_seconds:body.p_duration_seconds});
      let content=contents.find(x=>x.lesson_id===row.id);
      if(!content){content={lesson_id:row.id,course_id:row.course_id};contents.push(content);}
      if(path.endsWith("save_text_lesson"))content.body_text=body.p_body_text;else content.transcript_text=body.p_transcript;
      return json(row.id);
    }
  }
  const tables={
    academy_entitlements:grants.filter(row=>row.user_id===id),
    academy_courses:courses.filter(row=>row.status==="published"||isStaff),
    academy_modules:modules.filter(row=>row.is_published||isStaff),
    academy_lessons:lessons.filter(row=>row.is_published||isStaff),
    academy_lesson_content:contents.filter(row=>isStaff||(id===learner&&row.course_id===courseId)),
    academy_progress:progress.filter(row=>row.user_id===id),
  };
  const table=path.split("/").at(-1);
  if(method==="GET"&&Object.hasOwn(tables,table)){
    const rows=filter(url,tables[table]);
    const order=url.searchParams.get("order")?.split(".");
    if(order) rows.sort((a,b)=>(a[order[0]]>b[order[0]]?1:a[order[0]]<b[order[0]]?-1:0)*(order[1]==="desc"?-1:1));
    const selected=url.searchParams.get("select")?.split(",");
    return json(rows.map(row=> selected?Object.fromEntries(selected.filter(key=>Object.hasOwn(row,key)).map(key=>[key,row[key]])):row));
  }
  return err("Unimplemented synthetic request: "+method+" "+path,501);
};
