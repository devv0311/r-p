import Link from "next/link";
import { learningCourse } from "@/lib/academy/learning";

export const dynamic = "force-dynamic";
export default async function CourseWorkspace({params}: {params: Promise<{courseId: string}>}) {
  const {courseId} = await params;
  const {client, user, course} = await learningCourse(courseId);
  const [modules, lessons, progress] = await Promise.all([
    client.from("academy_modules").select("id,title,position").eq("course_id", courseId).eq("is_published", true).order("position"),
    client.from("academy_lessons").select("id,module_id,title,duration_seconds,position").eq("course_id", courseId).eq("is_published", true).order("position"),
    client.from("academy_progress").select("lesson_id,completed_at").eq("course_id", courseId).eq("user_id", user.id),
  ]);
  if (modules.error || lessons.error || progress.error) throw new Error("Unable to load course workspace.");
  const completed = new Set((progress.data ?? []).filter(row => row.completed_at).map(row => row.lesson_id));
  const visible = (lessons.data ?? []).filter(lesson => modules.data?.some(module => module.id === lesson.module_id));
  return <div className="ac-wrap ac-page ac-workspace"><Link href="/academy/learn" className="ac-textlink">My learning</Link>
    <header className="ac-page-head"><h1 className="ac-display">{course.title}</h1>
      <p>{visible.filter(lesson => completed.has(lesson.id)).length} of {visible.length} lessons completed</p></header>
    {(modules.data ?? []).map(module => <section className="ac-module" key={module.id}><h2>{module.title}</h2>
      {visible.filter(lesson => lesson.module_id === module.id).map(lesson => <div className="ac-lesson-row" key={lesson.id}>
        <Link href={`/academy/learn/${courseId}/${lesson.id}`}>{lesson.title}</Link>
        <span>{completed.has(lesson.id) ? "Completed" : lesson.duration_seconds == null ? "Lesson" : `${Math.ceil(lesson.duration_seconds / 60)} min`}</span>
      </div>)}</section>)}
    {!visible.length && <p className="ac-empty">No lessons are available yet.</p>}
  </div>;
}
