"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "@vercel/analytics";
import { motion } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/useMediaQuery";
import { CINE, DUR } from "@/components/motion/ease";
import { Button } from "@/components/ui/Button";
import { site } from "@/content/site";
import { cn } from "@/lib/cn";

type Errors = Partial<Record<"name" | "email" | "message", string>>;
type Status = "idle" | "submitting" | "success" | "error";

const isEmail = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);

/**
 * Contact form.
 *
 * Fields are set as ruled lines rather than boxes — closer to a form
 * on paper, and it keeps the section free of the six rounded
 * rectangles that make every contact section look alike. The rule
 * under the active field draws in sodium; that is the entire
 * interaction.
 *
 * The wiring is deliberately conservative: same field names, same
 * honeypot, same endpoint, same client + server validation. Nothing
 * here depends on animation, so nothing here can be broken by it.
 */
export function ContactForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const successRef = useRef<HTMLDivElement>(null);
  const reduce = usePrefersReducedMotion();

  /* Move focus to the confirmation so success is announced, and the
     keyboard user isn't dropped on <body> when the form unmounts. */
  useEffect(() => {
    if (status === "success") successRef.current?.focus();
  }, [status]);

  function validate(fd: FormData): Errors {
    const e: Errors = {};
    if (!String(fd.get("name") ?? "").trim()) e.name = "Please add your name.";
    const email = String(fd.get("email") ?? "").trim();
    if (!email || !isEmail(email)) e.email = "Enter a valid email.";
    if (!String(fd.get("message") ?? "").trim())
      e.message = "Add a short message.";
    return e;
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const form = event.currentTarget;
    const fd = new FormData(form);

    const clientErrors = validate(fd);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) {
      // Derive the target from the just-computed errors — the DOM
      // hasn't re-rendered, so querying [aria-invalid] would be stale.
      const first = (["name", "email", "message"] as const).find(
        (key) => clientErrors[key],
      );
      if (first) document.getElementById(first)?.focus();
      return;
    }

    setStatus("submitting");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(fd)),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        track("contact_submitted");
        setStatus("success");
        return;
      }
      if (data.errors) setErrors(data.errors);
      setFormError(data.error ?? "Please check the fields and try again.");
      setStatus("error");
    } catch {
      setFormError("Network error. Please email me directly.");
      setStatus("error");
    }
  }

  if (status === "success") {
    const linkedin = site.socials.find((s) => s.platform === "linkedin");
    return (
      <motion.div
        ref={successRef}
        tabIndex={-1}
        role="status"
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DUR.base, ease: CINE }}
        className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-night)] p-8"
      >
        <p className="display mb-3 text-[1.5rem] text-[var(--color-sodium-text)]">
          Message sent.
        </p>
        <p className="text-[0.9375rem] leading-[1.7] text-[var(--color-bone-soft)]">
          It lands in my inbox and I reply from there. If it&apos;s urgent,{" "}
          <a
            className="link-draw text-[var(--color-bone)]"
            href={linkedin?.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            LinkedIn
          </a>{" "}
          is faster.
        </p>
      </motion.div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-8">
      {/* Honeypot — hidden from people, filled by bots. */}
      <div
        aria-hidden="true"
        className="absolute left-[-9999px] h-0 w-0 overflow-hidden"
      >
        <label htmlFor="company_url">Company URL</label>
        <input
          id="company_url"
          name="company_url"
          tabIndex={-1}
          autoComplete="off"
        />
      </div>

      <div className="grid gap-8 sm:grid-cols-2">
        <Field id="name" label="Name" error={errors.name} required />
        <Field id="company" label="Company" />
      </div>
      <Field id="email" label="Email" type="email" error={errors.email} required />

      <FieldShell id="message" label="Message" error={errors.message} required>
        <textarea
          id="message"
          name="message"
          rows={4}
          aria-invalid={errors.message ? "true" : undefined}
          aria-describedby={errors.message ? "message-error" : undefined}
          aria-required="true"
          className="w-full resize-y bg-transparent pb-3 text-[1rem] text-[var(--color-bone)] placeholder:text-[var(--color-bone-mute)]"
        />
      </FieldShell>

      {formError && (
        <p role="alert" className="text-[0.875rem] text-[var(--color-err)]">
          {formError}
        </p>
      )}

      <Button
        type="submit"
        variant="primary"
        withArrow={status !== "submitting"}
        disabled={status === "submitting"}
        className="self-start"
      >
        {status === "submitting" ? "Sending…" : "Send message"}
      </Button>
    </form>
  );
}

/**
 * A ruled field. The static hairline sits under the control; a sodium
 * rule scales in over it on focus, which is why the label, the rule
 * and the error can all share one container without fighting.
 */
function FieldShell({
  id,
  label,
  error,
  required,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="group relative">
      <label htmlFor={id} className="data mb-2 block">
        {label}
        {required && (
          <span className="text-[var(--color-sodium-text)]" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>

      {children}

      {/* Both rules share one box, so the sodium rule always lands on
          the static hairline — never on the error text below it. */}
      <span aria-hidden="true" className="relative block h-px w-full">
        <span
          className={cn(
            "absolute inset-0 block",
            error ? "bg-[var(--color-err)]" : "bg-[var(--color-line-strong)]",
          )}
        />
        <span className="absolute inset-0 block origin-left scale-x-0 bg-[var(--color-sodium)] transition-transform duration-[var(--dur-base)] ease-[var(--ease-cine)] group-focus-within:scale-x-100" />
      </span>

      {error && (
        <p id={`${id}-error`} className="mt-2.5 text-[0.8125rem] text-[var(--color-err)]">
          {error}
        </p>
      )}
    </div>
  );
}

function Field({
  id,
  label,
  type = "text",
  error,
  required,
}: {
  id: "name" | "company" | "email";
  label: string;
  type?: string;
  error?: string;
  required?: boolean;
}) {
  return (
    <FieldShell id={id} label={label} error={error} required={required}>
      <input
        id={id}
        name={id}
        type={type}
        autoComplete={
          id === "email" ? "email" : id === "name" ? "name" : "organization"
        }
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        aria-required={required ? "true" : undefined}
        /* min-h-11: a ruled field is a thin field, and these were 36px
           tall on a phone. The label above gives back the 8px so the
           section's rhythm is unchanged. */
        className="w-full min-h-11 bg-transparent pb-3 text-[1rem] text-[var(--color-bone)] placeholder:text-[var(--color-bone-mute)]"
      />
    </FieldShell>
  );
}
