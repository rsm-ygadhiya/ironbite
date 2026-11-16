import { renderIcon } from "@/lib/brand-icon";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  return renderIcon({ size: 512, ring: 360, border: 56, fontSize: 150 });
}
