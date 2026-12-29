import { ArrowRight, Info, Scale, ShieldAlert, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { switchToPersonalisedTargets } from "@/app/actions/body";
import { FollowScroll } from "@/components/FollowScroll";
import { ActionButton } from "@/components/ActionButton";
import { BodyProfileForm } from "@/components/BodyProfileForm";
import { TargetGrid } from "@/components/TargetGrid";
import { PageHeader, SectionHead } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getBodyState } from "@/lib/body";
import { BASIS_LABEL, getTargets } from "@/lib/data";
import { ACTIVITY, BMI_BAND_LABEL, WEIGHT_GOAL_LABEL, isActivity, isSex, isWeightGoal } from "@/lib/nutrition/personal";
import { SAFETY_NOTICE } from "@/lib/nutrition/reference";

export default async function BodyPage({ searchParams }: { searchParams: Promise<{ setup?: string }> }) {
  const user = await requireUser();
  const [{ profile, weightKg, plan }, current] = await Promise.all([getBodyState(user.id), getTargets(user.id)]);
  const setup = !profile || (await searchParams).setup === "1";
  const n = (v: number) => v.toLocaleString("en-IN");

  const form = (
    <BodyProfileForm
      setup={setup}
      values={{
        weightKg,
        heightCm: profile?.heightCm ?? null,
        goalWeightKg: profile?.goalWeightKg ?? null,
        age: profile?.age ?? null,
        sex: profile && isSex(profile.sex) ? profile.sex : null,
        activityLevel: profile && isActivity(profile.activityLevel) ? profile.activityLevel : null,
        weightGoal: profile && isWeightGoal(profile.weightGoal) ? profile.weightGoal : null,
        specialNeeds: profile?.specialNeeds ?? false,
      }}
    />
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={setup ? "Set up your nutrition profile" : "Body & targets"}
        back={setup ? null : "/settings"}
        sub={
          setup
            ? "Seven quick answers and we'll work out your daily calories, protein, carbs, fat, fibre and water. You can change them any time."
            : "Your daily targets are worked out from this information and update when your weight changes."
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:items-start">
        {/* ---------- Results (first on phones once there is a plan) ---------- */}
        <FollowScroll className="space-y-5">
          {!plan && (
            <section className="card overflow-hidden" aria-labelledby="why-h">
              <div className="bg-accent-night px-5 py-5 text-white">
                <h2 id="why-h" className="text-title font-semibold">
                  Targets made for your body
                </h2>
                <p className="mt-1 text-ui leading-snug text-on-accent-muted">
                  Everyone starts on the same general values. Your size, age and activity change what you need, sometimes by more than 1,000 kcal a day.
                </p>
              </div>
              <ul className="grid gap-3 p-5 text-ui leading-snug text-ink sm:grid-cols-3">
                <li>
                  <b className="block text-lead font-bold text-cta">1</b>Tell us your height, weight and activity.
                </li>
                <li>
                  <b className="block text-lead font-bold text-cta">2</b>We estimate the energy your body uses each day.
                </li>
                <li>
                  <b className="block text-lead font-bold text-cta">3</b>Your goal sets a safe daily target.
                </li>
              </ul>
              {setup && (
                <div className="border-t border-line px-5 py-3">
                  <Link href="/dashboard" className="inline-flex items-center gap-1 text-small font-semibold text-accent hover:underline">
                    Skip for now, use general values <ArrowRight size={14} strokeWidth={2.4} />
                  </Link>
                </div>
              )}
            </section>
          )}

          {plan?.status === "guidance" && (
            <section className="card p-5" aria-labelledby="guide-h">
              <div className="flex items-start gap-3">
                <span className="well h-11 w-11 bg-warn-soft text-warn">
                  <ShieldAlert size={21} strokeWidth={2.1} aria-hidden />
                </span>
                <div className="min-w-0">
                  <h2 id="guide-h" className="text-title font-semibold">
                    Please get personal advice
                  </h2>
                  {plan.guidanceReasons.map((r) => (
                    <p key={r} className="mt-1 text-ui leading-snug text-muted">
                      {r}
                    </p>
                  ))}
                  <p className="mt-2 text-ui leading-snug text-muted">
                    Until then the app uses <b className="text-ink">{BASIS_LABEL[current.basis]}</b>, which you can change on the{" "}
                    <Link href="/goals" className="font-semibold text-accent hover:underline">
                      Goals page
                    </Link>
                    .
                  </p>
                </div>
              </div>
            </section>
          )}

          {plan?.targets && (
            <section className="card p-5" aria-labelledby="targets-h">
              <SectionHead id="targets-h">Your daily targets</SectionHead>
              <TargetGrid
                targets={plan.targets}
                notes={{
                  energyKcal: plan.appliedGoal === "maintain" ? "to maintain" : plan.appliedGoal === "lose" ? `${n(Math.abs(plan.adjustmentKcal))} under upkeep` : `${n(plan.adjustmentKcal)} over upkeep`,
                  proteinG: `${Math.round((plan.targets.proteinG * 400) / plan.targets.energyKcal)}% of calories`,
                  carbsG: `${Math.round((plan.targets.carbsG * 400) / plan.targets.energyKcal)}% of calories`,
                  fatG: `${Math.round((plan.targets.fatG * 900) / plan.targets.energyKcal)}% of calories`,
                  fibreG: "14 g per 1,000 kcal",
                  waterMl: "drinks, through the day",
                }}
              />
              {current.basis !== "personalised" ? (
                <div className="aside mt-4 space-y-2">
                  <p>
                    The app is using <b>{BASIS_LABEL[current.basis]}</b> right now ({n(Math.round(current.targets.energyKcal ?? 0))} kcal), not these.
                  </p>
                  <ActionButton action={switchToPersonalisedTargets} className="btn-primary min-h-10 w-full text-ui" pendingLabel="Applying…">
                    Use these targets
                  </ActionButton>
                </div>
              ) : (
                <p className="mt-3 text-small text-muted">
                  In use on your dashboard. Prefer your own numbers?{" "}
                  <Link href="/goals" className="font-semibold text-accent hover:underline">
                    Edit goals
                  </Link>
                </p>
              )}
            </section>
          )}

          {plan && plan.flags.length > 0 && (
            <ul className="space-y-2">
              {plan.flags.map((f) => (
                <li key={f.text} className={`flex items-start gap-2.5 rounded-2xl px-4 py-3 text-ui leading-snug ${f.level === "warn" ? "bg-warn-soft text-warn" : "bg-info-soft text-ink"}`}>
                  {f.level === "warn" ? <TriangleAlert size={18} strokeWidth={2.2} className="mt-0.5 shrink-0" aria-hidden /> : <Info size={18} strokeWidth={2.2} className="mt-0.5 shrink-0 text-accent" aria-hidden />}
                  <span>{f.text}</span>
                </li>
              ))}
            </ul>
          )}

          {plan && profile && weightKg && (
            <section className="card p-5" aria-labelledby="how-h">
              <SectionHead id="how-h">How we worked it out</SectionHead>
              <ol className="space-y-3">
                <Step n={1} title="Body mass index (BMI)" value={`${plan.bmi}`}>
                  {weightKg} kg ÷ ({profile.heightCm / 100} m)². Range {BMI_BAND_LABEL[plan.bmiBand]}. BMI is a rough screening number; it doesn&apos;t measure body fat or health and is not a diagnosis.
                </Step>
                <Step n={2} title="Resting energy (BMR)" value={`${n(plan.bmrKcal)} kcal`}>
                  Mifflin-St Jeor equation, from your weight, height, age and sex: the energy your body uses at rest.
                </Step>
                <Step n={3} title="Daily energy use (TDEE)" value={`${n(plan.tdeeKcal)} kcal`}>
                  BMR × {isActivity(profile.activityLevel) ? `${ACTIVITY[profile.activityLevel].factor} for “${ACTIVITY[profile.activityLevel].label.toLowerCase()}”` : "your activity factor"}.
                </Step>
                <Step n={4} title={isWeightGoal(plan.appliedGoal) ? WEIGHT_GOAL_LABEL[plan.appliedGoal] : "Goal"} value={plan.targets ? `${n(plan.targets.energyKcal)} kcal` : "Not set"}>
                  {plan.appliedGoal === "lose"
                    ? `A ${n(Math.abs(plan.adjustmentKcal))} kcal daily deficit, about ${(Math.abs(plan.adjustmentKcal * 7) / 7700).toFixed(1)} kg a week. Never below your BMR or ${profile.sex === "male" ? "1,500" : "1,200"} kcal.`
                    : plan.appliedGoal === "gain"
                      ? `A ${n(plan.adjustmentKcal)} kcal daily surplus for slow, steady gain.`
                      : "Eat about what you use, so your weight stays steady."}
                  {plan.floorApplied && " The safety minimum was applied."}
                </Step>
              </ol>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-small text-muted">
                <span>
                  Goal weight <b className="text-ink">{profile.goalWeightKg} kg</b>
                  {plan.remainingKg !== 0 && ` · ${Math.abs(plan.remainingKg)} kg to ${plan.remainingKg > 0 ? "lose" : "gain"}`}
                  {plan.weeksToGoal && ` · roughly ${plan.weeksToGoal} weeks at this pace`}
                </span>
                <Link href="/weight" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
                  <Scale size={15} strokeWidth={2.2} aria-hidden /> Weight progress
                </Link>
              </div>
            </section>
          )}
        </FollowScroll>

        {/* ---------- Editable body information ---------- */}
        <FollowScroll>
        <section className="card p-5" aria-labelledby="body-h">
          <SectionHead id="body-h">{profile ? "Your body information" : "About you"}</SectionHead>
          {form}
        </section>
        </FollowScroll>
      </div>

      <p className="text-caption leading-snug text-muted">{SAFETY_NOTICE}</p>
    </div>
  );
}

function Step({ n, title, value, children }: { n: number; title: string; value: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-spice text-small font-bold text-spice-ink" aria-hidden>
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-ui font-semibold text-ink">{title}</span>
          <span className="text-ui font-bold text-ink tabular-nums">{value}</span>
        </p>
        <p className="text-small leading-snug text-muted">{children}</p>
      </div>
    </li>
  );
}
