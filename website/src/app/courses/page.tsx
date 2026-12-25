import { notFound } from "next/navigation";
import Link from "next/link";
import { academyConfig } from "@/lib/academy/config";
import { getCatalogue } from "@/lib/academy/catalogue";
import { CourseStream } from "@/components/site/Views";
export const dynamic = "force-dynamic";
export const metadata = { title: "Courses" };
export default async function Browse() {
  const config = academyConfig();
  if (!config.enabled) notFound();
  const result = await getCatalogue();
  return (
    <>
      <header className="banner picture">
        <div className="wrap">
          <h1>Learn Property Storytelling & Relocation Media</h1>
          <p className="lead">
            Structured sample tracks covering how to film properties cleanly,
            build an honest portfolio, and navigate moving to Dubai for work.
          </p>
        </div>
      </header>
      <div className="alert">
        Curriculum Approval Pending • No Live Sales • Preview Sample Modules
        Only
      </div>
      {result.state === "unavailable" && (
        <p className="wrap" role="alert">
          The catalogue is temporarily unavailable.
        </p>
      )}
      {result.courses.length > 0 && (
        <section className="wrap section">
          {result.courses.map((c) => (
            <article className="track" key={c.id}>
              <h2>{c.title}</h2>
              <p>{c.summary}</p>
              <Link className="pill blue" href={"/academy/courses/" + c.slug}>
                Inspect Course Detail
              </Link>
            </article>
          ))}
        </section>
      )}
      {config.demoEnabled ? (
        <CourseStream />
      ) : (
        !result.courses.length && (
          <div className="wrap section">
            <h2>No Approved Courses Active</h2>
          </div>
        )
      )}
    </>
  );
}
