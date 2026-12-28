import { ArrowRight, Droplets, RotateCcw, Target } from "lucide-react";
import Link from "next/link";
import { switchToPersonalisedTargets } from "@/app/actions/body";
import { resetGoals } from "@/app/actions/goals";
import { ActionButton } from "@/components/ActionButton";
import { GoalsForm } from "@/components/GoalsForm";
import { NUTRIENT_STYLE, NutrientIcon, PageHeader, SectionHead, fmt } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getBodyState } from "@/lib/body";
import { getTargets } from "@/lib/data";
import { GENERAL_REFERENCE, REFERENCE_CAVEAT, proteinSuggestionFromWeight } from "@/lib/nutrition/reference";
import { NUTRIENT_META, type NutrientKey } from "@/lib/nutrition/types";

const GOAL_LABEL: Record<string, string> = {
  balanced: "Balanced eating",
  more_protein: "Include more protein",
  more_fibre: "Include more fibre",
  energy_awareness: "Energy awareness",
};

export default async function GoalsPage() {
  const user = await requireUser();
  const [t, body] = await Promise.all([getTargets(user.id), getBodyState(user.id)]);
  const proteinHint = user.weightFeatures && user.weightKg ? proteinSuggestionFromWeight(user.weightKg) : null;
  const keys: NutrientKey[] = ["energyKcal", "proteinG", "carbsG", "fatG", "fibreG", "ironMg", "calciumMg"];

  return (
    <div className="space-y-6">
      <PageHeader title="Your Goals" back="/settings">
        <div className="mx-auto grid max-w-sm grid-cols-2 gap-1 rounded-full bg-accent-soft p-1 md:mx-0">
          <span aria-current="page" className="rounded-full bg-surface py-2 text-center text-ui font-semibold text-accent-deep shadow-sm">
            Nutrition
          </span>
          <Link href="/settings" className="rounded-full py-2 text-center text-ui font-semibold text-muted hover:text-ink">
            Profile
          </Link>
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-6">
          <section className="card p-5" aria-labelledby="current">
            <SectionHead id="current">Daily targets</SectionHead>
            <p className="-mt-1 mb-2 text-small text-muted">
              Using <strong className="text-ink">{t.basis === "user_set" ? "targets you set" : t.basis === "personalised" ? "targets personalised from your body information" : "general reference values"}</strong> · focus:{" "}
              {GOAL_LABEL[user.wellnessGoal] ?? "Balanced eating"} (
              <Link href="/settings/food" className="font-semibold text-accent hover:underline">
                change
              </Link>
              )
            </p>
            <ul className="divide-y divide-line xl:grid xl:grid-cols-2 xl:gap-x-5 xl:divide-y-0">
              {keys.map((k) => {
                const v = t.targets[k];
                return (
                  <li key={k} className="flex items-center gap-3 py-2.5">
                    <NutrientIcon k={k} size={40} />
                    <div>
                      <p className="text-small text-muted">{k === "energyKcal" ? "Daily calories" : NUTRIENT_STYLE[k].short === "Fats" ? "Fat" : NUTRIENT_META[k].label}</p>
                      <p className="text-lead font-semibold">{v === null || v === undefined ? <span className="font-normal text-muted">Not set</span> : `${fmt(v, k)} ${NUTRIENT_META[k].unit}`}</p>
                    </div>
                  </li>
                );
              })}
              <li className="flex items-center gap-3 py-2.5">
                <span className="well h-10 w-10 bg-water-soft text-water" aria-hidden>
                  <Droplets size={20} strokeWidth={2.2} />
                </span>
                <div>
                  <p className="text-small text-muted">Water</p>
                  <p className="text-lead font-semibold">{t.waterMl.toLocaleString("en-IN")} ml</p>
                </div>
              </li>
            </ul>
          </section>
          {body.plan?.targets && t.basis !== "personalised" ? (
            <div className="aside space-y-2">
              <p>
                Your personalised targets are <b>{body.plan.targets.energyKcal.toLocaleString("en-IN")} kcal</b> and <b>{body.plan.targets.proteinG} g protein</b> a day, worked out
                from your body information.
              </p>
              <ActionButton action={switchToPersonalisedTargets} className="btn-primary min-h-10 w-full text-ui" pendingLabel="Applying…">
                Use personalised targets
              </ActionButton>
            </div>
          ) : !body.profile ? (
            <Link href="/body?setup=1" className="aside flex items-center gap-3 hover:brightness-[0.98]">
              <Target size={20} strokeWidth={2.2} className="shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1">
                <b className="block">Personalise your targets</b>
                Add your height, weight, age and goal and we&apos;ll calculate them for you.
              </span>
              <ArrowRight size={17} strokeWidth={2.4} className="shrink-0 text-accent" aria-hidden />
            </Link>
          ) : (
            <Link href="/body" className="inline-flex items-center gap-1 text-small font-semibold text-accent hover:underline">
              See how your targets were worked out <ArrowRight size={14} strokeWidth={2.4} />
            </Link>
          )}
          {t.basis !== "personalised" && <p className="note">{REFERENCE_CAVEAT}</p>}
        </div>

        <section className="card space-y-4 p-5" aria-labelledby="edit">
          <SectionHead id="edit">Edit Goals</SectionHead>
          <p className="-mt-2 text-small text-muted">
            {t.basis === "personalised"
              ? "Saving here replaces your personalised targets with your own numbers. They then stay fixed until you switch back."
              : "Targets change only when you save them here."}
          </p>
          {proteinHint && !body.profile && (
            <div className="aside">
              A common general guide is about 0.8 g protein per kg body weight, which would be ~{proteinHint} g/day for {user.weightKg} kg. This is a suggestion only;
              it is not applied unless you enter it below.
            </div>
          )}
          <GoalsForm
            values={{
              energyKcal: t.targets.energyKcal ?? GENERAL_REFERENCE.energyKcal,
              proteinG: t.targets.proteinG ?? GENERAL_REFERENCE.proteinG,
              carbsG: t.targets.carbsG ?? GENERAL_REFERENCE.carbsG,
              fatG: t.targets.fatG ?? GENERAL_REFERENCE.fatG,
              fibreG: t.targets.fibreG ?? GENERAL_REFERENCE.fibreG,
              ironMg: t.targets.ironMg ?? null,
              calciumMg: t.targets.calciumMg ?? null,
              waterMl: t.waterMl,
            }}
          />
          <form action={resetGoals}>
            <button className="btn-secondary w-full lg:w-auto">
              <RotateCcw size={17} strokeWidth={2.2} /> Reset to general reference values
            </button>
          </form>
          <p className="hint">
            Vital does not support very low energy targets or rapid weight-loss plans. If you have a medical condition or prescribed diet, please set targets
            with a registered dietitian or clinician.
          </p>
        </section>
      </div>
    </div>
  );
}
