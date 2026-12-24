"use server";

import { revalidatePath } from "next/cache";
import { learningLesson } from "@/lib/academy/learning";
import { UUID } from "@/lib/academy/input";

export async function completeLesson(form: FormData) {
  const courseId = form.get("course");
  const lessonId = form.get("lesson");
  if (typeof courseId !== "string" || typeof lessonId !== "string" || !UUID.test(courseId) || !UUID.test(lessonId)) {
    throw new Error("Invalid lesson.");
  }
  const {client, lesson} = await learningLesson(courseId, lessonId);
  // Video completion is deliberately unavailable until provider playback and progress are integrated.
  if (lesson.kind !== "text") throw new Error("Completion is not available for this lesson type.");
  const {error} = await client.rpc("academy_complete_text_lesson", {p_course_id: courseId,p_lesson_id: lessonId});
  if (error) throw new Error("Unable to save progress.");
  revalidatePath(`/academy/learn/${courseId}/${lessonId}`);
  revalidatePath(`/academy/learn/${courseId}`);
}

export async function saveVideoProgress(courseId:string,lessonId:string,position:number,completed:boolean) {
  if(!UUID.test(courseId)||!UUID.test(lessonId)||!Number.isInteger(position)||position<0||position>86400||typeof completed!=="boolean")throw new Error("Invalid progress.");
  const {client,lesson}=await learningLesson(courseId,lessonId);
  if(lesson.kind!=="video")throw new Error("Video unavailable.");
  const {error}=await client.rpc("academy_save_video_progress",{p_course_id:courseId,p_lesson_id:lessonId,p_position:position,p_completed:completed});
  if(error)throw new Error("Unable to save progress.");
  if(completed)revalidatePath(`/academy/learn/${courseId}`);
}

export async function completeResourceLesson(form:FormData) {
  const courseId=form.get("course"),lessonId=form.get("lesson");
  if(typeof courseId!=="string"||typeof lessonId!=="string"||!UUID.test(courseId)||!UUID.test(lessonId))throw new Error("Invalid lesson.");
  const {client,lesson}=await learningLesson(courseId,lessonId);
  if(lesson.kind!=="resource")throw new Error("Resource unavailable.");
  const {error}=await client.rpc("academy_complete_resource_lesson",{p_course_id:courseId,p_lesson_id:lessonId});
  if(error)throw new Error("Unable to save progress.");
  revalidatePath(`/academy/learn/${courseId}/${lessonId}`);
  revalidatePath(`/academy/learn/${courseId}`);
}
