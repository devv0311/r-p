"use client";
import { useState, type FormEvent } from "react";
const topics = [
  "Full-Time / Contract Role",
  "Property Reel Production",
  "Relocation Content Series",
  "Other",
];
export function Inquiry({ preview }: { preview: boolean }) {
  const [status, setStatus] = useState<"ready" | "sending" | "done" | "error">(
    "ready",
  );
  const [topic, setTopic] = useState(topics[0]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;
    const fd = new FormData(event.currentTarget);
    const message = String(fd.get("message")).trim();
    if (message.length < 10) {
      setStatus("error");
      return;
    }
    if (preview) {
      setStatus("done");
      return;
    }
    setStatus("sending");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(fd),
          message: topic + "\n" + message,
        }),
      });
      setStatus(response.ok ? "done" : "error");
    } catch {
      setStatus("error");
    }
  }
  return (
    <section className="split">
      <div className="violet intro">
        <h1>Work With Rahul</h1>
        <p className="lead">
          For media teams, brokerages, and brands reviewing sample work for
          content, creative strategy, or sales-aligned storytelling roles.
        </p>
        {preview && (
          <p className="note">
            Staging Preview · This form validates your entry locally. No inquiry
            is sent or stored.
          </p>
        )}
      </div>
      {status === "done" ? (
        <section className="form" role="status">
          <h2>{preview ? "Inquiry Received (Staging)" : "Inquiry received"}</h2>
          <p>
            {preview
              ? "Preview complete. Your message stayed in this browser."
              : "Thank you for contacting Rahul."}
          </p>
          <button className="pill outline" onClick={() => setStatus("ready")}>
            Start another inquiry
          </button>
        </section>
      ) : (
        <form className="form" onSubmit={submit}>
          <label>
            Your Name
            <input
              name="name"
              required
              maxLength={120}
              autoComplete="name"
              placeholder="e.g., Samira Patel"
            />
          </label>
          <label>
            Work Email
            <input
              name="email"
              required
              type="email"
              maxLength={254}
              autoComplete="email"
              placeholder="name@company.com"
            />
          </label>
          <label>
            Organization or Team
            <input
              name="company"
              maxLength={160}
              placeholder="Brokerage, studio, or brand name"
            />
          </label>
          <label hidden>
            Website
            <input name="company_url" tabIndex={-1} autoComplete="off" />
          </label>
          <fieldset>
            <legend>Inquiry Focus</legend>
            <div className="flow">
              {topics.map((name) => (
                <button
                  type="button"
                  key={name}
                  className="pill outline"
                  aria-pressed={topic === name}
                  onClick={() => setTopic(name)}
                >
                  {name}
                </button>
              ))}
            </div>
          </fieldset>
          <label>
            Project or Role Notes
            <textarea
              name="message"
              required
              minLength={10}
              maxLength={3500}
              rows={4}
              placeholder="Share timeline, scope, or links you'd like reviewed."
            />
          </label>
          {preview && (
            <label className="check">
              <input type="checkbox" required />I understand this is a staging
              inquiry form and not a binding contract or legal/financial
              consultation.
            </label>
          )}
          {status === "error" && (
            <p role="alert">
              Check your details and enter at least 10 characters in the message
              before trying again.
            </p>
          )}
          <button className="pill blue" disabled={status === "sending"}>
            {status === "sending" ? "Sending…" : "Submit Inquiry"}
          </button>
        </form>
      )}
    </section>
  );
}
