"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "@phosphor-icons/react";
import { Switcher, useAudience } from "./Navigation";
import { chapters, courses, projects } from "./content";

export function Story() {
  const [chapter, setChapter] = useState(0);
  return (
    <>
      <section className="banner violet picture">
        <div className="wrap">
          <h1>From Gurgaon sales floors to Dubai property storytelling.</h1>
          <p className="lead">
            Rahul Jakhar works at the intersection of real-estate sales and
            digital media—translating complex moves and developments into clear,
            human stories.
          </p>
        </div>
      </section>
      <section className="wrap section">
        <div className="flow">
          {[
            "Gurgaon Sales Floor",
            "Camera in Hand",
            "Moving to Dubai",
            "Teaching the Craft",
          ].map((name, i) => (
            <button
              key={name}
              onClick={() => setChapter(i)}
              aria-pressed={i === chapter}
              className="pill outline"
            >
              {name}
            </button>
          ))}
        </div>
        <input
          type="range"
          aria-label="Story chapter"
          min={0}
          max={3}
          value={chapter}
          onChange={(e) => setChapter(Number(e.target.value))}
        />
        <h2 aria-live="polite">{chapters[chapter]}</h2>
        <div className="actions">
          <Link className="pill blue" href="/portfolio">
            View Work Samples <ArrowUpRight />
          </Link>
          <Link className="pill outline" href="/inquire">
            Send a Hiring Inquiry
          </Link>
        </div>
      </section>
    </>
  );
}
export function Portfolio({ preview }: { preview: boolean }) {
  const [filter, setFilter] = useState("All Samples");
  const { audience } = useAudience();
  const shown = projects.filter(
    (p) => filter === "All Samples" || filter === p.format,
  );
  if (audience === "learners") shown.reverse();
  return (
    <div className="wrap section">
      <h1>{preview ? "Sample Work & Story Reels" : "Portfolio"}</h1>
      {preview ? (
        <>
          <p className="lead">
            Clearly labelled staging samples demonstrating pacing, hook clarity,
            buyer empathy, and production structure.
          </p>
          <Switcher />
          <div className="filters flow">
            {["All Samples", ...projects.map((p) => p.format)].map((name) => (
              <button
                key={name}
                className="pill outline"
                aria-pressed={name === filter}
                onClick={() => setFilter(name)}
              >
                {name}
              </button>
            ))}
          </div>
          {shown.map((p) => (
            <article className="row reel" key={p.slug}>
              <Link
                href={"/portfolio/" + p.slug}
                className="frame"
                aria-label={p.title}
              >
                <Image
                  src={"/transit/" + p.art + ".webp"}
                  width={1672}
                  height={941}
                  alt=""
                />
                <span>{p.format}</span>
              </Link>
              <div>
                <span className="tag">{p.meta}</span>
                <h2>{p.title}</h2>
                <p>{p.summary}</p>
                <Link className="pill blue" href={"/portfolio/" + p.slug}>
                  Inspect Work Details
                  <ArrowUpRight />
                </Link>
              </div>
            </article>
          ))}
        </>
      ) : (
        <Link className="pill blue" href="/inquire">
          Inquire about Rahul’s work
        </Link>
      )}
    </div>
  );
}
export function CourseStream() {
  const { audience } = useAudience();
  const tracks = audience === "teams" ? [...courses].reverse() : courses;
  return (
    <div className="wrap section">
      <Switcher />
      {tracks.map((c, i) => (
        <article className="track" key={c.slug}>
          <span className="tag">{c.meta}</span>
          <h2>{c.title}</h2>
          <p>{c.summary}</p>
          <div className="actions">
            <Link className="pill blue" href={"/courses/" + c.slug}>
              Inspect Course Detail
              <ArrowUpRight />
            </Link>
            {c.slug === "property-reels" && (
              <Link className="pill outline" href="/sample-lesson">
                Watch Free Sample Lesson
              </Link>
            )}
          </div>
          <span className="track-index" aria-hidden="true">
            {i === 0 ? "↗" : "→"}
          </span>
        </article>
      ))}
    </div>
  );
}
const moduleNotes = [
  "Compare two opening shots. Lead with a detail the buyer can see immediately.",
  "Use the door frame and window edges to check that vertical lines stay straight.",
  "Turn one question about glare, noise or access into a short visual explanation.",
  "Collect a walkthrough, an explainer and a storyboard that show how you work.",
];
export function Curriculum({ modules }: { modules: string[] }) {
  const [active, setActive] = useState(0);
  return (
    <section className="wrap section">
      <h2>Sample Module Outline</h2>
      <input
        type="range"
        min="0"
        max={modules.length - 1}
        aria-label="Module"
        value={active}
        onChange={(e) => setActive(Number(e.target.value))}
      />
      {modules.map((title, i) => (
        <button
          key={title}
          className="module"
          aria-expanded={i === active}
          onClick={() => setActive(i)}
        >
          {title}
          <span>{i === active ? "−" : "+"}</span>
        </button>
      ))}
      <p className="note" role="status">
        {modules[0].startsWith("Sample Module")
          ? moduleNotes[active]
          : chapters[active]}
      </p>
      <p>
        Important: Educational sample only. Completing modules does not grant
        accreditation, licensing, income guarantees, or guaranteed employment.
      </p>
    </section>
  );
}
