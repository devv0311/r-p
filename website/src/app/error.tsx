"use client";
import Link from "next/link";
export default function ErrorScreen({ reset }: { reset: () => void }) {
  return (
    <div className="banner">
      <div className="wrap">
        <h1>Signal Interrupted</h1>
        <p>
          We couldn&apos;t complete that server request right now. Your data has not
          been altered.
        </p>
        <div className="actions">
          <button className="pill volt" onClick={reset}>
            Retry Request
          </button>
          <Link href="/inquire" className="pill white">
            Contact via Inquiry
          </Link>
        </div>
      </div>
    </div>
  );
}
