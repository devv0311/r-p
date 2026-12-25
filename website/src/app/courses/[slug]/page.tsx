import Link from "next/link";
import { notFound } from "next/navigation";
import { academyConfig } from "@/lib/academy/config";
import { courses } from "@/components/site/content";
import { Curriculum } from "@/components/site/Views";
export default async function Detail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const track = courses.find((c) => c.slug === slug);
  if (!academyConfig().demoEnabled || !track) notFound();
  return (
    <>
      <div className="banner">
        <div className="wrap">
          <span className="tag">
            Draft Curriculum • Approval Pending • Live Enrollment Closed
          </span>
          <h1>{track.title}</h1>
          <p className="lead">
            {slug === "property-reels"
              ? "A practical walkthrough of filming, scripting, and packaging real-estate stories for mobile audiences—built from day-to-day sales and field shooting."
              : track.summary}
          </p>
          <p>Sample List Price: AED 0 Preview (Live Pricing Pending)</p>
          <div className="actions">
            <Link className="pill volt" href="/sample-lesson">
              Open Sample Lesson
            </Link>
            <Link className="pill white" href="/checkout/review">
              Review Sample Checkout
            </Link>
          </div>
        </div>
      </div>
      <Curriculum modules={track.modules} />
    </>
  );
}
