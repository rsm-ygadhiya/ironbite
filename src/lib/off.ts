import "server-only";

/** Packaged-food lookup against Open Food Facts (free, no key). Only the search text or barcode leaves the server. */

export type Macros = { calories: number; protein: number; carbs: number; fat: number };
export type OnlineFood = {
  code: string; name: string; brand: string;
  /** Label serving text, e.g. "2 tbsp (32 g)". */
  serving: string | null;
  servingG: number | null;
  per100: Macros;
  perServing: Macros | null;
};

const BASE = "https://world.openfoodfacts.org";
const FIELDS = "code,product_name,brands,serving_size,serving_quantity,nutriments";
const HEADERS = { "User-Agent": "food-log-app/1.0", Accept: "application/json" };

type Raw = { code?: string; product_name?: string; brands?: string; serving_size?: string; serving_quantity?: number | string; nutriments?: Record<string, unknown> };

const n = (v: unknown): number | null => {
  const x = typeof v === "string" ? Number(v) : v;
  return typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null;
};
const r1 = (v: number) => Math.round(v * 10) / 10;

function macros(nu: Record<string, unknown>, suffix: "100g" | "serving"): Macros | null {
  let calories = n(nu[`energy-kcal_${suffix}`]);
  const kj = n(nu[`energy-kj_${suffix}`]) ?? n(nu[`energy_${suffix}`]);
  if (calories == null && kj != null) calories = kj / 4.184;
  if (calories == null) return null;
  return {
    calories: Math.round(calories),
    protein: r1(n(nu[`proteins_${suffix}`]) ?? 0),
    carbs: r1(n(nu[`carbohydrates_${suffix}`]) ?? 0),
    fat: r1(n(nu[`fat_${suffix}`]) ?? 0),
  };
}

function toFood(p: Raw): OnlineFood | null {
  const name = (p.product_name ?? "").trim();
  const per100 = p.nutriments ? macros(p.nutriments, "100g") : null;
  if (!name || !per100 || !p.code) return null;
  const servingG = n(p.serving_quantity);
  let perServing = p.nutriments ? macros(p.nutriments, "serving") : null;
  if (!perServing && servingG) {
    const k = servingG / 100;
    perServing = { calories: Math.round(per100.calories * k), protein: r1(per100.protein * k), carbs: r1(per100.carbs * k), fat: r1(per100.fat * k) };
  }
  return {
    code: p.code, name: name.slice(0, 90), brand: (p.brands ?? "").split(",")[0].trim().slice(0, 40),
    serving: p.serving_size?.trim().slice(0, 40) || null, servingG: servingG || null, per100, perServing,
  };
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12000), cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Open Food Facts answered ${res.status}`);
  return res.json();
}

export async function searchOnline(q: string): Promise<OnlineFood[]> {
  const url = `${BASE}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=24&fields=${FIELDS}`;
  const data = (await getJson(url)) as { products?: Raw[] } | null;
  const seen = new Set<string>();
  return (data?.products ?? []).map(toFood).filter((f): f is OnlineFood => {
    if (!f) return false;
    const key = `${f.name}|${f.brand}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function lookupBarcode(code: string): Promise<OnlineFood | null> {
  const data = (await getJson(`${BASE}/api/v2/product/${code}.json?fields=${FIELDS}`)) as { status?: number; product?: Raw } | null;
  if (!data?.product || data.status === 0) return null;
  return toFood({ ...data.product, code: data.product.code ?? code });
}
