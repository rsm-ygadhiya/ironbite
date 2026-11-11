/** Pull calories and macros out of the OCR text of a Nutrition Facts label. Pure and testable. */

export type LabelFacts = { calories?: number; protein?: number; carbs?: number; fat?: number; serving?: string };

/**
 * OCR commonly misreads the unit: "8g" becomes "89", "0g" becomes "Og" or "09".
 * `raw` is the digits found, `unit` whatever followed. With no unit and a trailing 9 on a
 * multi-digit number, the 9 is almost certainly the "g".
 */
function grams(raw: string, unit: string | undefined): number | undefined {
  let s = raw.replace(/[oO]/g, "0");
  if (!unit && s.length >= 2 && s.endsWith("9") && !s.includes(".")) s = s.slice(0, -1);
  const n = parseFloat(s);
  return Number.isFinite(n) && n >= 0 && n < 1000 ? n : undefined;
}

function find(text: string, label: RegExp): number | undefined {
  const m = text.match(new RegExp(`(?:${label.source})` + String.raw`[^\dOo\n]{0,8}?(?:less than\s*)?<?\s*([\dOo]+(?:\.\d+)?)\s*(g|mg)?`, "i"));
  return m ? grams(m[1], m[2]) : undefined;
}

export function parseLabel(ocr: string): LabelFacts {
  const text = ocr.replace(/[|]/g, " ").replace(/[ \t]+/g, " ");
  const facts: LabelFacts = {};

  // Calories: skip "Calories from fat" and the "2,000 calories a day" footnote.
  for (const m of text.matchAll(/calories(?! from| a day)[^\d\n]{0,12}(\d{1,4})\b/gi)) {
    const before = text.slice(Math.max(0, m.index - 12), m.index);
    if (/\d[,.]?\d{3}\s*$/.test(before)) continue;
    facts.calories = Number(m[1]);
    break;
  }
  facts.fat = find(text, /total\s*fat/);
  facts.carbs = find(text, /(?:total\s*)?carbo?hydrates?|total\s*carbs?\.?/);
  facts.protein = find(text, /protein/);
  const serving = text.match(/serving size[:\s]*([^\n]{2,40})/i)?.[1]?.trim();
  if (serving) facts.serving = serving;
  return facts;
}

export function hasAnything(f: LabelFacts): boolean {
  return f.calories !== undefined || f.protein !== undefined || f.carbs !== undefined || f.fat !== undefined;
}
