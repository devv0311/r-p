import Link from "next/link";
import { commerceConfig } from "@/lib/academy/commerce-server";
import { notFound } from "next/navigation";
import { requireAcademyStaff } from "@/lib/academy/auth-server";
import MediaUpload from "@/components/academy/MediaUpload";
import { ingestConfig } from "@/lib/academy/media-ingest-server";
import { UUID } from "@/lib/academy/input";
import { readinessChecks } from "@/lib/academy/readiness";
import { signOut } from "../sign-in/actions";
import { saveCourse, saveModule, saveLesson, moveCurriculum, saveMediaLesson, addResourceDraft, requestReleaseReview } from "./actions";

export const dynamic = "force-dynamic";
type Draft = { id: string; slug: string; title: string; summary: string; description: string; level: string };
type TextLesson = { id: string; title: string; duration_seconds: number; body_text?: string };
type MediaLesson = {id:string;title:string;duration_seconds:number;kind:"video"|"resource";transcript_text?:string};
type DraftDelivery = {lesson_id:string;video_ready:boolean;resources:{id:string;title:string;ready:boolean}[]};
function parseDraftDeliveries(data:unknown):DraftDelivery[] {
  if(!Array.isArray(data))return [];
  return data.filter((item):item is DraftDelivery=>item&&typeof item.lesson_id==="string"&&UUID.test(item.lesson_id)&&typeof item.video_ready==="boolean"&&Array.isArray(item.resources)&&item.resources.every((r:DraftDelivery["resources"][number])=>r&&UUID.test(r.id)&&typeof r.title==="string"&&typeof r.ready==="boolean"));
}
function CourseForm({course}: {course?: Draft}) {
  return <form action={saveCourse} className="ac-box" key={course?.id ?? "new"}>
    <h2>{course ? "Edit draft" : "Create a draft course"}</h2>
    <input type="hidden" name="course" value={course?.id ?? ""}/>
    <label className="ac-field">Title<input name="title" required maxLength={160} defaultValue={course?.title}/></label>
    <label className="ac-field">Slug<input name="slug" required maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={course?.slug}/></label>
    <label className="ac-field">Summary<textarea name="summary" maxLength={500} defaultValue={course?.summary}/></label>
    <label className="ac-field">Description<textarea name="description" maxLength={12000} defaultValue={course?.description}/></label>
    <label className="ac-field">Level<select name="level" defaultValue={course?.level ?? "all_levels"}>
      <option value="all_levels">All levels</option><option value="beginner">Beginner</option>
      <option value="intermediate">Intermediate</option><option value="advanced">Advanced</option>
    </select></label>
    <button className="ac-button ac-primary">Save draft</button>
  </form>;
}
function LessonForm({course, module, lesson}: {course: string; module: string; lesson?: TextLesson}) {
  return <form action={saveLesson} className="ac-box" key={lesson?.id ?? "new"}>
    <h3>{lesson ? "Edit text lesson" : "Add text lesson"}</h3>
    <input type="hidden" name="course" value={course}/><input type="hidden" name="module" value={module}/>
    <input type="hidden" name="lesson" value={lesson?.id ?? ""}/>
    <label className="ac-field">Lesson title<input name="title" required maxLength={160} defaultValue={lesson?.title}/></label>
    <label className="ac-field">Estimated duration (seconds)<input name="duration" type="number" min={1} max={86400} required defaultValue={lesson?.duration_seconds}/></label>
    <label className="ac-field">Lesson text<textarea name="body" rows={8} maxLength={100000} defaultValue={lesson?.body_text}/></label>
    <button className="ac-button ac-secondary">Save text lesson draft</button>
  </form>;
}
function MediaLessonForm({course,module,lesson}:{course:string;module:string;lesson?:MediaLesson}) {
  return <form action={saveMediaLesson} className="ac-box" key={lesson?.id??"new-media"}>
    <h3>{lesson?"Edit media lesson":"Add media or resource lesson"}</h3>
    <input type="hidden" name="course" value={course}/><input type="hidden" name="module" value={module}/><input type="hidden" name="lesson" value={lesson?.id??""}/>
    {lesson?<input type="hidden" name="kind" value={lesson.kind}/>:<label className="ac-field">Lesson type<select name="kind" defaultValue="video"><option value="video">Video lesson</option><option value="resource">Resource lesson</option></select></label>}
    <label className="ac-field">Media lesson title<input name="title" required maxLength={160} defaultValue={lesson?.title}/></label>
    <label className="ac-field">Estimated duration (seconds)<input name="duration" type="number" min={1} max={86400} required defaultValue={lesson?.duration_seconds}/></label>
    <label className="ac-field">Transcript / instructions<textarea name="transcript" rows={5} maxLength={200000} defaultValue={lesson?.transcript_text}/></label>
    <p className="ac-small">Private provider asset registration, captions and rights require a separate trusted review. Save the draft before uploading; upload does not publish the lesson.</p>
    <button className="ac-button ac-secondary">Save media lesson draft</button>
  </form>;
}
function AttachmentDrafts({course,lesson,delivery,enabled,uploads}:{course:string;lesson:string;delivery?:DraftDelivery;enabled:boolean;uploads:Record<string,boolean>}) {
  return <div className="ac-box"><h3>Private attachments</h3>
    {delivery?.resources.map(r=><div key={r.id}><p className="ac-resource"><span>{r.title}</span><span>{r.ready?"Verified":"Upload and rights review pending"}</span></p><MediaUpload course={course} lesson={lesson} resource={r.id} enabled={enabled} verified={r.ready} initial={uploads[r.id]?"verified":"empty"}/></div>)}
    <form action={addResourceDraft}>
      <input type="hidden" name="course" value={course}/><input type="hidden" name="lesson" value={lesson}/>
      <label className="ac-field">Attachment title<input name="resourceTitle" required maxLength={180}/></label>
      <label className="ac-field">File format<select name="extension">{["pdf","zip","txt","csv","png","jpg","jpeg","webp","docx","xlsx","pptx"].map(ext=><option key={ext} value={ext}>{ext.toUpperCase()}</option>)}</select></label>
      <button className="ac-button ac-secondary">Reserve attachment draft</button>
      <p className="ac-small">Creates a private placeholder. File upload and independent approval remain separate.</p>
    </form>
  </div>;
}
function OrderButtons({course, module, lesson, title, first, last}: {course:string; module:string; lesson?:string; title:string; first:boolean; last:boolean}) {
  return <form action={moveCurriculum} className="ac-order-buttons">
    <input type="hidden" name="course" value={course}/>
    <input type="hidden" name="module" value={module}/>
    <input type="hidden" name="lesson" value={lesson ?? ""}/>
    <button className="ac-button ac-secondary" name="direction" value="up" aria-label={`Move ${title} up`} disabled={first}>↑ Up</button>
    <button className="ac-button ac-secondary" name="direction" value="down" aria-label={`Move ${title} down`} disabled={last}>↓ Down</button>
  </form>;
}
export default async function AdminPage({searchParams}: {searchParams: Promise<{course?: string}>}) {
  const {client} = await requireAcademyStaff();
  const ingest=ingestConfig();
  const {course: selected} = await searchParams;
  if (selected && !UUID.test(selected)) notFound();
  const {data: drafts, error} = await client.from("academy_courses").select("id,slug,title,summary,description,level").eq("status","draft").order("created_at", {ascending:false});
  if (error) throw new Error("Unable to load drafts.");
  const course = selected ? (drafts ?? []).find(row => row.id === selected) as Draft | undefined : undefined;
  if (selected && !course) notFound();
  const [modules, lessons, content, readiness, deliveryDrafts, review] = course ? await Promise.all([
    client.from("academy_modules").select("id,title,position").eq("course_id",course.id).eq("is_published",false).order("position"),
    client.from("academy_lessons").select("id,module_id,title,duration_seconds,position,kind").eq("course_id",course.id).eq("is_published",false).order("position"),
    client.from("academy_lesson_content").select("lesson_id,body_text,transcript_text").eq("course_id",course.id),
    client.rpc("academy_staff_draft_readiness",{p_course_id:course.id}),
    client.rpc("academy_staff_delivery_drafts",{p_course_id:course.id}),
    client.rpc("academy_staff_release_review_status",{p_course_id:course.id}),
  ]) : [null,null,null,null,null,null];
  if (modules?.error || lessons?.error || content?.error || readiness?.error || deliveryDrafts?.error || review?.error) throw new Error("Unable to load draft review.");
  const deliveries=parseDraftDeliveries(deliveryDrafts?.data);
  const videoUploads:Record<string,{state:string;test:boolean;captions:boolean}>={};
  const resourceUploads:Record<string,boolean>={};
  if(course&&(ingest.video||ingest.resource)){
    const uploadStatus=await client.rpc("academy_staff_ingest_status",{p_course:course.id});
    if(!uploadStatus.error&&uploadStatus.data){
      for(const v of uploadStatus.data.videos??[])if(typeof v.lesson==="string"&&UUID.test(v.lesson)&&typeof v.state==="string")videoUploads[v.lesson]={state:v.state,test:v.test===true,captions:v.captions===true};
      for(const r of uploadStatus.data.resources??[])if(typeof r.resource==="string"&&UUID.test(r.resource))resourceUploads[r.resource]=r.verified===true;
    }
  }
  const checks = course ? readinessChecks(readiness?.data) : null;
  if (course && !checks) throw new Error("Draft readiness unavailable.");
  const reviewState=review?.data && typeof review.data==="object" && ["requested","approved","stale"].includes(review.data.state) ? String(review.data.state) : null;
  const reviewReady=Boolean(checks?.every(check=>check.ready));
  return <div className="ac-wrap ac-page ac-workspace">
    <header className="ac-page-head"><p className="ac-kicker">Server-Gated Authoring · Staff Only</p><h1 className="ac-display">Course Authoring &amp; Media Review</h1>
      <p>Draft editing only. Prepare curriculum and private media; publication and checkout remain locked. Uploads require an authorized provider configuration.</p></header>
    <div className="ac-commerce-actions">{commerceConfig()&&<Link className="ac-button ac-secondary" href="/academy/admin/commerce">Commerce reconciliation</Link>}<form action={signOut}><button className="ac-button ac-secondary">Sign out</button></form></div>
    <div className="ac-studio-grid">
    <aside className="ac-box ac-studio-sidebar"><h2>Draft Lessons</h2><Link className="ac-button ac-secondary" href="/academy/admin">New draft</Link>
      {(drafts ?? []).map(draft => <p key={draft.id}><Link href={"/academy/admin?course=" + draft.id}>{draft.title}</Link></p>)}
    </aside>
    <div className="ac-studio-editor"><CourseForm course={course}/>
    {checks && <section className="ac-box ac-readiness"><div><p className="ac-kicker">Review checklist</p><h2>Publication readiness</h2>
      <p>{checks.filter(check=>check.ready).length} of {checks.length} automated checks satisfied.</p></div>
      <ul className="ac-readiness-list">{checks.map(check=><li key={check.label}>
        <div><strong>{check.label}</strong><p>{check.detail}</p></div>
        <span className={check.ready?"ac-check-ready":"ac-check-pending"}>{check.ready?"Checked":"Needs review"}</span>
      </li>)}</ul>
      <div className="ac-demo-banner">Owner approval, content accuracy, usage rights, seller and refund terms require independent human review. Publication remains disabled, even when automated checks pass.</div>
      <p role="status">{reviewState==="requested"?"Review requested — awaiting independent owner review.":reviewState==="approved"?"Reviewed snapshot approved. Publication is still locked.":reviewState==="stale"?"Draft changed after review. A new review is required.":"No review requested yet."}</p>
      <form action={requestReleaseReview}><input type="hidden" name="course" value={course?.id}/>
        <button className="ac-button ac-secondary" disabled={!reviewReady||reviewState==="requested"||reviewState==="approved"}>{reviewState==="stale"?"Request updated review":"Request owner review"}</button></form>
      <button className="ac-button ac-primary" disabled>Approval Pending</button>
    </section>}
    {course && <section className="ac-box"><h2>Curriculum</h2>
      <form action={saveModule}><input type="hidden" name="course" value={course.id}/>
        <label className="ac-field">New module title<input name="title" required maxLength={160}/></label>
        <button className="ac-button ac-secondary">Add module</button></form>
      {(modules?.data ?? []).map((module, moduleIndex, moduleList) => <section className="ac-module ac-studio-module" key={module.id}>
        <div className="ac-admin-module-top"><h3>Module {moduleIndex + 1}</h3>
          <OrderButtons course={course.id} module={module.id} title={module.title} first={moduleIndex === 0} last={moduleIndex === moduleList.length - 1}/></div>
        <form action={saveModule}><input type="hidden" name="course" value={course.id}/>
          <input type="hidden" name="module" value={module.id}/>
          <label className="ac-field">Module title<input name="title" defaultValue={module.title} required maxLength={160}/></label>
          <button className="ac-button ac-secondary">Save module</button></form>
        {(lessons?.data ?? []).filter(lesson => lesson.module_id === module.id).map((lesson, index, list) => <div key={lesson.id} className="ac-studio-lesson">
          <div className="ac-admin-module-top"><h3>Lesson {index + 1}</h3>
            <OrderButtons course={course.id} module={module.id} lesson={lesson.id} title={lesson.title} first={index === 0} last={index === list.length - 1}/></div>
          <details><summary>{lesson.title} <small className="ac-small">· {lesson.kind}</small></summary>
            {lesson.kind==="text"?<LessonForm course={course.id} module={module.id} lesson={{...lesson,body_text:content?.data?.find(row=>row.lesson_id===lesson.id)?.body_text}}/>
              :<MediaLessonForm course={course.id} module={module.id} lesson={{...lesson,kind:lesson.kind,transcript_text:content?.data?.find(row=>row.lesson_id===lesson.id)?.transcript_text}}/>}
            {lesson.kind==="video"&&<div className="ac-box"><h3>Protected video</h3><MediaUpload course={course.id} lesson={lesson.id} enabled={ingest.video} verified={deliveries.find(row=>row.lesson_id===lesson.id)?.video_ready} initial={videoUploads[lesson.id]?.state} test={videoUploads[lesson.id]?.test} captions={videoUploads[lesson.id]?.captions}/></div>}
            <AttachmentDrafts course={course.id} lesson={lesson.id} delivery={deliveries.find(row=>row.lesson_id===lesson.id)} enabled={ingest.resource} uploads={resourceUploads}/>
          </details>
        </div>)}
        <LessonForm course={course.id} module={module.id}/>
        <details><summary>Add protected media / resource lesson</summary><MediaLessonForm course={course.id} module={module.id}/></details>
      </section>)}
    </section>}</div></div>
  </div>;
}
