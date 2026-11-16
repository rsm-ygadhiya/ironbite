export type Macros = { calories: number; protein: number; carbs: number; fat: number };

export const round1 = (v: number) => Math.round(v * 10) / 10;

/** A portion `k` times the size: whole calories, grams to one decimal. Unknown macros stay unknown. */
export function scale<N extends number | null>(m: { calories: number; protein: N; carbs: N; fat: N }, k: number) {
  const grams = (v: N) => (v == null ? v : (round1(v * k) as N));
  return { calories: Math.round(m.calories * k), protein: grams(m.protein), carbs: grams(m.carbs), fat: grams(m.fat) };
}
