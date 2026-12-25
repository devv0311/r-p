import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { projects } from "@/components/site/content";
import { academyConfig } from "@/lib/academy/config";
export default async function Project({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const index = projects.findIndex((p) => p.slug === slug);
  if (!academyConfig().demoEnabled || index < 0) notFound();
  const project = projects[index];
  return (
    <>
      <div className="banner">
        <div className="wrap">
          <span className="tag">Sample Work Detail • Staging Content</span>
          <h1>{project.title}</h1>
          <p>{project.meta}</p>
          <Image
            className="cinema"
            width={1672}
            height={941}
            src={"/transit/" + project.art + ".webp"}
            alt="Illustrative staging artwork"
          />
        </div>
      </div>
      <article className="wrap section prose">
        <h2>Objective & Buyer Question</h2>
        <p>{project.summary}</p>
        {index === 0 && (
          <>
            <p>
              Demonstrates how to answer a relocating renter&apos;s real
              concerns—natural glare, layout flow, and neighborhood
              walkability—within the first ten seconds.
            </p>
            <h2>Production Breakdown</h2>
            <p>
              Shot with a compact gimbal and wireless lavalier. Three-beat arc:
              street arrival hook, living-space scale check, and transparent
              pros-and-cons sign-off.
            </p>
            <h2>Hiring Team Takeaway</h2>
            <p>
              Shows repeatable scripting, clean audio discipline, and sales-room
              awareness without clickbait claims.
            </p>
          </>
        )}
        <div className="actions">
          <Link className="pill blue" href="/inquire">
            Inquire About Similar Work
          </Link>
          <Link className="pill outline" href="/portfolio">
            Back to Portfolio
          </Link>
        </div>
        <div className="actions">
          <Link href={"/portfolio/" + projects[(index + 2) % 3].slug}>
            ← Previous
          </Link>
          <Link href={"/portfolio/" + projects[(index + 1) % 3].slug}>
            Next →
          </Link>
        </div>
      </article>
    </>
  );
}
