import "server-only";
import { academyConfig } from "./config";
import { academyProviderConfig } from "./provider-config";

export type Course = { id: string; slug: string; title: string; summary: string; description: string; level: string | null };
export type LessonSummary = { id: string; module_id: string; title: string; duration_seconds: number | null; is_preview: boolean; kind: string; position: number };
export type ModuleSummary = { id: string; title: string; position: number; lessons: LessonSummary[] };
export type CatalogueResult = { state: "available" | "unconfigured" | "unavailable"; courses: Course[] };

function config() {
  if (!academyConfig().catalogueEnabled) return null;
  const provider = academyProviderConfig(process.env);
  return provider ? { origin: provider.url, key: provider.key } : null;
}

type Relation = "academy_courses" | "academy_modules" | "academy_lessons";
async function getRows(table: Relation, query: URLSearchParams): Promise<unknown[] | null> {
  const cfg = config();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.origin}/rest/v1/${table}?${query}`, {
      headers: { apikey: cfg.key, Accept: "application/json" },
      cache: "no-store", signal: AbortSignal.timeout(5000), redirect: "error",
    });
    if (!res.ok) return null;
    const json: unknown = await res.json();
    return Array.isArray(json) ? json : null;
  } catch { return null; }
}
function row(x: unknown): x is Record<string, unknown> { return typeof x === "object" && x !== null && !Array.isArray(x); }
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function course(x: unknown): Course | null {
  if (!row(x) || typeof x.id !== "string" || !uuidPattern.test(x.id) || typeof x.slug !== "string" || !slugPattern.test(x.slug) || typeof x.title !== "string" || typeof x.summary !== "string" || typeof x.description !== "string") return null;
  return { id:x.id,slug:x.slug,title:x.title,summary:x.summary,description:x.description,level:typeof x.level==="string"?x.level:null };
}
const courseFields = "id,slug,title,summary,description,level";
export async function getCatalogue(): Promise<CatalogueResult> {
  if (!config()) return { state:"unconfigured",courses:[] };
  const rows = await getRows("academy_courses",new URLSearchParams({select:courseFields,status:"eq.published",order:"published_at.desc",limit:"100"}));
  if (!rows) return {state:"unavailable",courses:[]};
  const courses = rows.map(course);
  if (courses.some(c=>c===null)) return {state:"unavailable",courses:[]};
  return {state:"available",courses:courses as Course[]};
}
export async function getCourseOutline(slug:string):Promise<{course:Course;modules:ModuleSummary[]}|null> {
  if (slug.length>100||!slugPattern.test(slug)) return null;
  const rows = await getRows("academy_courses",new URLSearchParams({select:courseFields,status:"eq.published",slug:`eq.${slug}`,limit:"1"}));
  const item = course(rows?.[0]);
  if (!item) return null;
  const [modules,lessons] = await Promise.all([
    getRows("academy_modules",new URLSearchParams({select:"id,title,position",course_id:`eq.${item.id}`,is_published:"eq.true",order:"position.asc",limit:"500"})),
    getRows("academy_lessons",new URLSearchParams({select:"id,module_id,title,duration_seconds,is_preview,kind,position",course_id:`eq.${item.id}`,is_published:"eq.true",order:"position.asc",limit:"1000"})),
  ]);
  if (!modules||!lessons) return null;
  const safeLessons:LessonSummary[]=[];
  for(const l of lessons) {
    if(!row(l)||typeof l.id!=="string"||typeof l.module_id!=="string"||typeof l.title!=="string"||typeof l.position!=="number"||typeof l.kind!=="string"||typeof l.is_preview!=="boolean") return null;
    safeLessons.push({id:l.id,module_id:l.module_id,title:l.title,position:l.position,kind:l.kind,is_preview:l.is_preview,duration_seconds:typeof l.duration_seconds==="number"?l.duration_seconds:null});
  }
  const safeModules:ModuleSummary[]=[];
  for(const m of modules) {
    if(!row(m)||typeof m.id!=="string"||typeof m.title!=="string"||typeof m.position!=="number")return null;
    safeModules.push({id:m.id,title:m.title,position:m.position,lessons:safeLessons.filter(l=>l.module_id===m.id)});
  }
  return {course:item,modules:safeModules};
}
