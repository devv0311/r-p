"use client";
import { useState, useRef, type ReactNode } from "react";
import Link from "next/link";
import { demoUrl as url } from "@/lib/academy/demo-screens";
import { course, lessons } from "./field-content";
import { useDemo } from "./DemoProvider";
import {
  About,
  Contact,
  Course,
  DispatchCourses,
  DispatchHome,
  Policy,
  Project,
  Work,
} from "./FieldPublic";
import { type DemoScreen } from "@/lib/academy/demo-screens";
import { Studio, Operations } from "./StudioPreview";

function Focus({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="field-wrap field-page field-narrow field-stack">
      <h1>{title}</h1>
      <span className="field-pill info">SAMPLE FOR REVIEW ONLY</span>
      <section className="field-panel field-stack">{children}</section>
    </div>
  );
}
function Access() {
  const [code, setCode] = useState(false);
  const [error, setError] = useState("");
  return (
    <Focus title="Sign in to Realty by Rahul">
      <div className="field-tinted">
        <h3>Invitation-only access</h3>
        <p>
          Public registration is closed. Only invited learners and authorized
          staff can sign in with a one-time email verification code.
        </p>
      </div>
      <p>
        Design review only. Use the sample address and code 123456. No emails
        will be sent.
      </p>
      <form
        className="field-stack"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          if (!code) {
            if (data.get("email") !== "learner@example.invalid") {
              setError(
                "Sign-in could not be started for this address. Public signups are disabled; access is by invitation only.",
              );
              return;
            }
            setError("");
            setCode(true);
          } else if (data.get("code") === "123456") {
            setError("");
            setCode(false);
            event.currentTarget.reset();
            window.location.assign(url("dashboard"));
          } else
            setError(
              "That verification code is incorrect or expired. Check your latest email or request a new code.",
            );
        }}
      >
        {code ? (
          <>
            <h2>Enter your verification code</h2>
            <label>
              6-digit verification code
              <input
                inputMode="numeric"
                pattern="[0-9]{6}"
                autoComplete="off"
                name="code"
                required
                maxLength={6}
                placeholder="123456"
              />
              <small>You can paste the full 6-digit code directly.</small>
            </label>
            <button className="field-btn">Verify and sign in</button>
            <button
              type="button"
              onClick={() => {
                setCode(false);
                setError("");
              }}
            >
              Use a different email
            </button>
          </>
        ) : (
          <>
            <label>
              Invited email address
              <input
                type="email"
                name="email"
                autoComplete="off"
                required
                defaultValue="learner@example.invalid"
              />
            </label>
            <button className="field-btn">Send 6-digit code</button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
      <Link href={url("contact") + "?topic=support"}>
        Trouble signing in? Contact support
      </Link>
    </Focus>
  );
}
function Account() {
  const [saved, setSaved] = useState(false);
  const { preferences, setPreferences } = useDemo();
  return (
    <Focus title="Account & preferences">
      <h2>Signed-in details</h2>
      <div className="field-row">
        Email <span>learner@example.invalid</span>
      </div>
      <div className="field-row">
        Access type <span>Invited Learner</span>
      </div>
      <div className="field-row">
        Account status <span>Active</span>
      </div>
      <Link href={url("auth")}>Sign out</Link>
      <form
        className="field-stack"
        onChange={() => setSaved(false)}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          setPreferences({
            captions: data.has("captions"),
            motion: data.has("motion"),
          });
          setSaved(true);
        }}
      >
        <h2>Viewing & accessibility preferences</h2>
        <label className="field-check">
          <input
            type="checkbox"
            name="captions"
            defaultChecked={preferences.captions}
          />
          Always turn captions on when available
        </label>
        <label className="field-check">
          <input
            type="checkbox"
            name="motion"
            defaultChecked={preferences.motion}
          />
          Reduce interface motion
        </label>
        <label>
          Interface language
          <select disabled>
            <option>English (Current)</option>
          </select>
          <small>Future translations will appear here when published.</small>
        </label>
        <button className="field-btn">Save preferences</button>
        {saved && <p role="status">Preferences saved.</p>}
      </form>
    </Focus>
  );
}
function Checkout() {
  return (
    <Focus title="Review your order">
      <h2>{course.title}</h2>
      <p>{course.price}</p>
      <p>{course.access}</p>
      <p>
        Payment details are entered exclusively on our payment partner&apos;s
        hosted checkout page. This site never collects or stores your card
        details.
      </p>
      <label className="field-check">
        <input type="checkbox" disabled />I have read the Terms of Use and
        Refund Policy and understand course access activates only after payment
        verification.
      </label>
      <div className="field-tinted">
        Checkout is blocked because approved pricing, currency, or policy terms
        are missing.
      </div>
      <button disabled className="field-btn">
        Continue to hosted checkout
      </button>
      <Link href={url("course")}>Cancel and return to course</Link>
    </Focus>
  );
}
function Result() {
  const [state, setState] = useState(0);
  const messages = [
    [
      "Confirming payment with server...",
      "Wait a moment while we verify your payment status. Do not submit another payment.",
    ],
    [
      "Enrolment verified",
      "Your payment is confirmed and your course is ready in your library.",
    ],
    [
      "Checkout cancelled",
      "You left hosted checkout before completing payment. No charge was made.",
    ],
    [
      "Payment not completed",
      "The payment did not succeed and no enrolment was created.",
    ],
  ];
  return (
    <Focus title={messages[state][0]}>
      <p>{messages[state][1]}</p>
      {state === 1 && (
        <>
          <Link href={url("dashboard")} className="field-btn">
            Open course in library
          </Link>
          <Link href={url("orders")}>View payment record</Link>
        </>
      )}
      {state > 1 && (
        <Link className="field-btn alt" href={url("checkout")}>
          {state === 2 ? "Return to order review" : "Try payment again"}
        </Link>
      )}
      <label>
        Review payment status
        <select
          value={state}
          onChange={(e) => setState(Number(e.target.value))}
        >
          {messages.map(([title], i) => (
            <option value={i} key={title}>
              {title}
            </option>
          ))}
        </select>
      </label>
    </Focus>
  );
}
function Orders() {
  return (
    <div className="field-wrap field-page field-stack field-prose">
      <h1>Order history</h1>
      <section className="field-panel field-stack">
        <span className="field-pill info">
          PAYMENT RECORD — NOT A TAX INVOICE
        </span>
        <h2>{course.title}</h2>
        <p>{course.price}</p>
        <p>{course.access}</p>
        <button className="field-btn alt" onClick={() => window.print()}>
          Print payment record
        </button>
      </section>
    </div>
  );
}
function Progress() {
  const { completed } = useDemo();
  const percent = Math.round((completed.length * 100) / lessons.length);
  return (
    <div>
      <progress
        className="field-progress"
        value={completed.length}
        max={lessons.length}
        aria-label="Course progress"
      />
      <small>
        {completed.length} of {lessons.length} lessons completed ({percent}%)
      </small>
    </div>
  );
}
function Library() {
  const { current } = useDemo();
  return (
    <div className="field-wrap field-page field-stack">
      <h1>My library</h1>
      <section className="field-panel field-stack field-saved">
        <span className="field-label">CONTINUE WHERE YOU LEFT OFF</span>
        <h2>{course.title}</h2>
        <h3>{lessons[current].title}</h3>
        <Progress />
        <Link href={url("lesson")} className="field-btn">
          Resume lesson
        </Link>
      </section>
      <div className="field-grid">
        <article className="field-card">
          <div className="field-plate field-course">
            <span className="field-label">Course 01</span>
            <strong>SAMPLE FOR REVIEW ONLY</strong>
          </div>
          <span className="field-pill success">ACTIVE</span>
          <h3>{course.title}</h3>
          <Progress />
          <Link href={url("lesson")}>Continue course</Link>
        </article>
      </div>
    </div>
  );
}
function Lesson({ preview }: { preview: boolean }) {
  const { current, completed, select, toggle, preferences } = useDemo();
  const index = preview ? 0 : current;
  const lesson = lessons[index];
  const [locked, setLocked] = useState(false);
  const [time, setTime] = useState("00:00");
  const [show, setShow] = useState(true);
  const [captions, setCaptions] = useState(preferences.captions);
  const [notice, setNotice] = useState("");
  const drawer = useRef<HTMLDialogElement>(null);
  function move(n: number) {
    drawer.current?.close();
    if (preview && n !== 0) {
      setLocked(true);
      return;
    }
    setNotice("");
    setLocked(false);
    select(n);
    setTime("00:00");
  }
  const outline = (
    <>
      <h3>{course.title}</h3>
      <Progress />
      {course.modules.map((module, i) => (
        <details key={module.title} open={Math.floor(index / 3) === i}>
          <summary>{module.title}</summary>
          {module.lessons.map((item, j) => {
            const n = i * 3 + j;
            return (
              <button
                key={item.title}
                aria-current={n === index ? "step" : undefined}
                onClick={() => move(n)}
              >
                <span>
                  {completed.includes(n)
                    ? "✓"
                    : preview && n > 0
                      ? "Locked"
                      : "○"}{" "}
                  {item.title}
                </span>
                <small>{item.duration}</small>
              </button>
            );
          })}
        </details>
      ))}
    </>
  );
  const buttons = (
    <>
      <button disabled={!index} onClick={() => move(index - 1)}>
        Previous lesson
      </button>
      <button
        disabled={index === lessons.length - 1}
        onClick={() => move(index + 1)}
      >
        Next lesson
      </button>
    </>
  );
  return (
    <div className="field-wrap field-page field-lesson">
      <aside className="field-outline field-panel">{outline}</aside>
      <dialog ref={drawer} className="field-dialog" aria-label="Course outline">
        <button onClick={() => drawer.current?.close()}>Close ×</button>
        {outline}
      </dialog>
      <article className="field-pane field-stack">
        <div className="field-row">
          <button
            className="field-drawer"
            onClick={() => drawer.current?.showModal()}
            aria-label="Toggle course outline"
          >
            Course outline {index + 1}/{lessons.length}
          </button>
          <small>
            Module 0{1 + Math.floor(index / 3)} · Lesson{" "}
            {Math.floor(index / 3) + 1}.{(index % 3) + 1}
          </small>
          {buttons}
        </div>
        {preview && (
          <div className="field-tinted">
            Sample lesson preview. Remaining lessons in this course require
            enrolment.
          </div>
        )}
        {locked ? (
          <>
            <h2>Lesson unavailable</h2>
            <p>Your current account does not hold access to this lesson.</p>
            <button onClick={() => move(0)}>Open sample lesson</button>
          </>
        ) : (
          <>
            <h1>{lesson.title}</h1>
            {lesson.kind === "Video" && (
              <>
                <div className="field-video">
                  <span>Video processing — transcript available below</span>
                  <small>
                    {time} / {lesson.duration}
                  </small>
                  {captions && index === 0 && (
                    <p>{course.transcript.find(([t]) => t === time)?.[1]}</p>
                  )}
                </div>
                <div className="field-row">
                  <button
                    aria-pressed={captions}
                    onClick={() => setCaptions(!captions)}
                  >
                    Captions
                  </button>
                  <button aria-expanded={show} onClick={() => setShow(!show)}>
                    Lesson transcript
                  </button>
                </div>
              </>
            )}
            {index === 0 && (
              <div className="field-prose field-stack">
                {show && (
                  <section>
                    <h2>Lesson transcript</h2>
                    <p>
                      Select any timestamp to jump to that point in the video.
                    </p>
                    {course.transcript.map(([t, text]) => (
                      <button
                        key={t}
                        className="field-row"
                        aria-pressed={time === t}
                        onClick={() => setTime(t)}
                      >
                        <small>{t}</small>
                        <span>{text}</span>
                      </button>
                    ))}
                  </section>
                )}
                <p>{course.lessonText[0]}</p>
                <p>{course.lessonText[1]}</p>
                <div className="field-tinted">
                  <h3>{course.lessonText[2]}</h3>
                  <ul>
                    {course.lessonText.slice(3, 6).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
                <p>{course.lessonText[6]}</p>
              </div>
            )}
            <div className="field-panel">
              <h2>Downloadable resources</h2>
              <p>No downloadable resources attached to this lesson</p>
            </div>
            <div className="field-row">
              {!preview && (
                <button
                  className="field-btn"
                  aria-pressed={completed.includes(index)}
                  onClick={() => {
                    toggle(index);
                    setNotice(
                      completed.includes(index)
                        ? "Lesson marked incomplete."
                        : "Marked lesson complete. Progress is now " +
                            (completed.length + 1) +
                            " of " +
                            lessons.length +
                            " lessons.",
                    );
                  }}
                >
                  {completed.includes(index)
                    ? "Completed"
                    : "Mark lesson complete"}
                </button>
              )}
              {buttons}
            </div>
            <p role="status">{notice}</p>
          </>
        )}
      </article>
    </div>
  );
}
export function DemoWorkspace({
  screen,
  preview,
  item,
  topic,
}: {
  screen: DemoScreen;
  preview: boolean;
  item: number;
  topic: string;
}) {
  switch (screen) {
    case "home":
    case "launch":
      return <DispatchHome review />;
    case "work":
      return <Work />;
    case "project":
      return <Project index={item} />;
    case "about":
      return <About />;
    case "courses":
      return <DispatchCourses review />;
    case "course":
      return <Course />;
    case "contact":
      return <Contact topic={topic} />;
    case "privacy":
    case "terms":
    case "refund":
    case "accessibility":
      return <Policy name={screen} />;
    case "auth":
      return <Access />;
    case "account":
      return <Account />;
    case "checkout":
      return <Checkout />;
    case "return":
      return <Result />;
    case "orders":
      return <Orders />;
    case "dashboard":
      return <Library />;
    case "lesson":
      return <Lesson preview={preview} />;
    case "admin":
      return <Studio />;
    case "operations":
      return <Operations />;
  }
}
