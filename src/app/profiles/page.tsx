import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logout } from "../actions";
import { AccountForms } from "./AccountForms";

export default async function AccountPage() {
  const me = await requireUser();
  return (
    <main className="pt-safe px-4 pb-16">
      <header className="flex items-center gap-3 py-2">
        <Link href="/" className="grid size-10 place-items-center rounded-full bg-surface text-xl" aria-label="Back">‹</Link>
        <h1 className="text-lg font-semibold">Account</h1>
      </header>
      <div className="mt-4 flex flex-col items-center gap-2">
        <span className="grid size-16 place-items-center rounded-full bg-lime font-display text-2xl text-bg">{me.name.slice(0, 1).toUpperCase()}</span>
        <p className="text-sm text-muted">Signed in as <b className="text-ink">{me.name}</b></p>
      </div>
      <AccountForms name={me.name} />
      <form action={logout} className="mt-8">
        <button className="w-full rounded-2xl border border-line bg-surface py-3 text-sm font-semibold">Sign out</button>
      </form>
      <p className="mt-3 text-center text-xs text-muted">Signing out lets someone else sign in on this device.</p>
    </main>
  );
}
