import { ChevronRight, CircleAlert, Database, Dumbbell, Flag, ListChecks, type LucideIcon, Salad, Search, Users } from "lucide-react";
import Link from "next/link";
import { adminResolveReport } from "@/app/actions/admin";
import { ActionButton } from "@/components/ActionButton";
import { FoodThumb, PageTitle, SectionHead, SourceBadge } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { EXERCISES } from "@/lib/workout/exercises";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const rawQ: unknown = (await searchParams).q; // ?q=a&q=b arrives as an array
  const q = typeof rawQ === "string" ? rawQ.trim().slice(0, 60) : "";
  let dbOk = true;
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbOk = false;
  }
  // Aggregate counts only — admins do not see individual users' logs.
  const [users, catalogue, unverified, openReports, logItems, reports, foods] = await Promise.all([
    prisma.user.count(),
    prisma.food.count({ where: { createdById: null } }),
    prisma.food.count({ where: { createdById: null, verified: false } }),
    prisma.foodReport.count({ where: { status: "open" } }),
    prisma.mealLogItem.count(),
    prisma.foodReport.findMany({ where: { status: "open" }, include: { food: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.food.findMany({
      where: { createdById: null, ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { localNames: { contains: q, mode: "insensitive" } }] } : {}) },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: 100,
      select: { id: true, name: true, kind: true, category: true, verified: true, source: true },
    }),
  ]);

  const stats: { label: string; value: string | number; icon: LucideIcon; tint: string; color: string }[] = [
    { label: "Database", value: dbOk ? "OK" : "Error", icon: Database, tint: dbOk ? "var(--success-soft)" : "var(--danger-soft)", color: dbOk ? "var(--success)" : "var(--danger)" },
    { label: "Users", value: users, icon: Users, tint: "var(--accent-soft)", color: "var(--board)" },
    { label: "Catalogue foods", value: catalogue, icon: Salad, tint: "var(--success-soft)", color: "var(--success)" },
    { label: "Unverified foods", value: unverified, icon: CircleAlert, tint: "var(--warn-soft)", color: "var(--warn)" },
    { label: "Open reports", value: openReports, icon: Flag, tint: "var(--danger-soft)", color: "var(--danger)" },
    { label: "Logged items (total)", value: logItems, icon: ListChecks, tint: "var(--water-soft)", color: "var(--fat)" },
  ];

  return (
    <div className="space-y-6">
      <PageTitle back="/settings" title="Admin Dashboard" sub="Catalogue management and service health. Private user logs are not accessible here." />
      <section aria-label="Service health" className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        {stats.map((s) => {
          const I = s.icon;
          return (
            <div key={s.label} className="card flex items-center gap-3 p-4">
              <span className="well h-11 w-11" style={{ background: s.tint, color: s.color }} aria-hidden>
                <I size={21} strokeWidth={2.1} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-caption text-muted">{s.label}</p>
                <p className="text-heading font-semibold leading-tight" style={s.value === "Error" ? { color: s.color } : undefined}>
                  {typeof s.value === "number" ? s.value.toLocaleString("en-IN") : s.value}
                </p>
              </div>
            </div>
          );
        })}
      </section>

      <Link href="/admin/workouts" className="card flex items-center gap-3.5 p-4">
        <span className="well h-11 w-11 bg-accent-soft text-accent" aria-hidden>
          <Dumbbell size={21} strokeWidth={2.1} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">All workouts</span>
          <span className="block text-caption text-muted">See all {EXERCISES.length} exercises with their animations and instructions</span>
        </span>
        <ChevronRight size={18} strokeWidth={2.2} className="text-muted" aria-hidden />
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr] 2xl:grid-cols-[1fr_2.4fr]">
        <section className="card h-fit p-5 lg:sticky lg:top-6">
          <SectionHead>Reported entries</SectionHead>
          {reports.length === 0 ? (
            <p className="text-sm text-muted">No open reports.</p>
          ) : (
            <ul className="divide-y divide-line">
              {reports.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <Link href={`/admin/food/${r.food.id}`} className="font-semibold text-accent hover:underline">
                      {r.food.name}
                    </Link>
                    <p className="text-muted">{r.message}</p>
                  </div>
                  <ActionButton action={adminResolveReport.bind(null, r.id)} className="btn-secondary min-h-9 px-3 text-sm">
                    Mark resolved
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <SectionHead>Catalogue</SectionHead>
          <form className="mb-3 flex gap-2">
            <label htmlFor="aq" className="sr-only">
              Search catalogue
            </label>
            <div className="relative flex-1">
              <Search size={18} strokeWidth={2.2} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
              <input id="aq" name="q" defaultValue={q} className="input pl-10" placeholder="Search catalogue" />
            </div>
            <button className="btn-primary shrink-0">Search</button>
          </form>
          <ul className="divide-y divide-line 2xl:grid 2xl:grid-cols-2 2xl:gap-x-6 2xl:divide-y-0">
            {foods.map((f) => (
              <li key={f.id}>
                <Link href={`/admin/food/${f.id}`} className="flex items-center gap-3 rounded-xl px-1 py-2.5 text-sm hover:bg-accent-soft/60">
                  <FoodThumb category={f.category} kind={f.kind} name={f.name} size={40} rounded="rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{f.name}</span>
                    <span className="text-xs text-muted">{f.kind}</span>
                  </span>
                  <SourceBadge verified={f.verified} source={f.source} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}