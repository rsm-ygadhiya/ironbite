import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logout } from "../profiles/actions";
import { GoalsForm } from "./GoalsForm";

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const me = await requireUser();
  const next = (await searchParams).next === "progress" ? "progress" : "";
  return (
    <main className="pt-safe px-4 pb-16">
      <header className="flex items-center gap-3 py-2">
        <Link href={next ? "/progress" : "/"} className="grid size-10 place-items-center rounded-full bg-surface text-xl" aria-label="Back">‹</Link>
        <h1 className="text-lg font-semibold">Daily goals · <span className="text-muted">{me.name}</span></h1>
      </header>
      <GoalsForm profile={me} next={next} />
      <form action={logout} className="mt-10 text-center">
        <button className="text-sm text-muted underline-offset-2 hover:underline">Log out</button>
      </form>
    </main>
  );
}
