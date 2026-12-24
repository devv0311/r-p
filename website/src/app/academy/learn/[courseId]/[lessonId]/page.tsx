import Link from "next/link";
import { learningLesson } from "@/lib/academy/learning";
import { completeLesson, completeResourceLesson } from "./actions";
import { deliveryConfig, parseDeliverySummary } from "@/lib/academy/delivery";
import { ProtectedVideo } from "@/components/academy/ProtectedVideo";

export const dynamic = "force-dynamic";
export default async function LessonWorkspace({params}: {params: Promise<{courseId: string; lessonId: string}>}) {
  const {courseId, lessonId} = await params;
  const {client, user, course, lesson} = await learningLesson(courseId, lessonId);
  const cfg=deliveryConfig();
  const [content, progress, delivery] = await Promise.all([
    client.from("academy_lesson_content").select("body_text,transcript_text").eq("course_id", courseId).eq("lesson_id", lessonId).maybeSingle(),
    client.from("academy_progress").select("completed_at,position_seconds").eq("user_id", user.id).eq("lesson_id", lessonId).maybeSingle(),
    (cfg.video||cfg.resources) ? client.rpc("academy_lesson_delivery_summary",{p_course_id:courseId,p_lesson_id:lessonId}) : null,
  ]);
  if (content.error || progress.error) throw new Error("Unable to load lesson.");
  const summary=delivery?.error?null:parseDeliverySummary(delivery?.data);
  const hasVideo=Boolean(lesson.kind==="video"&&cfg.video&&summary?.video_ready&&lesson.duration_seconds);
  const resources=cfg.resources?(summary?.resources??[]):[];
  const hasText = lesson.kind === "text" && Boolean(content.data?.body_text?.trim());
  return <div className="ac-wrap ac-page ac-workspace">
    <Link className="ac-textlink" href={`/academy/learn/${courseId}`}>{course.title}</Link>
    <header className="ac-page-head"><h1 className="ac-display">{lesson.title}</h1></header>
    {hasVideo&&<ProtectedVideo courseId={courseId} lessonId={lessonId} title={lesson.title} duration={lesson.duration_seconds}
      initialPosition={progress.data?.position_seconds??0} completed={Boolean(progress.data?.completed_at)}/>}
    {lesson.kind==="video"&&!hasVideo&&<p className="ac-empty">Protected video is not available yet.</p>}
    {lesson.kind==="resource"&&resources.length===0&&<p className="ac-empty">Protected resources are not available yet.</p>}
    {resources.length>0&&<section className="ac-box"><h2>Resources</h2><div className="ac-resource-list">
      {resources.map(resource=><a className="ac-resource" key={resource.id}
        href={`/academy/learn/${courseId}/${lessonId}/delivery/resource/${resource.id}`} rel="noreferrer">
        <span>{resource.title}</span><span>Download</span></a>)}</div></section>}
    {lesson.kind==="resource"&&resources.length>0&&<form action={completeResourceLesson}>
      <input type="hidden" name="course" value={courseId}/><input type="hidden" name="lesson" value={lessonId}/>
      <button className="ac-button ac-primary" disabled={Boolean(progress.data?.completed_at)}>{progress.data?.completed_at?"Completed":"Mark as completed"}</button>
    </form>}
    {hasText && <article className="ac-box" style={{whiteSpace:"pre-wrap", overflowWrap:"anywhere"}}>{content.data?.body_text}</article>}
    {content.data?.transcript_text && <section className="ac-box"><h2>Transcript</h2>
      <p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{content.data.transcript_text}</p></section>}
    {lesson.kind === "text" && !hasText && <p>No lesson content is available yet.</p>}
    {hasText && <form action={completeLesson}><input type="hidden" name="course" value={courseId}/>
      <input type="hidden" name="lesson" value={lessonId}/>
      <button className="ac-button ac-primary" disabled={Boolean(progress.data?.completed_at)}>
        {progress.data?.completed_at ? "Completed" : "Mark as completed"}</button></form>}
  </div>;
}
