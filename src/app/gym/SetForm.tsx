"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/form";
import { addSet } from "./actions";

export function SetForm({ day, exerciseId, weight, reps, keep }: { day: string; exerciseId: number; weight: number | null; reps: number | null; keep: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addSet, undefined);
  return (
    <form action={action} className="flex items-end gap-2 p-3">
      <input type="hidden" name="day" value={day} />
      <input type="hidden" name="exercise_id" value={exerciseId} />
      <input type="hidden" name="keep" value={keep} />
      <label className="flex-1">
        <span className="mb-1 block text-xs text-muted">Weight (lb)</span>
        <input name="weight" type="number" inputMode="decimal" step="any" placeholder="BW" defaultValue={weight ? +weight.toFixed(1) : ""} className="field text-center text-lg tabular-nums" />
      </label>
      <label className="flex-1">
        <span className="mb-1 block text-xs text-muted">Reps</span>
        <input name="reps" type="number" inputMode="numeric" placeholder="0" defaultValue={reps ?? ""} className="field text-center text-lg tabular-nums" required />
      </label>
      <button disabled={pending} className="btn-primary h-[50px] px-4 whitespace-nowrap">{pending ? "…" : "+ Set"}</button>
      {state?.error && <p className="basis-full text-sm text-danger">{state.error}</p>}
    </form>
  );
}
