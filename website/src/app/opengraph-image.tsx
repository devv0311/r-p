import { ImageResponse } from "next/og";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Realty by Rahul — Gurgaon to Dubai";
export default function Share() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          background: "#1432ff",
          width: "100%",
          height: "100%",
          color: "white",
          padding: "76px",
          fontWeight: 700,
        }}
      >
        <div style={{ display: "flex", fontSize: 42 }}>Realty by Rahul</div>
        <div style={{ display: "flex", fontSize: 93, marginTop: 36 }}>
          Gurgaon hustle.
        </div>
        <div style={{ display: "flex", fontSize: 93, color: "#d4ff2b" }}>
          Dubai skyline.
        </div>
      </div>
    ),
    size,
  );
}
