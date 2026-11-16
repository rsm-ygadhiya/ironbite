import type { Slot } from "./vocab";

/** The app's notion of "today" uses a fixed home timezone so the server (UTC on Vercel) agrees with the phone. */
const TIME_ZONE = process.env.APP_TIME_ZONE || "America/Los_Angeles";

const DAY_MS = 86400000;
/** Days are `YYYY-MM-DD` strings; noon UTC keeps the arithmetic clear of any date-line or DST edge. */
const toMs = (day: string) => Date.parse(day + "T12:00:00Z");

export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
}

export function isISODay(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toMs(s));
}

export function shiftDay(day: string, delta: number): string {
  return new Date(toMs(day) + delta * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from a to b. */
export function dayDiff(a: string, b: string): number {
  return Math.round((toMs(b) - toMs(a)) / DAY_MS);
}

/** The Monday of the week `day` falls in. */
export function weekStart(day: string): string {
  return shiftDay(day, -((new Date(toMs(day)).getUTCDay() + 6) % 7));
}

/** How many steps of `stepDays` you can walk back from `start` while `has` holds (streak length). */
export function countBack(start: string, stepDays: number, has: (day: string) => boolean): number {
  let n = 0;
  for (let day = start; has(day); day = shiftDay(day, -stepDays)) n++;
  return n;
}

export function formatDay(day: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(toMs(day)).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
}

export function prettyDay(day: string): string {
  const today = todayISO();
  if (day === today) return "Today";
  if (day === shiftDay(today, -1)) return "Yesterday";
  if (day === shiftDay(today, 1)) return "Tomorrow";
  return formatDay(day, { weekday: "short", month: "short", day: "numeric" });
}

/** The day a page was asked for in its `?day=` parameter, or today. */
export function dayParam(value: unknown, today: string): string {
  return isISODay(value) ? value : today;
}

/**
 * Link to `base` showing `day`. Today is the default view, so it carries no `day=`;
 * `extra` is any further query string. Client components must pass the server's `today`.
 */
export function dayHref(base: string, day: string, extra = "", today = todayISO()): string {
  const qs = dayQuery(day, extra, today);
  return qs ? `${base}?${qs}` : base;
}

export function dayQuery(day: string, extra = "", today = todayISO()): string {
  return [day === today ? "" : `day=${day}`, extra].filter(Boolean).join("&");
}

/** Default meal slot from the current hour in the home timezone. */
export function slotForNow(): Slot {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  if (h < 11) return "breakfast";
  if (h < 16) return "lunch";
  if (h >= 17 && h < 22) return "dinner";
  return "snack";
}
