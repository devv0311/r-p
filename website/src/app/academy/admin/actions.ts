"use server";

import { redirect } from "next/navigation";
import { requireAcademyStaff } from "@/lib/academy/auth-server";
import { boundedString, UUID } from "@/lib/academy/input";

function id(value: FormDataEntryValue | null, optional = false) {
  if (optional && (value === "" || value === null)) return null;
  if (typeof value !== "string" || !UUID.test(value)) throw new Error("Invalid record identifier.");
  return value;
}
function textField(form: FormData, key: string, max: number, required = false) {
  const value = boundedString(form.get(key), max, required);
  if (value === null) throw new Error("Invalid draft field.");
  return value;
}
export async function saveCourse(form: FormData) {
  const { client } = await requireAcademyStaff();
  const courseId = id(form.get("course"), true);
  const slug = textField(form, "slug", 100, true);
  const level = textField(form, "level", 30, true);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !["beginner","intermediate","advanced","all_levels"].includes(level)) {
    throw new Error("Invalid slug or course level.");
  }
  const {data, error} = await client.rpc("academy_staff_save_draft", {
    p_course_id: courseId, p_slug: slug, p_title: textField(form,"title",160,true),
    p_summary: textField(form,"summary",500), p_description: textField(form,"description",12000), p_level: level,
  });
  if (error || typeof data !== "string" || !UUID.test(data)) throw new Error("Draft could not be saved. Check the details and unique slug.");
  redirect("/academy/admin?course=" + data);
}
export async function saveModule(form: FormData) {
  const {client} = await requireAcademyStaff();
  const course = id(form.get("course"));
  const {error} = await client.rpc("academy_staff_save_module", {
    p_course_id: course, p_module_id: id(form.get("module"), true), p_title: textField(form,"title",160,true),
  });
  if (error) throw new Error("Draft module could not be saved.");
  redirect("/academy/admin?course=" + course);
}
export async function saveLesson(form: FormData) {
  const {client} = await requireAcademyStaff();
  const course = id(form.get("course"));
  const seconds = form.get("duration");
  if (typeof seconds !== "string" || !/^\d{1,5}$/.test(seconds) || Number(seconds) < 1 || Number(seconds) > 86400) {
    throw new Error("Invalid lesson duration.");
  }
  const {error} = await client.rpc("academy_staff_save_text_lesson", {
    p_course_id: course, p_module_id: id(form.get("module")), p_lesson_id: id(form.get("lesson"), true),
    p_title: textField(form,"title",160,true), p_duration_seconds: Number(seconds), p_body_text: textField(form,"body",100000),
  });
  if (error) throw new Error("Draft lesson could not be saved.");
  redirect("/academy/admin?course=" + course);
}

export async function moveCurriculum(form: FormData) {
  const {client} = await requireAcademyStaff();
  const course = id(form.get("course"));
  const moduleId = id(form.get("module"));
  const lesson = id(form.get("lesson"), true);
  const direction = form.get("direction");
  if (direction !== "up" && direction !== "down") throw new Error("Invalid move direction.");
  const result = lesson
    ? await client.rpc("academy_staff_move_lesson", { p_course_id:course, p_module_id:moduleId, p_lesson_id:lesson, p_direction:direction })
    : await client.rpc("academy_staff_move_module", { p_course_id:course, p_module_id:moduleId, p_direction:direction });
  if (result.error) throw new Error("Draft curriculum could not be reordered.");
  redirect("/academy/admin?course=" + course);
}


export async function saveMediaLesson(form:FormData) {
  const {client}=await requireAcademyStaff();
  const course=id(form.get("course")),kind=form.get("kind"),seconds=form.get("duration");
  if((kind!=="video"&&kind!=="resource")||typeof seconds!=="string"||!/^\d{1,5}$/.test(seconds)||Number(seconds)<1||Number(seconds)>86400)throw new Error("Invalid media lesson.");
  const {error}=await client.rpc("academy_staff_save_media_lesson",{
    p_course_id:course,p_module_id:id(form.get("module")),p_lesson_id:id(form.get("lesson"),true),p_kind:kind,
    p_title:textField(form,"title",160,true),p_duration_seconds:Number(seconds),p_transcript:textField(form,"transcript",200000)
  });
  if(error)throw new Error("Media draft could not be saved.");
  redirect("/academy/admin?course="+course);
}
export async function addResourceDraft(form:FormData) {
  const {client}=await requireAcademyStaff();
  const course=id(form.get("course")),extension=textField(form,"extension",8,true);
  if(!["pdf","zip","txt","csv","png","jpg","jpeg","webp","docx","xlsx","pptx"].includes(extension))throw new Error("Invalid attachment type.");
  const {error}=await client.rpc("academy_staff_add_resource_draft",{
    p_course_id:course,p_lesson_id:id(form.get("lesson")),p_title:textField(form,"resourceTitle",180,true),p_extension:extension
  });
  if(error)throw new Error("Attachment draft could not be saved.");
  redirect("/academy/admin?course="+course);
}

export async function requestReleaseReview(form:FormData) {
  const {client}=await requireAcademyStaff();
  const course=id(form.get("course"));
  const {error}=await client.rpc("academy_staff_request_release_review",{p_course_id:course});
  if(error)throw new Error("Draft must satisfy the review checklist before submission.");
  redirect("/academy/admin?course="+course);
}
