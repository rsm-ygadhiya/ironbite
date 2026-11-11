"use client";

import { useActionState, useState } from "react";
import { addProfile, renameProfile, type FormState } from "../actions";

function Rename({ id, name }: { id: number; name: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(renameProfile, undefined);
  return (
    <form action={action} className="flex gap-2">
      <input type="hidden" name="id" value={id} />
      <input name="name" defaultValue={name} maxLength={24} className="field" aria-label={`Name for ${name}`} required />
      <button disabled={pending} className="rounded-xl bg-surface-2 px-4 text-sm">{pending ? "…" : "Save"}</button>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
    </form>
  );
}

export function ProfileEditor({ profiles }: { profiles: { id: number; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(addProfile, undefined);
  if (!open) {
    return <button onClick={() => setOpen(true)} className="mx-auto mt-8 block text-sm text-muted underline-offset-2 hover:underline">Edit names or add a profile</button>;
  }
  return (
    <section className="mt-8 space-y-3">
      <h2 className="px-1 text-xs uppercase tracking-wider text-muted">Names</h2>
      {profiles.map((p) => <Rename key={p.id} id={p.id} name={p.name} />)}
      <h2 className="px-1 pt-2 text-xs uppercase tracking-wider text-muted">Add a profile</h2>
      <form action={action} className="flex gap-2">
        <input name="name" maxLength={24} className="field" placeholder="Name" required />
        <button disabled={pending} className="rounded-xl bg-lime px-4 text-sm font-bold text-bg">{pending ? "…" : "Add"}</button>
      </form>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
    </section>
  );
}
