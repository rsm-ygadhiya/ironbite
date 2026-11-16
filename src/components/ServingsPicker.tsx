"use client";

import { LIMITS } from "@/lib/vocab";

const QTYS = [0.5, 1, 1.5, 2, 3];
const SHADE = { surface: "bg-surface", "surface-2": "bg-surface-2" };

/** Preset and typed-in serving counts. `shade` is the fill of the unselected controls, so they stand out from the panel behind. */
export function ServingsPicker({ qty, onChange, shade, label }: { qty: number; onChange: (qty: number) => void; shade: keyof typeof SHADE; label?: string }) {
  return (
    <div className="flex items-center gap-2">
      {label && <span className="text-xs text-muted">{label}</span>}
      {QTYS.map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)}
          className={`rounded-lg px-2.5 py-1.5 text-sm tabular-nums ${qty === n ? "bg-lime font-bold text-bg" : `${SHADE[shade]} text-muted`}`}>
          {n}
        </button>
      ))}
      <input type="number" inputMode="decimal" step="any" min="0.1" max={LIMITS.servingsMax} value={qty} aria-label="Custom servings"
        onChange={(e) => onChange(Math.min(LIMITS.servingsMax, Math.max(0, Number(e.target.value) || 0)))}
        className={`w-14 rounded-lg border border-line ${SHADE[shade]} px-2 py-1.5 text-center text-sm tabular-nums`} />
    </div>
  );
}
