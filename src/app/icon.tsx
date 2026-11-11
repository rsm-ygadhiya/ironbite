import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0b0d0c" }}>
        <div style={{ width: 360, height: 360, borderRadius: 999, border: "56px solid #c6f432", display: "flex", alignItems: "center", justifyContent: "center", color: "#eef2ee", fontSize: 150, fontWeight: 900 }}>
          IB
        </div>
      </div>
    ),
    size,
  );
}
