"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { addFood, searchOnlineFoods, type FormState } from "../actions";
import type { OnlineFood } from "@/lib/off";
import type { Slot } from "@/lib/day";

/** Read a product barcode out of a photo. Runs in the browser (ZXing compiled to WebAssembly). */
async function readBarcode(file: File): Promise<string | null> {
  const { BarcodeDetector } = await import("barcode-detector/ponyfill");
  const detector = new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const found = await detector.detect(bmp);
    return found[0]?.rawValue ?? null;
  } finally {
    bmp.close();
  }
}

/** Search packaged foods online by name, typed barcode number, or a photo of the barcode. */
export function OnlineSearch({ day, slot, slotLabel, initial = "" }: { day: string; slot: Slot; slotLabel: string; initial?: string }) {
  const [q, setQ] = useState(initial);
  const [foods, setFoods] = useState<OnlineFood[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [searching, start] = useTransition();
  const [scanning, setScanning] = useState(false);
  const photo = useRef<HTMLInputElement>(null);

  function run(term: string) {
    if (term.trim().length < 2) return;
    setError(""); setOpen(null);
    start(async () => {
      const res = await searchOnlineFoods(term);
      setFoods(res.foods);
      setError(res.error ?? "");
      if (res.foods.length === 1) setOpen(res.foods[0].code);
    });
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setScanning(true); setError("");
    try {
      const code = await readBarcode(file);
      if (!code) setError("Couldn't find a barcode in that photo. Fill the frame with the bars, or type the number under them.");
      else { setQ(code); run(code); }
    } catch {
      setError("The barcode reader didn't load. Type the number under the bars instead.");
    } finally {
      setScanning(false);
    }
  }

  const busy = searching || scanning;
  return (
    <div className="space-y-3">
      <form onSubmit={(e) => { e.preventDefault(); run(q); }} className="flex gap-2">
        <input className="field min-w-0 flex-1" placeholder="Brand or product, or a barcode number" value={q} onChange={(e) => setQ(e.target.value)}
          enterKeyHint="search" aria-label="Search packaged foods" />
        <button disabled={busy || q.trim().length < 2} className="rounded-xl bg-lime px-4 text-sm font-bold text-bg disabled:opacity-40">
          {searching ? "…" : "Search"}
        </button>
      </form>
      <input ref={photo} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} />
      <button type="button" onClick={() => photo.current?.click()} disabled={busy}
        className="w-full rounded-xl border border-line bg-surface py-2.5 text-sm font-semibold disabled:text-muted">
        {scanning ? "Reading barcode…" : "▮▯▮ Scan a barcode"}
      </button>
      {error && <p className="text-sm text-danger">{error}</p>}
      {foods && !error && foods.length === 0 && !searching && <p className="text-sm text-muted">Nothing found. Try fewer words, or use Quick add.</p>}
      {foods && foods.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {foods.map((f) => {
            const base = f.perServing ?? f.per100;
            const isOpen = open === f.code;
            return (
              <li key={f.code}>
                <button type="button" onClick={() => setOpen(isOpen ? null : f.code)} className="flex w-full items-center gap-3 px-4 py-3 text-left" aria-expanded={isOpen}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{f.name}</div>
                    <div className="truncate text-xs text-muted tabular-nums">
                      {f.brand && `${f.brand} · `}{f.perServing ? f.serving ?? "1 serving" : "per 100 g"} · P {base.protein} · C {base.carbs} · F {base.fat}
                    </div>
                  </div>
                  <div className="tabular-nums font-semibold">{base.calories}</div>
                </button>
                {isOpen && <Portion food={f} day={day} slot={slot} slotLabel={slotLabel} />}
              </li>
            );
          })}
        </ul>
      )}
      <p className="px-1 text-xs text-muted">Results come from Open Food Facts, a public, crowd-sourced database. Check odd-looking numbers against the pack.</p>
    </div>
  );
}

function Portion({ food, day, slot, slotLabel }: { food: OnlineFood; day: string; slot: Slot; slotLabel: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addFood, undefined);
  const [unit, setUnit] = useState<"serving" | "g">(food.perServing ? "serving" : "g");
  const [amount, setAmount] = useState(food.perServing ? "1" : "100");
  const a = Math.max(0, Number(amount) || 0);
  const k = unit === "serving" ? a : a / 100;
  const base = unit === "serving" ? food.perServing! : food.per100;
  const r1 = (v: number) => Math.round(v * k * 10) / 10;
  const portion = unit === "serving" ? `${a} × ${food.serving ?? "serving"}` : `${a} g`;
  const name = `${food.name}${food.brand ? `, ${food.brand}` : ""} (${portion})`.slice(0, 120);

  function switchUnit(u: "serving" | "g") {
    setUnit(u);
    setAmount(u === "serving" ? "1" : String(food.servingG ?? 100));
  }

  return (
    <form action={action} className="space-y-3 bg-surface-2 px-4 py-3">
      <input type="hidden" name="day" value={day} />
      <input type="hidden" name="slot" value={slot} />
      <input type="hidden" name="source" value="online" />
      <input type="hidden" name="name" value={name} />
      <input type="hidden" name="calories" value={Math.round(base.calories * k)} />
      <input type="hidden" name="protein" value={r1(base.protein)} />
      <input type="hidden" name="carbs" value={r1(base.carbs)} />
      <input type="hidden" name="fat" value={r1(base.fat)} />
      <div className="flex items-center gap-2">
        <input type="number" inputMode="decimal" step="any" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount"
          className="w-20 rounded-lg border border-line bg-surface px-2 py-1.5 text-center tabular-nums" />
        <div className="flex rounded-lg bg-surface p-0.5 text-sm">
          {food.perServing && (
            <button type="button" onClick={() => switchUnit("serving")} className={`rounded-md px-2.5 py-1 ${unit === "serving" ? "bg-lime font-bold text-bg" : "text-muted"}`}>servings</button>
          )}
          <button type="button" onClick={() => switchUnit("g")} className={`rounded-md px-2.5 py-1 ${unit === "g" ? "bg-lime font-bold text-bg" : "text-muted"}`}>grams</button>
        </div>
        {unit === "serving" && food.serving && <span className="truncate text-xs text-muted">{food.serving}</span>}
      </div>
      <div className="grid grid-cols-4 gap-2 text-center text-sm tabular-nums">
        <div><b className="block text-lg">{Math.round(base.calories * k)}</b><span className="text-xs text-muted">cal</span></div>
        <div><b className="block text-lg">{r1(base.protein)}g</b><span className="text-xs text-protein">protein</span></div>
        <div><b className="block text-lg">{r1(base.carbs)}g</b><span className="text-xs text-carbs">carbs</span></div>
        <div><b className="block text-lg">{r1(base.fat)}g</b><span className="text-xs text-fat">fat</span></div>
      </div>
      <label className="flex items-center gap-3 text-sm text-muted">
        <input type="checkbox" name="save" className="size-5 accent-[var(--lime)]" />
        Save to My Meals
      </label>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      <button disabled={pending || k <= 0} className="btn-primary w-full">{pending ? "Saving…" : `Add to ${slotLabel.toLowerCase()}`}</button>
    </form>
  );
}
