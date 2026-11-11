import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0b0d0c" }}>
        <div style={{ width: 130, height: 130, borderRadius: 999, border: "20px solid #c6f432", display: "flex", alignItems: "center", justifyContent: "center", color: "#eef2ee", fontSize: 52, fontWeight: 900 }}>
          IB
        </div>
      </div>
    ),
    size,
  );
}
