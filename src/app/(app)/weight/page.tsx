import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus, Scale, Trash2 } from "lucide-react";
import Link from "next/link";
import { deleteWeightEntry } from "@/app/actions/body";
import { FollowScroll } from "@/components/FollowScroll";
import { ActionButton } from "@/components/ActionButton";
import { WeightChart } from "@/components/WeightChart";
import { WeightLogForm } from "@/components/WeightLogForm";
import { EmptyState, PageHeader, SectionHead } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getBodyState } from "@/lib/body";
import { formatDay, todayIso } from "@/lib/dates";
import { prisma } from "@/lib/db";

const kg = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 1 });

export default async function WeightPage() {
  const user = await requireUser();
  const [{ profile, weightKg, plan }, entries] = await Promise.all([
    getBodyState(user.id),
    prisma.weightEntry.findMany({ where: { userId: user.id }, orderBy: { date: "asc" }, select: { id: true, date: true, weightKg: true } }),
  ]);
  const goal = profile?.goalWeightKg ?? null;
  const start = entries[0]?.weightKg ?? null;
  const current = weightKg;

  // Progress from the first entry toward the goal (0–100%).
  let progress: number | null = null;
  if (goal !== null && start !== null && current !== null && start !== goal) {
    progress = Math.round(Math.min(1, Math.max(0, (start - current) / (start - goal))) * 100);
  }
  const remaining = goal !== null && current !== null ? Math.round((current - goal) * 10) / 10 : null;
  const change = start !== null && current !== null ? Math.round((current - start) * 10) / 10 : null;

  return (
    <div className="space-y-6">
      <PageHeader title="Weight progress" back="/body" sub="Log your weight now and then; your daily targets follow it." />

      {!profile && entries.length === 0 ? (
        <EmptyState
          title="Set up your body information first"
          icon={
            <span className="well h-14 w-14 bg-spice-soft text-spice-ink">
              <Scale size={26} strokeWidth={2} />
            </span>
          }
        >
          <p>Add your height, weight and goal, and we&apos;ll track your progress here.</p>
          <Link href="/body?setup=1" className="btn-primary mt-4">
            Set up now <ArrowRight size={17} strokeWidth={2.4} />
          </Link>
        </EmptyState>
      ) : (
        <>
          {/* ---------- Summary ---------- */}
          <section aria-label="Summary" className="card overflow-hidden">
            <div className="grid grid-cols-3 divide-x divide-line">
              <Stat label="Current" value={current !== null ? `${kg(current)}` : "—"} unit="kg" />
              <Stat label="Goal" value={goal !== null ? kg(goal) : "—"} unit="kg" />
              <Stat
                label={remaining === null ? "To go" : remaining > 0 ? "To lose" : remaining < 0 ? "To gain" : "To go"}
                value={remaining === null ? "—" : remaining === 0 ? "0" : kg(Math.abs(remaining))}
                unit="kg"
                accent
              />
            </div>
            {progress !== null && (
              <div className="border-t border-line px-5 py-4">
                <div className="flex items-baseline justify-between text-small">
                  <span className="font-semibold text-ink">{progress >= 100 ? "Goal reached. Well done!" : `${progress}% of the way`}</span>
                  <span className="text-muted">
                    from {kg(start!)} kg to {kg(goal!)} kg
                  </span>
                </div>
                <div className="mt-2 h-3 overflow-hidden rounded-full bg-spice-soft" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Progress toward goal weight">
                  <div className="bar-fill h-full rounded-full bg-spice" style={{ width: `${Math.max(progress, 2)}%` }} />
                </div>
                {plan?.weeksToGoal && progress < 100 && <p className="hint">At your current targets, roughly {plan.weeksToGoal} more weeks. A rough estimate; real progress varies week to week.</p>}
              </div>
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-start">
            <div className="space-y-6">
              {/* ---------- Chart ---------- */}
              <section className="card p-5" aria-labelledby="chart-h">
                <SectionHead id="chart-h">Your weight over time</SectionHead>
                {entries.length >= 2 ? (
                  <WeightChart points={entries} goalKg={goal} />
                ) : (
                  <p className="rounded-2xl bg-bg px-4 py-6 text-center text-ui text-muted">Your graph appears after your second entry. Weigh in again in a few days.</p>
                )}
              </section>

              {/* ---------- History (also the chart's table view) ---------- */}
              <section className="card p-5" aria-labelledby="hist-h">
                <SectionHead id="hist-h">History</SectionHead>
                {entries.length === 0 ? (
                  <p className="text-ui text-muted">No entries yet.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {[...entries].reverse().map((e, i, arr) => {
                      const prev = arr[i + 1];
                      const d = prev ? Math.round((e.weightKg - prev.weightKg) * 10) / 10 : null;
                      const DI = d === null || d === 0 ? Minus : d > 0 ? ArrowUpRight : ArrowDownRight;
                      return (
                        <li key={e.id} className="flex items-center gap-3 py-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="text-ui font-semibold text-ink tabular-nums">{kg(e.weightKg)} kg</p>
                            <p className="text-small text-muted">{formatDay(e.date)}</p>
                          </div>
                          {d !== null && (
                            <span className="inline-flex items-center gap-0.5 text-small font-medium text-muted tabular-nums">
                              <DI size={15} strokeWidth={2.3} aria-hidden />
                              {d === 0 ? "no change" : `${d > 0 ? "+" : "−"}${kg(Math.abs(d))} kg`}
                            </span>
                          )}
                          <ActionButton
                            action={deleteWeightEntry.bind(null, e.id)}
                            className="btn-ghost h-10 w-10 px-0 text-muted hover:text-danger"
                            ariaLabel={`Delete the entry for ${formatDay(e.date)}`}
                            confirm={`Delete ${kg(e.weightKg)} kg on ${formatDay(e.date)}?`}
                            pendingLabel="…"
                          >
                            <Trash2 size={17} strokeWidth={2.1} />
                          </ActionButton>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            <FollowScroll className="order-first space-y-6 lg:order-last">
              <section className="card p-5" aria-labelledby="log-h">
                <SectionHead id="log-h">Log your weight</SectionHead>
                <WeightLogForm today={todayIso()} lastKg={current} />
              </section>
              {change !== null && entries.length > 1 && (
                <p className="aside">
                  {change === 0 ? "Same as your first entry." : `${change > 0 ? "Up" : "Down"} ${kg(Math.abs(change))} kg since ${formatDay(entries[0].date)}.`} Day-to-day changes of up to 1–2 kg are
                  normal (water, salt, meal timing). Watch the trend, not single days.
                </p>
              )}
              <Link href="/body" className="btn-secondary w-full">
                Body information & targets
              </Link>
            </FollowScroll>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, unit, accent = false }: { label: string; value: string; unit: string; accent?: boolean }) {
  return (
    <div className={`px-3 py-4 text-center ${accent ? "bg-spice-soft" : ""}`}>
      <p className={`text-small ${accent ? "font-semibold text-spice-ink" : "text-muted"}`}>{label}</p>
      <p className="mt-0.5 text-heading font-bold leading-tight tracking-[-0.02em] text-ink tabular-nums">
        {value}
        {value !== "—" && <span className="ml-0.5 text-small font-semibold text-muted">{unit}</span>}
      </p>
    </div>
  );
}
