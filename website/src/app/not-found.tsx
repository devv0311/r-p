import Link from "next/link";
export default function Missing() {
  return (
    <div className="banner">
      <div className="wrap">
        <h1>This Route Isn&apos;t In Frame</h1>
        <p>
          The requested work sample or course page has moved or is unavailable
          in staging.
        </p>
        <Link href="/" className="pill volt">
          Back to Home
        </Link>
      </div>
    </div>
  );
}
