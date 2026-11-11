import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getGoals } from "@/lib/data";
import { logout } from "../actions";
import { GoalsForm } from "./GoalsForm";

export default async function SettingsPage() {
  await requireUser();
  const goals = await getGoals();
  return (
    <main className="pt-safe px-4 pb-16">
      <header className="flex items-center gap-3 py-2">
        <Link href="/" className="grid size-10 place-items-center rounded-full bg-surface text-xl" aria-label="Back">‹</Link>
        <h1 className="text-lg font-semibold">Daily goals</h1>
      </header>
      <GoalsForm goals={goals} />
      <form action={logout} className="mt-10 text-center">
        <button className="text-sm text-muted underline-offset-2 hover:underline">Log out</button>
      </form>
    </main>
  );
}
