"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, ArrowRight, MapPin } from "@phosphor-icons/react";
import { Switcher, useAudience } from "./Navigation";
import { chapters } from "./content";

function Pathway({ learner }: { learner: boolean }) {
  return (
    <section className={"strip " + (learner ? "learning" : "hiring")}>
      <div className="wrap row">
        <div>
          <h2>
            {learner
              ? "Built for creators breaking into property media and Dubai moves."
              : "Built for real-estate teams hiring sharp storytellers."}
          </h2>
          <p>
            {learner
              ? "Sample how to structure property shoots, build a credible starter reel, and approach content-plus-sales roles without hype."
              : "Review sample vertical walkthroughs, market explainers, and sales-aligned content workflows shaped by active field experience."}
          </p>
          <Link
            className="pill volt"
            href={learner ? "/courses" : "/portfolio"}
          >
            {learner ? "Browse Sample Curriculum" : "Open Sample Portfolio"}
            <ArrowUpRight />
          </Link>
        </div>
        <Image
          src={learner ? "/transit/story.webp" : "/transit/walkthrough.webp"}
          width={1672}
          height={941}
          alt={
            learner
              ? "A floor plan and a phone beside a city window"
              : "A camera framing a waterfront balcony"
          }
        />
      </div>
    </section>
  );
}
export function Home({
  preview,
  enabled,
}: {
  preview: boolean;
  enabled: boolean;
}) {
  const { audience } = useAudience();
  const [city, setCity] = useState(0);
  const learner = audience === "learners";
  const ticker = preview
    ? "Sample staging environment • Curriculum approval pending • No live sales • Gurgaon → Dubai field notes"
    : "Gurgaon → Dubai • Property media • Real estate sales • Rahul Jakhar";
  return (
    <>
      <section className="hero">
        <div className="aperture">
          <Image
            src="/transit/horizon.webp"
            alt="Editorial illustration of a filmmaker carrying a camera beside a glass skyline"
            fill
            priority
            unoptimized
          />
          <span className="finder" aria-hidden="true" />
        </div>
        <div className="wrap hero-copy">
          {enabled && <Switcher />}
          <h1>
            Gurgaon hustle.
            <br />
            Dubai skyline.
            <br />
            <span>
              Real estate
              <br className="phone" /> told cleanly.
            </span>
          </h1>
          <p className="lead">
            Rahul Jakhar builds property reels, sales narratives, and relocation
            playbooks for buyers, teams, and aspiring creators.
          </p>
          <div className="actions">
            <Link
              href="/portfolio"
              className={"pill " + (learner ? "white" : "volt")}
            >
              {preview ? "Explore Work Samples" : "Explore Portfolio"}
              <ArrowUpRight weight="bold" />
            </Link>
            {enabled && (
              <Link
                href="/courses"
                className={"pill " + (learner ? "volt" : "white")}
              >
                {preview ? "Preview Sample Course" : "Explore Courses"}
                <ArrowRight weight="bold" />
              </Link>
            )}
          </div>
        </div>
        <div className="ticker" aria-label={ticker}>
          <div aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i}>{ticker} • </span>
            ))}
          </div>
        </div>
      </section>
      {learner && enabled && <Pathway learner />}
      {preview ? (
        <Pathway learner={false} />
      ) : (
        <section className="wrap section">
          <h2>Property stories for hiring teams.</h2>
          <Link className="pill blue" href="/inquire">
            Send a Hiring Inquiry <ArrowUpRight />
          </Link>
        </section>
      )}
      {!learner && enabled && <Pathway learner />}
      <section className="wrap section cities">
        <div className="actions">
          {["Gurgaon Field", "Dubai Market"].map((label, i) => (
            <button
              key={label}
              aria-pressed={i === city}
              className="pill outline"
              onClick={() => setCity(i)}
            >
              <MapPin />
              {label}
            </button>
          ))}
        </div>
        <h2 aria-live="polite">{chapters[city ? 2 : 0]}</h2>
        <Link className="pill blue" href="/story">
          Story <ArrowUpRight />
        </Link>
      </section>
    </>
  );
}
