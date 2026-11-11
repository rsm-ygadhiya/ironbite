import Link from "next/link";

export function ProfileChip({ name }: { name: string }) {
  return (
    <Link href="/profiles" className="flex items-center gap-1.5 rounded-full border border-line bg-surface py-1 pr-3 pl-1 text-sm" aria-label={`Logging as ${name}. Switch profile`}>
      <span className="grid size-6 place-items-center rounded-full bg-lime text-xs font-bold text-bg">{name.slice(0, 1).toUpperCase()}</span>
      <span className="max-w-20 truncate">{name}</span>
    </Link>
  );
}
