/** Reading submitted forms in Server Actions. */

export type FormState = { error?: string; ok?: string } | undefined;

export function text(v: FormDataEntryValue | null, max = 120): string {
  return (typeof v === "string" ? v : "").trim().slice(0, max);
}

type NumberSpec = { required?: boolean; max?: number };
type NumbersOf<S> = { [K in keyof S]: S[K] extends { required: true } ? number : number | null };
type NumbersResult<S> =
  | { ok: true; values: NumbersOf<S> }
  /** `field` is the first one that was missing, not a number, negative or above `max`. */
  | { ok: false; field: keyof S & string; max: number };

/** Reads the named number fields in order. Blank is null unless the field is required. */
export function numbers<const S extends Record<string, NumberSpec>>(formData: FormData, spec: S): NumbersResult<S> {
  const values: Record<string, number | null> = {};
  for (const [field, { required = false, max = 100000 }] of Object.entries(spec)) {
    const raw = formData.get(field);
    const s = typeof raw === "string" ? raw.trim() : "";
    const n = s ? Number(s) : null;
    if (n === null ? required : !Number.isFinite(n) || n < 0 || n > max) return { ok: false, field, max };
    values[field] = n;
  }
  return { ok: true, values: values as NumbersOf<S> };
}
