"use client";

import { useActionState } from "react";
import { login, type FormState } from "../actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(login, undefined);
  return (
    <main className="pt-safe grid min-h-dvh place-items-center px-6">
      <form action={action} className="w-full space-y-4">
        <h1 className="text-center font-display text-4xl tracking-tight">IRON<span className="text-lime">BITE</span></h1>
        <p className="text-center text-sm text-muted">Fuel in. Reps out.</p>
        <input name="passcode" type="password" autoComplete="current-password" className="field text-center" placeholder="Passcode" autoFocus required />
        {state?.error && <p className="text-center text-sm text-danger">{state.error}</p>}
        <button disabled={pending} className="btn-primary w-full">{pending ? "Checking…" : "Unlock"}</button>
      </form>
    </main>
  );
}
