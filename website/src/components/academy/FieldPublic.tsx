import Link from "next/link";
import type { CatalogueResult } from "@/lib/academy/catalogue";
import { course, policies, policyFields, topics } from "./field-content";
import { demoUrl } from "@/lib/academy/demo-screens";
import { screens } from "@/lib/academy/demo-screens";
import { Inquiry } from "./Inquiry";

const demo = demoUrl;
const sample = "/academy/demo/lesson?mode=preview";
function Heading({
  label,
  title,
  lead,
}: {
  label: string;
  title: string;
  lead: string;
}) {
  return (
    <header>
      <span className="field-label">{label}</span>
      <h1>{title}</h1>
      <p className="field-lead">{lead}</p>
    </header>
  );
}
function Portrait() {
  return (
    <figure>
      <div className="field-plate field-portrait">
        <span className="field-label">Portrait pending approval</span>
        <strong>RAHUL JAKHAR · DUBAI</strong>
      </div>
      <figcaption>
        RAHUL JAKHAR · REAL ESTATE SALES & CONTENT CREATOR, DUBAI
      </figcaption>
    </figure>
  );
}
function Topics() {
  return (
    <div className="field-grid">
      {topics.map(([title, description]) => (
        <article key={title} className="field-card">
          <span className="field-pill">EXPLORING TOPIC — NOT YET FOR SALE</span>
          <h3>{title}</h3>
          <p>{description}</p>
        </article>
      ))}
    </div>
  );
}
function Projects({ gallery = false }: { gallery?: boolean }) {
  return (
    <div className={gallery ? "field-grid" : "field-work"}>
      {course.projects.map((project, i) => (
        <article className="field-card" key={project.title}>
          <div className="field-plate">
            <span className="field-label">{project.plate}</span>
            <strong>{project.format}</strong>
          </div>
          <span className="field-pill info">{project.badge}</span>
          <h3>{project.title}</h3>
          <p>{project.summary}</p>
          <Link href={demo("project") + "?item=" + i}>
            {project.cta} <span aria-hidden="true">↗</span>
          </Link>
        </article>
      ))}
    </div>
  );
}
function Sample() {
  return (
    <article className="field-panel field-split">
      <div className="field-plate field-course">
        <span className="field-label">Course 01</span>
        <strong>SAMPLE FOR REVIEW ONLY</strong>
      </div>
      <div className="field-stack">
        <span className="field-pill info">SAMPLE FOR REVIEW ONLY</span>
        <h2>{course.title}</h2>
        <p>{course.subtitle}</p>
        <small>{course.duration}</small>
        <div className="field-actions">
          <Link className="field-btn" href={demo("course")}>
            View course details
          </Link>
          <Link className="field-btn alt" href={sample}>
            Open free sample
          </Link>
        </div>
      </div>
    </article>
  );
}
export function DispatchHome({
  catalogue,
  review = false,
}: {
  catalogue?: CatalogueResult;
  review?: boolean;
}) {
  const toWork = review ? demo("work") : "/#work";
  const toCourses = review ? demo("courses") : "/academy/courses";
  const contact = review ? demo("contact") : "/#contact";
  const courses = catalogue?.courses ?? [];
  return (
    <div className="field-wrap">
      <section className="field-hero">
        <div>
          <span className="field-label">
            GURUGRAM TO DUBAI · PROPERTY MEDIA & COURSES
          </span>
          <h1>
            {courses.length
              ? "Self-paced courses and selected property media from Gurugram to Dubai."
              : "Practical property media and real-estate career prep, shared from the field."}
          </h1>
          <p className="field-lead">
            I am Rahul Jakhar, a real-estate content creator from Gurugram now
            working in Dubai sales. This site brings together my selected
            property work and upcoming self-paced courses.
          </p>
          <div className="field-actions">
            <Link
              className="field-btn"
              href={courses.length ? toCourses : toWork}
            >
              {courses.length ? "Explore Courses" : "View Selected Work"}
            </Link>
            <Link
              className="field-btn alt"
              href={courses.length ? toWork : toCourses}
            >
              {courses.length
                ? "View Selected Work"
                : "Explore Upcoming Courses"}
            </Link>
          </div>
        </div>
        <Portrait />
      </section>
      <section className="field-band field-grid">
        <article className="field-card">
          <span className="field-label">01 / FOR PROSPECTIVE LEARNERS</span>
          <h3>Learn practical skills at your own pace</h3>
          <p>
            Courses are in preparation covering moving to Dubai, building a
            property media portfolio, practical skills, and job search prep.
            Nothing is on sale yet, and no waitlist is open.
          </p>
          <Link href={toCourses}>See planned topics and previews ↗</Link>
        </article>
        <article className="field-card">
          <span className="field-label">
            02 / FOR BROKERAGES, DEVELOPERS & HIRING TEAMS
          </span>
          <h3>Explore selected property work and connect directly</h3>
          <p>
            Review video walkthroughs, campaign samples, and production context
            across Gurugram and Dubai, or send a direct inquiry for
            collaborations and roles.
          </p>
          <Link href={toWork}>Browse selected work ↗</Link>
          <Link href={review ? contact + "?topic=work" : contact}>
            Send a work inquiry ↗
          </Link>
        </article>
      </section>
      <section className="field-band">
        <div className="field-title">
          <div>
            <span className="field-label">03 / SELECTED WORK</span>
            <h2>Recent property media and projects</h2>
          </div>
          <Link href={toWork}>All selected work ↗</Link>
        </div>
        {review ? (
          <Projects />
        ) : (
          <div className="field-tinted">
            <Link href={toWork}>View Selected Work</Link>
          </div>
        )}
      </section>
      <section className="field-band">
        {catalogue?.state === "unavailable" ? (
          <p role="alert">
            Something went wrong loading this page. Try again in a moment.
          </p>
        ) : courses.length ? (
          <Published catalogue={catalogue!} />
        ) : (
          <div className="field-tinted">
            <span className="field-label">04 / COURSES IN PREPARATION</span>
            <span className="field-pill">PRELAUNCH — NOT YET FOR SALE</span>
            <h2>What is being built — and what is not live yet</h2>
            <p>
              Course syllabus details, pricing, access terms, and release dates
              are still being finalized. When approved, each course will include
              clear learning objectives, a free sample lesson, and transparent
              policies before any checkout.
            </p>
            <Topics />
            <Link href={toCourses}>View course overview ↗</Link>
          </div>
        )}
      </section>
      <section className="field-band field-title">
        <div>
          <h2>Have a work inquiry or curriculum question?</h2>
          <p>
            Brokerages, agencies, hiring managers, and prospective students can
            write directly using the inquiry form.
          </p>
        </div>
        <Link href={contact} className="field-btn">
          Contact Rahul
        </Link>
      </section>
    </div>
  );
}
function Published({ catalogue }: { catalogue: CatalogueResult }) {
  return (
    <div className="field-work">
      {catalogue.courses.map((item) => (
        <article key={item.id} className="field-card">
          <span className="field-pill">SELF-PACED COURSE</span>
          <h3>{item.title}</h3>
          <p>{item.summary}</p>
          <Link href={"/academy/courses/" + item.slug}>
            View course details
          </Link>
        </article>
      ))}
    </div>
  );
}
export function DispatchCourses({
  catalogue,
  review = false,
}: {
  catalogue?: CatalogueResult;
  review?: boolean;
}) {
  return (
    <div className="field-wrap field-page field-stack">
      <Heading
        label="03 / COURSES"
        title="Self-paced practical courses"
        lead={
          catalogue?.courses.length
            ? "Self-paced courses and selected property media from Gurugram to Dubai."
            : "Courses are currently in preparation. Browse planned topic areas below to understand the focus before any release."
        }
      />
      {catalogue?.state === "unavailable" ? (
        <p role="alert">
          Something went wrong loading this page. Try again in a moment.
        </p>
      ) : catalogue?.courses.length ? (
        <Published catalogue={catalogue} />
      ) : (
        <>
          <div className="field-tinted">
            Public sales, open signups, and waitlists are disabled. No payment
            methods or launch dates are active.
          </div>
          <Topics />
          {review && <Sample />}
          <div className="field-panel">
            <h3>Important scope note</h3>
            <p>
              Courses and resources on Realty by Rahul focus strictly on
              practical skills and personal preparation. Nothing published on
              this site constitutes immigration, legal, tax, or financial
              advice, nor does any course guarantee employment, visa
              sponsorship, or earnings.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
export function Project({ index }: { index: number }) {
  const project = course.projects[index] ?? course.projects[0];
  return (
    <div className="field-wrap field-page field-stack">
      <Link href={demo("work")}>← Back to Selected Work</Link>
      <span className="field-pill info">{project.badge}</span>
      <Heading
        label={project.format}
        title={project.title}
        lead={project.summary}
      />
      <div className="field-video">Media asset pending upload or clearance</div>
      <div className="field-row">
        <Link href={demo("project") + "?item=" + ((index + 2) % 3)}>
          Previous project
        </Link>
        <Link href={demo("contact") + "?topic=work"}>
          Inquire about similar work
        </Link>
        <Link href={demo("project") + "?item=" + ((index + 1) % 3)}>
          Next project
        </Link>
      </div>
    </div>
  );
}
export function Work() {
  return (
    <div className="field-wrap field-page field-stack">
      <Heading
        label="02 / SELECTED WORK"
        title="Selected property media and field projects"
        lead="Examples of property storytelling, visual production, and real-estate presentation for teams, brokerages, and hiring managers."
      />
      <Projects gallery />
      <Link href={demo("contact") + "?topic=work"}>
        Discuss a project or role ↗
      </Link>
    </div>
  );
}
export function About() {
  return (
    <div className="field-wrap">
      <div className="field-hero">
        <div>
          <Heading
            label="01 / ABOUT RAHUL"
            title="From Gurugram to Dubai real estate and property media"
            lead="Rahul Jakhar began creating real-estate content in Gurugram before relocating to Dubai, where he works in property sales and continues producing real-estate media."
          />
          <p>{course.instructor}</p>
          <div className="field-actions">
            <Link href={demo("work")} className="field-btn">
              View Selected Work
            </Link>
            <Link href={demo("contact")} className="field-btn alt">
              Contact Rahul
            </Link>
          </div>
        </div>
        <Portrait />
      </div>
      <section className="field-band">
        <h2>Important scope note</h2>
        <p>
          Courses and resources on Realty by Rahul focus strictly on practical
          skills and personal preparation. Nothing published on this site
          constitutes immigration, legal, tax, or financial advice, nor does any
          course guarantee employment, visa sponsorship, or earnings.
        </p>
      </section>
    </div>
  );
}
export function Course() {
  const sections = [
    course.audience,
    course.boundaries,
    course.objectives,
    course.prerequisites,
  ];
  const headings = [
    "Who this course is for",
    "Who this course is not for",
    "What you will learn",
    "Prerequisites",
  ];
  return (
    <div className="field-wrap field-page field-split">
      <article className="field-stack">
        <span className="field-pill info">SAMPLE FOR REVIEW ONLY</span>
        <h1>{course.title}</h1>
        <p className="field-lead">{course.subtitle}</p>
        <p>{course.overview}</p>
        {sections.map((items, i) => (
          <section key={headings[i]}>
            <h2>{headings[i]}</h2>
            <ul>
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
        <h2>Course curriculum</h2>
        {course.modules.map((module, i) => (
          <details className="field-panel" key={module.title} open={i === 0}>
            <summary>{module.title}</summary>
            {module.lessons.map((lesson, j) => (
              <div className="field-row" key={lesson.title}>
                <span>{lesson.title}</span>
                <small>
                  {lesson.duration} · {lesson.kind}
                </small>
                {i === 0 && j === 0 && (
                  <Link href={sample}>Open sample lesson</Link>
                )}
              </div>
            ))}
          </details>
        ))}
        <h2>Instructor</h2>
        <p>{course.instructor}</p>
        <Link href={demo("about")}>Read Rahul’s story</Link>
        <h2>Access terms, policies & FAQs</h2>
        <p>
          Syllabus, pricing, currency, access term, and release date are still
          pending approval. No purchase or waitlist signup is open.
        </p>
        <Link href={demo("refund")}>Refund Policy</Link>
      </article>
      <aside className="field-panel field-stack">
        <span className="field-pill">PRELAUNCH PREVIEW — NOT FOR SALE</span>
        <h2>Course not yet available for purchase</h2>
        <p>
          Syllabus, pricing, currency, access term, and release date are still
          pending approval. No purchase or waitlist signup is open.
        </p>
        <p>{course.duration}</p>
        <p>{course.price}</p>
        <p>{course.access}</p>
        <Link className="field-btn" href={sample}>
          Open sample lesson
        </Link>
        <Link href={demo("contact") + "?topic=course"}>
          Ask a question about this topic
        </Link>
      </aside>
    </div>
  );
}
export function Policy({ name }: { name: (typeof policies)[number][0] }) {
  const copy = policies.find(([id]) => id === name)?.[1];
  return (
    <div className="field-wrap field-page field-stack field-prose">
      <h1>{screens[name]}</h1>
      <span className="field-pill">INTERIM PRELAUNCH WORDING</span>
      <p>
        This policy is neutral interim text for platform preview. Final seller
        identity, licensing, tax treatment, and commercial terms are pending
        approval before any live sales begin.
      </p>
      <p>{copy}</p>
      {name !== "accessibility" && (
        <dl className="field-panel">
          {policyFields.map(([title, value]) => (
            <div className="field-row" key={title}>
              <dt>{title}</dt>
              <dd className="field-label">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <Link href={demo("contact") + "?topic=accessibility"}>Contact Rahul</Link>
    </div>
  );
}
export function Contact({ topic }: { topic: string }) {
  return (
    <div className="field-wrap field-page field-split">
      <div>
        <Heading
          label="04 / CONTACT"
          title="Send a direct inquiry"
          lead="For Dubai brokerages, developers, agencies, hiring managers, or genuine questions about upcoming courses and learner support."
        />
        <p className="field-tinted">
          Submitting this form sends a message directly. It does not create an
          account or join a course waitlist.
        </p>
      </div>
      <Inquiry topic={topic} />
    </div>
  );
}
