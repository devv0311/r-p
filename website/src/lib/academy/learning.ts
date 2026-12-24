import "server-only";
import { notFound } from "next/navigation";
import { requireAcademyUser } from "./auth-server";
import { UUID } from "./input";

export async function learningCourse(courseId: string, lessonId?: string) {
  if (!UUID.test(courseId)) notFound();
  const session = await requireAcademyUser(lessonId ? `/academy/learn/${courseId}/${lessonId}` : `/academy/learn/${courseId}`);
  const {data: access, error: accessError} = await session.client.rpc("academy_has_course_access", {p_course_id: courseId});
  if (accessError) throw new Error("Unable to verify course access.");
  if (access !== true) notFound();
  const now = new Date().toISOString();
  const {data: course, error} = await session.client.from("academy_courses").select("id,title,summary")
    .eq("id", courseId).eq("status", "published").lte("published_at", now).maybeSingle();
  if (error) throw new Error("Unable to read course.");
  if (!course) notFound();
  return {...session, course};
}

export async function learningLesson(courseId: string, lessonId: string) {
  if (!UUID.test(lessonId)) notFound();
  const session = await learningCourse(courseId, lessonId);
  const {data: lesson, error} = await session.client.from("academy_lessons")
    .select("id,course_id,module_id,title,kind,duration_seconds").eq("id", lessonId).eq("course_id", courseId)
    .eq("is_published", true).maybeSingle();
  if (error) throw new Error("Unable to load lesson.");
  if (!lesson) notFound();
  const {data: module, error: moduleError} = await session.client.from("academy_modules").select("id")
    .eq("id", lesson.module_id).eq("course_id", courseId).eq("is_published", true).maybeSingle();
  if (moduleError) throw new Error("Unable to load lesson module.");
  if (!module) notFound();
  return {...session, lesson};
}
