"use client";
import { useState, useRef } from "react";
import Link from "next/link";
import { demoUrl } from "@/lib/academy/demo-screens";
import { course } from "./field-content";

const tabs = [
  "Course details",
  "Curriculum & lessons",
  "Media & rights",
  "Resources & safety",
  "Pricing & access terms",
  "Review & publication",
];
export function Studio() {
  const [title, setTitle] = useState(course.title);
  const [draft, setDraft] = useState(title);
  const [tab, setTab] = useState(0);
  const [modules, setModules] = useState(course.modules);
  const [status, setStatus] = useState("All changes saved");
  const dialog = useRef<HTMLDialogElement>(null);
  function move(index: number, delta: number) {
    const next = modules.slice();
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    setModules(next);
    setStatus("Unsaved changes");
  }
  return (
    <div className="field-wrap field-page field-stack">
      <div className="field-row">
        <h1>Course studio</h1>
        <button
          className="field-btn"
          onClick={() => dialog.current?.showModal()}
        >
          New draft course
        </button>
      </div>
      <dialog
        ref={dialog}
        className="field-dialog"
        aria-label="New draft course"
      >
        <form
          className="field-stack"
          onSubmit={(e) => {
            e.preventDefault();
            const value = String(
              new FormData(e.currentTarget).get("title"),
            ).trim();
            if (!value) return;
            setDraft(value);
            setTitle(value);
            setTab(0);
            setStatus("Unsaved changes");
            dialog.current?.close();
          }}
        >
          <label>
            Working title
            <input required name="title" />
          </label>
          <label>
            Slug
            <input required name="slug" pattern="[a-z0-9-]+" />
          </label>
          <button className="field-btn">Create draft course</button>
          <button type="button" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
        </form>
      </dialog>
      <div className="field-panel field-stack">
        <span className="field-pill">DRAFT</span>
        <h2>{title}</h2>
        <div className="field-row">
          <span role="status">{status} · Design review only</span>
          <Link href={demoUrl("course")}>Preview as learner</Link>
          <button
            className="field-btn alt"
            onClick={() => {
              setTitle(draft);
              setStatus("All changes saved");
            }}
          >
            Save draft
          </button>
        </div>
        <nav aria-label="Studio sections" className="field-actions">
          {tabs.map((name, i) => (
            <button
              key={name}
              aria-pressed={tab === i}
              onClick={() => setTab(i)}
            >
              {name}
            </button>
          ))}
        </nav>
        {tab === 0 && (
          <label>
            Course title
            <input
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setStatus("Unsaved changes");
              }}
            />
          </label>
        )}
        {tab === 1 &&
          modules.map((module, i) => (
            <div className="field-row" key={module.title}>
              <h3>{module.title}</h3>
              <button onClick={() => move(i, -1)} disabled={i === 0}>
                Move up
              </button>
              <button
                onClick={() => move(i, 1)}
                disabled={i === modules.length - 1}
              >
                Move down
              </button>
            </div>
          ))}
        {tab === 2 && (
          <>
            <button disabled>Drop video file or browse</button>
            <label className="field-check">
              <input type="checkbox" disabled />I confirm Realty by Rahul holds
              rights to publish this video.
            </label>
            <label className="field-check">
              <input type="checkbox" disabled />I have reviewed captions for
              accuracy and timing.
            </label>
          </>
        )}
        {tab === 3 && <p>No downloadable resources attached to this lesson</p>}
        {tab === 4 && (
          <>
            <p>{course.price}</p>
            <p>{course.access}</p>
          </>
        )}
        {tab === 5 && (
          <p>
            Publication requires all readiness checks plus approval from a staff
            reviewer other than the course author.
          </p>
        )}
        <div className="field-tinted">
          <p>
            Publication requires all readiness checks plus approval from a staff
            reviewer other than the course author.
          </p>
          <button className="field-btn" disabled>
            Publication disabled in staging
          </button>
          <p>
            Live publication is disabled while the platform is in prelaunch
            staging.
          </p>
        </div>
      </div>
    </div>
  );
}
export function Operations() {
  return (
    <div className="field-wrap field-page field-stack">
      <h1>Operations</h1>
      <section className="field-panel field-stack">
        <span className="field-pill info">SAMPLE FOR REVIEW ONLY</span>
        <h2>Order history</h2>
        <p>No orders on this account yet.</p>
        <div className="field-row">
          <button className="field-btn alt" disabled>
            Request refund
          </button>
          <button className="field-btn alt" disabled>
            Approve refund
          </button>
        </div>
        <h2>Immutable audit history</h2>
        <p>No activity in this preview.</p>
      </section>
    </div>
  );
}
