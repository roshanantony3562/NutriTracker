import { ArrowRight, Dumbbell, ListChecks, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { FollowScroll } from "@/components/FollowScroll";
import { PageHeader, SectionHead } from "@/components/ui";
import { FitnessProfileForm } from "@/components/workout/FitnessProfileForm";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ACTIVITY, isActivity, SEX_LABEL, isSex } from "@/lib/nutrition/personal";
import { getFitnessForm } from "@/lib/workout/data";

export const metadata = { title: "Workout preferences · Vital" };

export default async function WorkoutProfilePage({ searchParams }: { searchParams: Promise<{ setup?: string }> }) {
  const user = await requireUser();
  const [{ saved, values }, body] = await Promise.all([getFitnessForm(user.id), prisma.bodyProfile.findUnique({ where: { userId: user.id } })]);
  const setup = !saved || (await searchParams).setup === "1";

  // What the plan reads from the body profile (kept there, not duplicated).
  const facts: [string, string | null][] = [
    ["Age", body ? `${body.age} years` : null],
    ["Sex", body && isSex(body.sex) ? SEX_LABEL[body.sex] : null],
    ["Height", body ? `${body.heightCm} cm` : null],
    ["Current weight", user.weightKg ? `${user.weightKg} kg` : null],
    ["Goal weight", body ? `${body.goalWeightKg} kg` : null],
    ["Activity level", body && isActivity(body.activityLevel) ? ACTIVITY[body.activityLevel].label : null],
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={setup ? "Set up your workouts" : "Workout preferences"}
        back={setup ? "/dashboard" : "/workout"}
        sub={
          setup
            ? "A few questions and we'll build a weekly plan that fits your goal, your time and your body. Every exercise comes with an animated tutorial."
            : "Changing anything rebuilds today's and upcoming workouts. Days you've already started are kept as they are."
        }
      />

      {setup && (
        <ul className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: ListChecks, title: "Made for you", text: "Goal, experience and time decide the exercises, sets, reps and rest." },
            { icon: ShieldCheck, title: "Safe by default", text: "Limitations rule exercises out; beginners start gently with rest days." },
            { icon: Dumbbell, title: "Learn as you go", text: "Each move has an animated demo, tips and common mistakes." },
          ].map((f) => (
            <li key={f.title} className="card flex gap-3 p-4">
              <span className="well h-10 w-10 bg-spice-soft text-spice-ink" aria-hidden>
                <f.icon size={19} strokeWidth={2.2} />
              </span>
              <span>
                <b className="block text-ui font-semibold text-ink">{f.title}</b>
                <span className="text-small leading-snug text-muted">{f.text}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-start">
        <section className="card p-5" aria-label="Fitness details">
          <FitnessProfileForm values={values} setup={setup} />
        </section>

        <FollowScroll>
        <section className="card p-5" aria-labelledby="body-h">
          <SectionHead id="body-h">From your body profile</SectionHead>
          <p className="mb-3 text-small leading-snug text-muted">The plan also uses these. Age and weight set intensity, impact and calorie estimates.</p>
          <dl className="divide-y divide-line">
            {facts.map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-3 py-2 text-ui">
                <dt className="text-muted">{k}</dt>
                <dd className={v ? "font-semibold text-ink" : "text-small text-warn"}>{v ?? "Not set"}</dd>
              </div>
            ))}
          </dl>
          <Link href={body ? "/body" : "/body?setup=1"} className="btn-secondary mt-4 w-full">
            {body ? "Edit body details" : "Add body details"} <ArrowRight size={16} strokeWidth={2.4} aria-hidden />
          </Link>
          {!body && <p className="hint">Without them the plan stays general: average weight for calorie estimates and no age-based adjustments.</p>}
        </section>
        </FollowScroll>
      </div>
    </div>
  );
}
