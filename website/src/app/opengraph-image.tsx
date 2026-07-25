import { ImageResponse } from "next/og";
import { site } from "@/content/site";

export const alt = `${site.name} — ${site.role}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Dynamic social-share card — same blue-hour grade as the site. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px",
          background:
            "radial-gradient(120% 80% at 8% 95%, rgba(240,185,104,0.22), transparent 58%), radial-gradient(100% 70% at 85% 4%, rgba(27,36,56,0.85), transparent 62%), #07080b",
          color: "#efebe3",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 26,
            letterSpacing: 6,
            textTransform: "uppercase",
            fontWeight: 600,
          }}
        >
          {site.name}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div
            style={{
              display: "flex",
              fontSize: 24,
              letterSpacing: 4,
              textTransform: "uppercase",
              color: "#f3c77f",
            }}
          >
            {site.role}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 76,
              lineHeight: 1.05,
              fontWeight: 600,
              letterSpacing: -2,
              maxWidth: 900,
            }}
          >
            {site.positioning}
          </div>
          <div style={{ display: "flex", fontSize: 30, color: "#a5a9b4" }}>
            {site.proofLine}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
