"use client";

import { useActionState, useState } from "react";
import { logWeight, type FormState } from "@/app/actions";

/** One-line weigh-in. With `pickDay`, a date field allows back-filling earlier readings. */
export function WeightForm({ day, current, pickDay = false, maxDay }: { day: string; current: number | null; pickDay?: boolean; maxDay?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(logWeight, undefined);
  const [value, setValue] = useState("");
  return (
    <form action={(fd) => { setValue(""); action(fd); }} className="space-y-2">
      <div className="flex items-center gap-2">
        {pickDay
          ? <input type="date" name="day" defaultValue={day} max={maxDay ?? day} className="field shrink-0 text-sm" style={{ width: "9.25rem", paddingInline: 10 }} aria-label="Date of weigh-in" />
          : <input type="hidden" name="day" value={day} />}
        <input name="weight_lb" type="number" inputMode="decimal" step="any" required value={value} onChange={(e) => setValue(e.target.value)}
          className="field min-w-0 flex-1 tabular-nums" placeholder={current ? `${+current.toFixed(1)} lb` : "Weight (lb)"} aria-label="Weight in pounds" />
        <button disabled={pending || !value} className="rounded-xl bg-lime px-4 py-3 text-sm font-bold text-bg disabled:opacity-40">
          {pending ? "…" : current && !pickDay ? "Update" : "Save"}
        </button>
      </div>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
    </form>
  );
}
