"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/form";
import { LIMITS } from "@/lib/vocab";
import { changePassword, renameProfile } from "./actions";

function Note({ state }: { state: FormState }) {
  if (state?.error) return <p className="text-sm text-danger">{state.error}</p>;
  if (state?.ok) return <p className="text-sm text-lime">{state.ok}</p>;
  return null;
}

export function AccountForms({ name }: { name: string }) {
  const [nameState, nameAction, namePending] = useActionState<FormState, FormData>(renameProfile, undefined);
  const [pwState, pwAction, pwPending] = useActionState<FormState, FormData>(changePassword, undefined);
  return (
    <>
      <section className="mt-6 space-y-2 rounded-2xl border border-line bg-surface p-4">
        <h2 className="text-sm font-semibold">Username</h2>
        <form action={nameAction} className="flex gap-2">
          <input name="name" defaultValue={name} maxLength={LIMITS.nameMax} autoComplete="username" autoCapitalize="none" className="field" aria-label="Username" required />
          <button disabled={namePending} className="rounded-xl bg-surface-2 px-4 text-sm font-semibold">{namePending ? "…" : "Save"}</button>
        </form>
        <Note state={nameState} />
      </section>

      <section className="mt-3 space-y-2 rounded-2xl border border-line bg-surface p-4">
        <h2 className="text-sm font-semibold">Change password</h2>
        <form action={pwAction} className="space-y-2">
          {/* Hidden username keeps password managers attaching the new password to the right login. */}
          <input type="text" name="username" autoComplete="username" value={name} readOnly hidden />
          <input name="current" type="password" autoComplete="current-password" className="field" placeholder="Current password" required />
          <input name="next" type="password" autoComplete="new-password" minLength={LIMITS.passwordMin} className="field" placeholder={`New password (${LIMITS.passwordMin}+ characters)`} required />
          <button disabled={pwPending} className="w-full rounded-xl bg-surface-2 py-2.5 text-sm font-semibold">{pwPending ? "Saving…" : "Change password"}</button>
        </form>
        <Note state={pwState} />
      </section>
    </>
  );
}
