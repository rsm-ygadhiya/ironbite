/** The app's fixed vocabulary: the value lists and limits that forms, actions and screens have to agree on. */

const oneOf = <T extends string>(list: readonly T[]) => (v: unknown): v is T =>
  typeof v === "string" && (list as readonly string[]).includes(v);

export const SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
export type Slot = (typeof SLOTS)[number];
export const isSlot = oneOf(SLOTS);
/** `label` names the slot being logged to; `heading` titles its section on the day view. */
export const SLOT_LABEL: Record<Slot, { label: string; heading: string }> = {
  breakfast: { label: "Breakfast", heading: "Breakfast" },
  lunch: { label: "Lunch", heading: "Lunch" },
  dinner: { label: "Dinner", heading: "Dinner" },
  snack: { label: "Snack", heading: "Snacks" },
};

export const MACROS = [
  { key: "protein", label: "Protein", short: "P", color: "var(--protein)", text: "text-protein", kcal: 4, goal: "protein_goal" },
  { key: "carbs", label: "Carbs", short: "C", color: "var(--carbs)", text: "text-carbs", kcal: 4, goal: "carbs_goal" },
  { key: "fat", label: "Fat", short: "F", color: "var(--fat)", text: "text-fat", kcal: 9, goal: "fat_goal" },
] as const;
type MacroKey = (typeof MACROS)[number]["key"];
export const KCAL_PER_G = Object.fromEntries(MACROS.map((m) => [m.key, m.kcal])) as Record<MacroKey, number>;

export const SEXES = ["male", "female"] as const;
export type Sex = (typeof SEXES)[number];
export const isSex = oneOf(SEXES);

export const ACTIVITIES = ["sedentary", "light", "moderate", "very"] as const;
export type Activity = (typeof ACTIVITIES)[number];
export const isActivity = oneOf(ACTIVITIES);

export const AIMS = ["cut", "maintain", "bulk"] as const;
export type Aim = (typeof AIMS)[number];
export const isAim = oneOf(AIMS);

export const MUSCLES = ["chest", "back", "legs", "shoulders", "arms", "core", "other"] as const;

/** Where a food entry came from (stored in `food_entries.source`). */
export type Source = "manual" | "claude" | "label" | "online" | "meal" | "food";

export const LIMITS = {
  passwordMin: 8,
  nameMax: 24,
  /** Shortest text worth sending to the online food search. */
  searchMin: 2,
  /** Most servings of one food in a single entry. */
  servingsMax: 20,
  savedMealServingsMax: 10,
  /** Days between weekly check-ins. */
  checkinDays: 7,
  /** Days of weigh-ins and intake the expenditure estimate looks back over. */
  windowDays: 28,
  /** Days of intake history loaded for the Progress charts. */
  historyDays: 400,
} as const;
