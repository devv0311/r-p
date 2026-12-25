"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { demoUrl } from "@/lib/academy/demo-screens";
const options = [
  "Work, project, or hiring inquiry",
  "Course or curriculum question",
  "Learner account or order support",
  "Accessibility or privacy request",
];
export function Inquiry({ topic }: { topic: string }) {
  const [errors, setErrors] = useState<string[]>([]);
  const [received, setReceived] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const errors = [];
    if (!String(data.get("name")).trim()) errors.push("Enter your name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(data.get("email")).trim()))
      errors.push("Enter a valid email address, such as name@example.com.");
    const message = String(data.get("message")).trim();
    if (message.length < 20)
      errors.push("Write at least 20 characters so we know how to help.");
    if (message.length > 2000)
      errors.push("Keep your message under 2,000 characters.");
    setErrors(errors);
    setReceived(!errors.length);
  }
  if (received)
    return (
      <div className="field-panel field-stack" role="status">
        <h2>Inquiry received</h2>
        <p>Design review only. No message was sent.</p>
        <button onClick={() => setReceived(false)}>Send another inquiry</button>
      </div>
    );
  return (
    <form className="field-panel field-stack" noValidate onSubmit={submit}>
      <span className="field-pill info">
        Design review only · No messages sent
      </span>
      {errors.length > 0 && (
        <div role="alert">
          <strong>Please check the highlighted fields before sending:</strong>
          <ul>
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}
      <label>
        What is your message about?
        <select
          name="topic"
          defaultValue={
            options[
              ["work", "course", "support", "accessibility"].indexOf(topic)
            ]
          }
        >
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </label>
      <label>
        Your name
        <input
          name="name"
          autoComplete="name"
          required
          aria-invalid={errors.includes("Enter your name.")}
        />
        <small>Enter your full name or preferred name.</small>
      </label>
      <label>
        Email address
        <input
          type="email"
          name="email"
          autoComplete="email"
          required
          aria-invalid={errors.includes(
            "Enter a valid email address, such as name@example.com.",
          )}
        />
        <small>We will reply only to answer this message.</small>
      </label>
      <label>
        Company, brokerage, or role (optional)
        <input name="company" autoComplete="organization" />
      </label>
      <label>
        Message
        <textarea
          name="message"
          rows={5}
          required
          aria-invalid={
            errors.includes(
              "Write at least 20 characters so we know how to help.",
            ) || errors.includes("Keep your message under 2,000 characters.")
          }
        />
        <small>
          Share relevant context, timelines, or your question (20 to 2,000
          characters).
        </small>
      </label>
      <p>
        Your message is used solely to respond to your inquiry. Read our{" "}
        <Link href={demoUrl("privacy")}>Privacy Policy</Link>.
      </p>
      <button className="field-btn">Send inquiry</button>
    </form>
  );
}
