"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { dayHref } from "@/lib/day";
import type { FormState } from "@/lib/form";
import type { Exercise } from "@/lib/gym";
import { MUSCLES } from "@/lib/vocab";
import { createExercise } from "../actions";

export function Picker({ day, today, added, exercises }: { day: string; today: string; added: string[]; exercises: Exercise[] }) {
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<string | null>(null);
  const [state, action, pending] = useActionState<FormState, FormData>(createExercise, undefined);
  const needle = q.trim().toLowerCase();
  const shown = exercises.filter((e) => (!muscle || e.muscle === muscle) && e.name.toLowerCase().includes(needle));
  const recent = !needle && !muscle ? shown.filter((e) => e.last_day) : [];
  const rest = shown.filter((e) => !recent.includes(e));
  const href = (id: number) => dayHref("/gym", day, `add=${[...new Set([...added, String(id)])].join(",")}`, today);
  const exact = exercises.some((e) => e.name.toLowerCase() === needle);

  const row = (e: Exercise) => (
    <li key={e.id}>
      <Link href={href(e.id)} className="flex items-center justify-between px-4 py-3 active:bg-surface-2">
        <span>{e.name}</span>
        <span className="text-xs text-muted capitalize">{e.uses > 0 ? `${e.uses} sets` : e.muscle}</span>
      </Link>
    </li>
  );

  return (
    <div className="mt-2 space-y-3">
      <input className="field" placeholder="Search or type a new exercise" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <div className="flex gap-2 overflow-x-auto pb-1">
        {MUSCLES.map((m) => (
          <button key={m} onClick={() => setMuscle(muscle === m ? null : m)}
            className={`rounded-full border px-3 py-1.5 text-sm capitalize whitespace-nowrap ${muscle === m ? "border-lime bg-lime text-bg font-semibold" : "border-line bg-surface text-muted"}`}>
            {m}
          </button>
        ))}
      </div>

      {needle && !exact && (
        <form action={action} className="flex gap-2 rounded-2xl border border-dashed border-line p-3">
          <input type="hidden" name="name" value={q.trim()} />
          <input type="hidden" name="day" value={day} />
          <select name="muscle" defaultValue={muscle ?? "other"} className="rounded-xl bg-surface-2 px-2 text-sm capitalize">
            {MUSCLES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <button disabled={pending} className="btn-primary flex-1 py-2.5 text-sm">{pending ? "Adding…" : `Create “${q.trim()}”`}</button>
        </form>
      )}
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}

      {recent.length > 0 && (
        <>
          <h2 className="px-1 text-xs uppercase tracking-wider text-muted">Recent</h2>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">{recent.map(row)}</ul>
          <h2 className="px-1 text-xs uppercase tracking-wider text-muted">All</h2>
        </>
      )}
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {rest.map(row)}
        {!rest.length && <li className="px-4 py-3 text-sm text-muted">No match. Create it above.</li>}
      </ul>
    </div>
  );
}
