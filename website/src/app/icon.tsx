import { ImageResponse } from "next/og";
export const size = { width: 64, height: 64 };
export const contentType = "image/png";
export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: "#1432ff",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 32,
        }}
      >
        <div
          style={{
            display: "flex",
            border: "11px solid #d4ff2b",
            width: 42,
            height: 42,
            borderRadius: 24,
            background: "#070b28",
          }}
        />
      </div>
    ),
    size,
  );
}
