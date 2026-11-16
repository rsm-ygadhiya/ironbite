import { renderIcon } from "@/lib/brand-icon";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return renderIcon({ size: 180, ring: 130, border: 20, fontSize: 52 });
}
