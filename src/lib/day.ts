/** The app's notion of "today" uses a fixed home timezone so the server (UTC on Vercel) agrees with the phone. */
export const TIME_ZONE = process.env.APP_TIME_ZONE || "America/Los_Angeles";

export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
}

export function isISODay(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T12:00:00Z"));
}

export function shiftDay(day: string, delta: number): string {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function prettyDay(day: string): string {
  const today = todayISO();
  if (day === today) return "Today";
  if (day === shiftDay(today, -1)) return "Yesterday";
  if (day === shiftDay(today, 1)) return "Tomorrow";
  return new Date(day + "T12:00:00Z").toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
  });
}

/** Default meal slot from the current hour in the home timezone. */
export function slotForNow(): Slot {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  if (h < 11) return "breakfast";
  if (h < 16) return "lunch";
  if (h >= 17 && h < 22) return "dinner";
  return "snack";
}

export const SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
export type Slot = (typeof SLOTS)[number];
export function isSlot(s: unknown): s is Slot {
  return typeof s === "string" && (SLOTS as readonly string[]).includes(s);
}
