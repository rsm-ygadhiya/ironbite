/** The "Ask Claude" round trip without an API key: build a prompt, then parse the reply the user pastes back. */
import type { Source } from "@/lib/vocab";

export function buildPrompt(description: string): string {
  return [
    "Estimate the nutrition for this food I ate. Use typical restaurant/delivery portions unless I say otherwise.",
    "",
    `Food: ${description.trim()}`,
    "",
    "Reply with ONLY this JSON, no other text:",
    '{"name": "<short name>", "calories": <number>, "protein": <grams>, "carbs": <grams>, "fat": <grams>}',
  ].join("\n");
}

export type Estimate = { name?: string; calories?: number; protein?: number; carbs?: number; fat?: number; from?: Extract<Source, "claude" | "label"> };

function toNum(v: unknown): number | undefined {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v.replace(/[^\d.]/g, "")) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function parseReply(reply: string): Estimate | null {
  // 1. JSON anywhere in the reply (handles ```json fences and chatter around it).
  const match = reply.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const o = JSON.parse(match[0]) as Record<string, unknown>;
      const calories = toNum(o.calories ?? o.kcal ?? o.cal);
      if (calories !== undefined) {
        return {
          name: typeof o.name === "string" ? o.name.slice(0, 120) : undefined,
          calories,
          protein: toNum(o.protein),
          carbs: toNum(o.carbs ?? o.carbohydrates),
          fat: toNum(o.fat),
        };
      }
    } catch {
      /* fall through to loose parsing */
    }
  }
  // 2. Loose "Calories: 850, Protein: 40g" text.
  const grab = (re: RegExp) => toNum(reply.match(re)?.[1]);
  const calories = grab(/(?:calories|kcal|cal)\D{0,12}?(\d+(?:\.\d+)?)/i) ?? grab(/(\d+(?:\.\d+)?)\s*(?:kcal|calories|cal)\b/i);
  if (calories === undefined) return null;
  return {
    calories,
    protein: grab(/protein\D{0,12}?(\d+(?:\.\d+)?)/i),
    carbs: grab(/carb\w*\D{0,12}?(\d+(?:\.\d+)?)/i),
    fat: grab(/fat\D{0,12}?(\d+(?:\.\d+)?)/i),
  };
}
