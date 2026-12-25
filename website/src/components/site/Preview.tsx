"use client";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { courses, projects } from "./content";

export function Login() {
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <section className="signin">
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          if (!sent) {
            setSent(true);
            return;
          }
          if (data.get("code") === "123456")
            window.location.assign("/dashboard");
          else setMessage("Try the sample code 123456.");
        }}
      >
        <span className="tag">Invite-Only Access • Staging Gate</span>
        <h1>Sign In to Realty by Rahul</h1>
        <p>
          Public learner signup is currently pending approval. Access is
          restricted to invited reviewers, staff, and test learner accounts.
        </p>
        <p className="note">
          This is a simulation. No email is sent. Use only the sample details
          below.
        </p>
        {sent ? (
          <>
            <label>
              Preview code
              <input
                name="code"
                required
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                defaultValue="123456"
              />
            </label>
            <button className="pill blue">Open preview workspace</button>
          </>
        ) : (
          <>
            <label>
              Invited Email Address
              <input
                type="email"
                readOnly
                name="email"
                value="learner@example.invalid"
              />
            </label>
            <button className="pill blue">Preview sign-in</button>
          </>
        )}
        {message && <p role="alert">{message}</p>}
        <Link href="/inquire">Request Access via Inquiry</Link>
      </form>
    </section>
  );
}
function subscribeToProgress(update: () => void) {
  window.addEventListener("sample-progress", update);
  return () => window.removeEventListener("sample-progress", update);
}
export function Dashboard() {
  const complete = useSyncExternalStore(
    subscribeToProgress,
    () => sessionStorage.getItem("sample-complete") === "1",
    () => false,
  );
  return (
    <>
      <div className="banner lime">
        <div className="wrap">
          <span className="tag">Learner Workspace • Staging Account</span>
          <h1>Welcome back, Preview Learner</h1>
        </div>
      </div>
      <div className="wrap section">
        <h2>Sample Track in Progress</h2>
        <div className="track">
          <h3>{courses[0].title}</h3>
          <progress
            max={4}
            value={complete ? 1 : 0}
            aria-label="Sample progress"
          />
          <p>{complete ? 1 : 0} of 4 Sample Modules Viewed</p>
          <Link className="pill blue" href="/learn/property-reels/balcony">
            Launch Lesson Player
          </Link>
        </div>
        <h3>No Approved Courses Active</h3>
        <p>
          Curriculum approval and live sales are pending. Explore the free
          sample lesson meanwhile.
        </p>
        <div className="actions">
          <Link className="pill outline" href="/orders">
            Order History
          </Link>
          <Link href="/login" className="pill outline">
            Sign Out
          </Link>
        </div>
      </div>
    </>
  );
}
export function Checkout() {
  const [checked, setChecked] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  return (
    <>
      <div className="alert">
        Staging Checkout Verification Only — No Live Payment Is Collected
      </div>
      <div className="wrap section prose">
        <h1>Review Sample Order</h1>
        <h3>Sample Course: Property Reels That Earn Trust (Staging Preview)</h3>
        <p>Sample Total: AED 0.00 (Live Sales Paused)</p>
        <p>
          Live payment processing is intentionally disabled at the server layer
          until curriculum and compliance approval.
        </p>
        <label className="check">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => {
              setChecked(e.target.checked);
              setReviewed(false);
            }}
          />
          I acknowledge this is a staging verification flow. No real charge
          occurs, and curriculum approval is pending.
        </label>
        <button
          className="pill blue"
          disabled={!checked}
          onClick={() => setReviewed(true)}
        >
          Review verification state
        </button>
        {reviewed && (
          <p role="status">
            Server Access Check Required. This preview cannot issue enrolments
            or record payments.
          </p>
        )}
        <div className="actions">
          <Link href="/orders">Order History</Link>
          <Link href="/courses/property-reels">Back to course</Link>
        </div>
      </div>
    </>
  );
}
export function Orders() {
  return (
    <section className="wrap section">
      <h1>Sample Order & Verification History</h1>
      <p className="lead">
        No staging orders recorded yet. Review a sample course to test
        verification.
      </p>
      <div className="order">
        <span>STG-2026-014</span>
        <b>Sample Course: Property Reels That Earn Trust</b>
        <span>Example only · No charge</span>
        <time>25 Dec 2026</time>
        <Link href="/dashboard">Open Workspace</Link>
      </div>
    </section>
  );
}
export function Ops() {
  return (
    <>
      <div className="banner night">
        <div className="wrap">
          <span className="tag">
            Server-Gated Operations • Staff Role Required
          </span>
          <h1>Platform Operations</h1>
          <p>Staging preview · Example controls only</p>
        </div>
      </div>
      <section className="wrap section">
        <h3>Public Signup Gate: Locked (Approval Pending)</h3>
        <h3>Live Checkout Gate: Disabled (No Live Sales)</h3>
        <h3>Staging Labels: Enforced Globally</h3>
        <div className="actions">
          <Link href="/ops/authoring" className="pill blue">
            Open Staff Authoring & Media Review
          </Link>
          <Link className="pill outline" href="/login">
            Sign In
          </Link>
        </div>
      </section>
    </>
  );
}
export function Authoring() {
  const [tab, setTab] = useState(0);
  const [title, setTitle] = useState(courses[0].title);
  const [saved, setSaved] = useState(false);
  return (
    <section className="split">
      <div className="blue intro">
        <span className="tag">Server-Gated Authoring • Staff Only</span>
        <h1>Course Authoring & Media Review</h1>
        <p>Staging preview · Changes stay in this page.</p>
        <Link href="/ops" className="pill volt">
          Platform Operations
        </Link>
      </div>
      <div className="form">
        <div className="flow">
          {["Draft Lessons", "Portfolio Reels", "Media Approval Queue"].map(
            (label, i) => (
              <button
                className="pill outline"
                key={label}
                aria-pressed={tab === i}
                onClick={() => setTab(i)}
              >
                {label}
              </button>
            ),
          )}
        </div>
        {tab === 0 ? (
          <>
            <label>
              Draft Title
              <input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setSaved(false);
                }}
              />
            </label>
            <label>
              Audience Tag
              <select>
                <option>Learners</option>
                <option>Hiring Teams</option>
              </select>
            </label>
            <label>
              Staging Sample Label
              <input value="Sample Content" readOnly />
            </label>
            <label>
              Reviewer Notes
              <textarea rows={4} onChange={() => setSaved(false)} />
            </label>
            <button className="pill blue" onClick={() => setSaved(true)}>
              Preview draft
            </button>
            {saved && <p role="status">Draft preview · {title}</p>}
          </>
        ) : tab === 1 ? (
          projects.map((item) => <p key={item.slug}>{item.title}</p>)
        ) : (
          <>
            <h3>Media Upload Status</h3>
            <p>Pending Review</p>
            <button className="pill blue" disabled>
              Approve for Staging Preview
            </button>
          </>
        )}
      </div>
    </section>
  );
}
