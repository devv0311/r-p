import Link from "next/link";
import { requireAcademyUser } from "@/lib/academy/auth-server";
import { commerceConfig } from "@/lib/academy/commerce-server";
import { signOut } from "../sign-in/actions";

export const dynamic = "force-dynamic";
export default async function LearnPage({searchParams}: {searchParams: Promise<{signout?: string}>}) {
  const {client, user} = await requireAcademyUser();
  const {data: grants, error} = await client.from("academy_entitlements").select("course_id")
    .eq("user_id", user.id).is("revoked_at", null).or("expires_at.is.null,expires_at.gt." + new Date().toISOString());
  if (error) throw new Error("Unable to load learning workspace.");
  const courseIds = [...new Set((grants ?? []).map(grant => String(grant.course_id)))];
  const courses = [];
  for (const id of courseIds) {
    const access = await client.rpc("academy_has_course_access", {p_course_id: id});
    if (access.error) throw new Error("Unable to verify learning access.");
    if (!access.data) continue;
    const {data, error: courseError} = await client.from("academy_courses").select("id,title,summary")
      .eq("id", id).eq("status", "published").lte("published_at", new Date().toISOString()).maybeSingle();
    if (courseError) throw new Error("Unable to load course.");
    if (data) courses.push(data);
  }
  return <div className="ac-wrap ac-page ac-workspace">
    <header className="ac-page-head"><p className="ac-kicker">Learner Workspace</p><h1 className="ac-display">My Learning</h1></header>
    {(await searchParams).signout === "failed" && <p role="alert">Sign-out could not be confirmed. Please retry.</p>}
    <div className="ac-commerce-actions">{commerceConfig()&&<Link className="ac-button ac-secondary" href="/academy/orders">Order history</Link>}<form action={signOut}><button className="ac-button ac-secondary">Sign out</button></form></div>
    {courses.length === 0 ? <div className="ac-empty"><h2>No Approved Courses Active</h2>
      <p>Courses you are invited to or enrol in will appear here.</p><Link className="ac-textlink" href="/academy/courses">Explore courses</Link></div>
      : <div className="ac-grid2">{courses.map(course => <article key={course.id} className="ac-box">
        <h2>{course.title}</h2><p>{course.summary}</p>
        <Link className="ac-button ac-primary" href={"/academy/learn/" + course.id}>Continue learning</Link>
      </article>)}</div>}
  </div>;
}
