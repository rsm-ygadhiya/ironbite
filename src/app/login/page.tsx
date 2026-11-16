"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/form";
import { LIMITS } from "@/lib/vocab";
import { login, signup } from "../profiles/actions";

/**
 * The autocomplete hints are what let the phone's password manager save the login and fill it back
 * in with Face ID / Touch ID, so signing in again is a glance rather than typing.
 */
export default function LoginPage() {
  const [mode, setMode] = useState<"in" | "new">("in");
  const [inState, inAction, inPending] = useActionState<FormState, FormData>(login, undefined);
  const [newState, newAction, newPending] = useActionState<FormState, FormData>(signup, undefined);
  const state = mode === "in" ? inState : newState;
  const pending = mode === "in" ? inPending : newPending;

  return (
    <main className="pt-safe grid min-h-dvh place-items-center px-6">
      <div className="w-full space-y-4">
        <h1 className="text-center font-display text-4xl tracking-tight">IRON<span className="text-lime">BITE</span></h1>
        <p className="text-center text-sm text-muted">Fuel in. Reps out.</p>

        <form key={mode} action={mode === "in" ? inAction : newAction} className="space-y-3">
          <input name="name" type="text" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            className="field" placeholder="Username" maxLength={LIMITS.nameMax} autoFocus required />
          <input name="password" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"}
            className="field" placeholder={mode === "in" ? "Password" : `New password (${LIMITS.passwordMin}+ characters)`} minLength={mode === "in" ? undefined : LIMITS.passwordMin} required />
          {mode === "new" && (
            <input name="code" type="password" autoComplete="off" className="field" placeholder="Invite code" required />
          )}
          {state?.error && <p className="text-center text-sm text-danger">{state.error}</p>}
          <button disabled={pending} className="btn-primary w-full">
            {pending ? "Checking…" : mode === "in" ? "Sign in" : "Create account"}
          </button>
        </form>

        <button type="button" onClick={() => setMode(mode === "in" ? "new" : "in")} className="mx-auto block text-sm text-muted underline-offset-2 hover:underline">
          {mode === "in" ? "First time here? Create an account" : "Already have an account? Sign in"}
        </button>
        {mode === "new" && (
          <p className="text-center text-xs text-muted">
            Ask whoever runs this app for the invite code. Let your phone save the password and it will fill it in with Face ID next time.
          </p>
        )}
      </div>
    </main>
  );
}
