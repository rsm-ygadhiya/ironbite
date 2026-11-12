import Link from "next/link";

/** Fixed bottom area: the page's main action, then the Food / Gym / Progress tabs. */
type Tab = "food" | "gym" | "progress";
export function BottomBar({ active, cta }: { active: Tab; cta?: React.ReactNode }) {
  const tab = (key: Tab, href: string, label: string, icon: string) => (
    <Link href={href} className={`flex flex-1 flex-col items-center gap-0.5 py-1 text-xs ${active === key ? "text-lime" : "text-muted"}`}
      aria-current={active === key ? "page" : undefined}>
      <span className="text-lg leading-none">{icon}</span>
      {label}
    </Link>
  );
  return (
    <div className="pb-safe fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-bg via-bg to-bg/0 px-4 pt-6">
      <div className="mx-auto max-w-md space-y-2">
        {cta}
        <nav className="flex rounded-2xl border border-line bg-surface p-1">
          {tab("food", "/", "Food", "🍽")}
          {tab("gym", "/gym", "Gym", "🏋️")}
          {tab("progress", "/progress", "Progress", "📈")}
        </nav>
      </div>
    </div>
  );
}
