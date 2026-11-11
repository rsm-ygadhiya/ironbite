"use client";

import { useActionState } from "react";
import { saveGoals, type FormState } from "../actions";
import type { Goals } from "@/lib/data";

const FIELDS = [
  ["calorie_goal", "Calories", "kcal", "text-lime"],
  ["protein_goal", "Protein", "g", "text-protein"],
  ["carbs_goal", "Carbs", "g", "text-carbs"],
  ["fat_goal", "Fat", "g", "text-fat"],
] as const;

export function GoalsForm({ goals }: { goals: Goals }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveGoals, undefined);
  return (
    <form action={action} className="mt-2 space-y-3">
      <p className="text-sm text-muted">Leave any of these blank and the app just tracks the number without a target.</p>
      {FIELDS.map(([name, label, unit, color]) => (
        <label key={name} className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2">
          <span className={`w-20 text-sm font-semibold ${color}`}>{label}</span>
          <input name={name} type="number" inputMode="numeric" defaultValue={goals[name] ?? ""} placeholder="–"
            className="min-w-0 flex-1 bg-transparent py-2 text-right text-lg tabular-nums outline-none" />
          <span className="w-8 text-sm text-muted">{unit}</span>
        </label>
      ))}
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      <button disabled={pending} className="btn-primary w-full">{pending ? "Saving…" : "Save goals"}</button>
    </form>
  );
}
