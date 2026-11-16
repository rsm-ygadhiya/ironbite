import { ImageResponse } from "next/og";
import { BRAND } from "./brand";

/** The app icon: "IB" inside a lime ring. `ring` is the ring's outer diameter, `border` its thickness. */
export function renderIcon({ size, ring, border, fontSize }: { size: number; ring: number; border: number; fontSize: number }) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: BRAND.bg }}>
        <div style={{ width: ring, height: ring, borderRadius: 999, border: `${border}px solid ${BRAND.lime}`, display: "flex", alignItems: "center", justifyContent: "center", color: BRAND.ink, fontSize, fontWeight: 900 }}>
          IB
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
