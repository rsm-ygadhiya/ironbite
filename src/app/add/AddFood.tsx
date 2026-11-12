"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { addFood, deleteSavedMeal, logFood, logSavedMeal, type FormState } from "../actions";
import type { Food, SavedMeal } from "@/lib/data";
import { SLOTS, type Slot } from "@/lib/day";
import { buildPrompt, parseReply, type Estimate } from "./claude";
import { ScanLabel } from "./ScanLabel";
import { OnlineSearch } from "./OnlineSearch";

type Tab = "foods" | "online" | "meals" | "quick" | "claude";
const SLOT_LABEL: Record<Slot, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };

function Submit({ children, className = "btn-primary w-full" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} className={className}>{pending ? "Saving…" : children}</button>;
}

export function AddFood({ day, initialSlot, meals, foods }: { day: string; initialSlot: Slot; meals: SavedMeal[]; foods: Food[] }) {
  const [slot, setSlot] = useState<Slot>(initialSlot);
  const [tab, setTab] = useState<Tab>(meals.length ? "meals" : "foods");
  const [prefill, setPrefill] = useState<(Estimate & { key: number }) | null>(null);
  const [onlineQ, setOnlineQ] = useState("");

  return (
    <div className="mt-2 space-y-4">
      <div className="flex gap-2 overflow-x-auto">
        {SLOTS.map((s) => (
          <button key={s} type="button" onClick={() => setSlot(s)}
            className={`rounded-full border px-4 py-2 text-sm whitespace-nowrap ${s === slot ? "border-lime bg-lime text-bg font-semibold" : "border-line bg-surface text-muted"}`}>
            {SLOT_LABEL[s]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-5 rounded-2xl bg-surface p-1 text-[13px]">
        {([["foods", "Foods"], ["online", "Search"], ["meals", "My meals"], ["quick", "Quick"], ["claude", "Claude"]] as const).map(([t, label]) => (
          <button key={t} type="button" onClick={() => setTab(t)}
            className={`rounded-xl py-2 ${tab === t ? "bg-surface-2 font-semibold text-ink" : "text-muted"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "foods" && <FoodList day={day} slot={slot} foods={foods} onSearchOnline={(q) => { setOnlineQ(q); setTab("online"); }} />}
      {tab === "online" && <OnlineSearch key={onlineQ} day={day} slot={slot} slotLabel={SLOT_LABEL[slot]} initial={onlineQ} />}
      {tab === "meals" && <MyMeals day={day} slot={slot} meals={meals} onEmpty={() => setTab("foods")} />}
      {tab === "quick" && (
        <>
          <ScanLabel onEstimate={(e) => setPrefill({ ...e, key: Date.now() })} />
          <QuickAdd key={prefill?.key ?? 0} day={day} slot={slot} prefill={prefill} />
        </>
      )}
      {tab === "claude" && (
        <AskClaude onEstimate={(e) => { setPrefill({ ...e, from: "claude", key: Date.now() }); setTab("quick"); }} />
      )}
    </div>
  );
}

function MyMeals({ day, slot, meals, onEmpty }: { day: string; slot: Slot; meals: SavedMeal[]; onEmpty: () => void }) {
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(false);
  if (!meals.length) {
    return (
      <div className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">
        No saved meals yet. Log something with <b className="text-ink">“Save to My Meals”</b> ticked and it shows up here for one-tap logging.
        <button onClick={onEmpty} className="mt-3 block w-full text-lime">Browse foods →</button>
      </div>
    );
  }
  const shown = meals.filter((m) => m.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input className="field" placeholder="Search your meals" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" onClick={() => setEditing(!editing)} className="rounded-xl px-3 text-sm text-muted">{editing ? "Done" : "Edit"}</button>
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {shown.map((m) => (
          <li key={m.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="truncate">{m.name}</div>
              <div className="text-xs text-muted tabular-nums">
                {m.calories} cal{m.protein != null && ` · P ${Math.round(m.protein)}`}{m.times_used > 1 && ` · logged ${m.times_used}×`}
              </div>
            </div>
            {editing ? (
              <form action={deleteSavedMeal}>
                <input type="hidden" name="id" value={m.id} />
                <button className="rounded-lg px-3 py-1.5 text-sm text-danger">Remove</button>
              </form>
            ) : (
              <form action={logSavedMeal} className="flex items-center gap-1">
                <input type="hidden" name="meal_id" value={m.id} />
                <input type="hidden" name="day" value={day} />
                <input type="hidden" name="slot" value={slot} />
                <select name="servings" defaultValue="1" className="rounded-lg bg-surface-2 px-1.5 py-1.5 text-sm" aria-label="Servings">
                  {["0.5", "1", "1.5", "2"].map((s) => <option key={s} value={s}>×{s}</option>)}
                </select>
                <Submit className="rounded-lg bg-lime px-3 py-1.5 text-sm font-bold text-bg disabled:opacity-50">Log</Submit>
              </form>
            )}
          </li>
        ))}
        {!shown.length && <li className="px-4 py-3 text-sm text-muted">No match.</li>}
      </ul>
    </div>
  );
}

function QuickAdd({ day, slot, prefill }: { day: string; slot: Slot; prefill: Estimate | null }) {
  const [state, action] = useActionState<FormState, FormData>(addFood, undefined);
  const r = (n?: number) => (n === undefined ? "" : String(Math.round(n)));
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="day" value={day} />
      <input type="hidden" name="slot" value={slot} />
      <input type="hidden" name="source" value={prefill?.from ?? "manual"} />
      {prefill && (
        <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted">
          {prefill.from === "label" ? "Filled in from the label. Name it and check the numbers against the photo." : "Claude’s estimate is filled in. Adjust anything that looks off."}
        </p>
      )}
      <input name="name" className="field" placeholder="What was it? e.g. Chipotle chicken bowl" defaultValue={prefill?.name ?? ""} autoFocus={!prefill || prefill.from === "label"} required />
      <label className="block">
        <span className="mb-1 block text-xs text-muted">Calories</span>
        <input name="calories" type="number" inputMode="numeric" className="field font-display text-2xl" placeholder="0" defaultValue={r(prefill?.calories)} required />
      </label>
      <div className="grid grid-cols-3 gap-2">
        {([["protein", "Protein", "text-protein"], ["carbs", "Carbs", "text-carbs"], ["fat", "Fat", "text-fat"]] as const).map(([n, label, color]) => (
          <label key={n} className="block">
            <span className={`mb-1 block text-xs ${color}`}>{label} (g)</span>
            <input name={n} type="number" inputMode="decimal" step="any" className="field" placeholder="–" defaultValue={r(prefill?.[n])} />
          </label>
        ))}
      </div>
      <label className="flex items-center gap-3 rounded-xl bg-surface px-4 py-3 text-sm">
        <input type="checkbox" name="save" defaultChecked={!!prefill} className="size-5 accent-[var(--lime)]" />
        Save to My Meals for one-tap logging next time
      </label>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      <Submit>Add to {SLOT_LABEL[slot].toLowerCase()}</Submit>
    </form>
  );
}

function AskClaude({ onEstimate }: { onEstimate: (e: Estimate) => void }) {
  const [desc, setDesc] = useState("");
  const [reply, setReply] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const prompt = buildPrompt(desc);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Couldn't copy. Use “Open in Claude” instead.");
    }
  }

  function useReply() {
    const est = parseReply(reply);
    if (!est) return setError("Couldn't find a calorie number in that reply. Paste Claude's whole answer.");
    setError("");
    onEstimate({ ...est, name: est.name || desc.trim().slice(0, 120) });
  }

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="mb-2 text-sm font-semibold"><span className="text-lime">1.</span> Describe it roughly</div>
        <textarea className="field min-h-24" value={desc} onChange={(e) => setDesc(e.target.value)}
          placeholder="DoorDash: 2 slices pepperoni from Dominos + garlic knots, ate about half the knots" />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a href={desc.trim() ? `https://claude.ai/new?q=${encodeURIComponent(prompt)}` : undefined} target="_blank" rel="noreferrer"
            aria-disabled={!desc.trim()}
            className={`rounded-xl py-2.5 text-center text-sm font-semibold ${desc.trim() ? "bg-lime text-bg" : "pointer-events-none bg-surface-2 text-muted"}`}>
            Open in Claude
          </a>
          <button type="button" onClick={copy} disabled={!desc.trim()} className="rounded-xl bg-surface-2 py-2.5 text-sm disabled:text-muted">
            {copied ? "Copied ✓" : "Copy prompt"}
          </button>
        </div>
      </div>
      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="mb-2 text-sm font-semibold"><span className="text-lime">2.</span> Paste Claude’s reply</div>
        <textarea className="field min-h-24 font-mono text-sm" value={reply} onChange={(e) => setReply(e.target.value)}
          placeholder='{"name": "...", "calories": 850, ...}' />
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        <button type="button" onClick={useReply} disabled={!reply.trim()} className="btn-primary mt-3 w-full">Use this estimate</button>
      </div>
    </div>
  );
}

const QTYS = [0.5, 1, 1.5, 2, 3];

function FoodList({ day, slot, foods, onSearchOnline }: { day: string; slot: Slot; foods: Food[]; onSearchOnline: (q: string) => void }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const cats = [...new Set(foods.map((f) => f.category))];
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = foods.filter((f) => (!cat || f.category === cat) && words.every((w) => f.name.toLowerCase().includes(w)));
  const r = (n: number) => Math.round(n * qty * 10) / 10;

  return (
    <div className="space-y-3">
      <input className="field" placeholder={`Search ${foods.length} foods`} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="flex gap-2 overflow-x-auto pb-1">
        {cats.map((c) => (
          <button key={c} type="button" onClick={() => setCat(cat === c ? null : c)}
            className={`rounded-full border px-3 py-1.5 text-sm whitespace-nowrap ${cat === c ? "border-lime bg-lime text-bg font-semibold" : "border-line bg-surface text-muted"}`}>
            {c}
          </button>
        ))}
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {shown.map((f) => {
          const open = f.id === openId;
          return (
            <li key={f.id}>
              <button type="button" onClick={() => { setOpenId(open ? null : f.id); setQty(1); }} className="flex w-full items-center gap-3 px-4 py-3 text-left" aria-expanded={open}>
                <div className="min-w-0 flex-1">
                  <div className="truncate">{f.name}</div>
                  <div className="text-xs text-muted tabular-nums">
                    {f.serving} · <span className="text-protein">P {f.protein}</span> · <span className="text-carbs">C {f.carbs}</span> · <span className="text-fat">F {f.fat}</span>
                  </div>
                </div>
                <div className="tabular-nums font-semibold">{Math.round(f.calories)}</div>
              </button>
              {open && (
                <form action={logFood} className="space-y-3 bg-surface-2 px-4 py-3">
                  <input type="hidden" name="food_id" value={f.id} />
                  <input type="hidden" name="day" value={day} />
                  <input type="hidden" name="slot" value={slot} />
                  <input type="hidden" name="qty" value={qty} />
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted">Servings</span>
                    {QTYS.map((n) => (
                      <button key={n} type="button" onClick={() => setQty(n)}
                        className={`rounded-lg px-2.5 py-1.5 text-sm tabular-nums ${qty === n ? "bg-lime font-bold text-bg" : "bg-surface text-muted"}`}>
                        {n}
                      </button>
                    ))}
                    <input type="number" inputMode="decimal" step="any" min="0.1" max="20" value={qty} aria-label="Custom servings"
                      onChange={(e) => setQty(Math.min(20, Math.max(0, Number(e.target.value) || 0)))}
                      className="w-14 rounded-lg border border-line bg-surface px-2 py-1.5 text-center text-sm tabular-nums" />
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center text-sm tabular-nums">
                    <div><b className="block text-lg">{Math.round(f.calories * qty)}</b><span className="text-xs text-muted">cal</span></div>
                    <div><b className="block text-lg text-protein">{r(f.protein)}g</b><span className="text-xs text-muted">protein</span></div>
                    <div><b className="block text-lg text-carbs">{r(f.carbs)}g</b><span className="text-xs text-muted">carbs</span></div>
                    <div><b className="block text-lg text-fat">{r(f.fat)}g</b><span className="text-xs text-muted">fat</span></div>
                  </div>
                  <Submit>Add to {SLOT_LABEL[slot].toLowerCase()}</Submit>
                </form>
              )}
            </li>
          );
        })}
        {!shown.length && <li className="px-4 py-3 text-sm text-muted">Not in the built-in list.</li>}
      </ul>
      {q.trim().length >= 2 && (
        <button type="button" onClick={() => onSearchOnline(q.trim())} className="w-full rounded-xl border border-line bg-surface py-2.5 text-sm font-semibold text-lime">
          Search packaged foods for “{q.trim()}” →
        </button>
      )}
      <p className="px-1 text-xs text-muted">Typical values per serving. Brands and restaurant portions vary.</p>
    </div>
  );
}
