import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { type EditorChoice, type EditorDay, PlanEditor } from "@/components/workout/PlanEditor";
import { requireUser } from "@/lib/auth";
import { addDays } from "@/lib/dates";
import { ensureCurrentWeek, getDemoCharacter, getSessionsInRange, getWeekInputs } from "@/lib/workout/data";
import { customChoices, customDefaults, deriveSettings, generateWeek, maxCustomSets, programSettings, suggestDay } from "@/lib/workout/engine";

export const metadata = { title: "Customize your plan · Vital" };

export default async function CustomizePage() {
  const user = await requireUser();
  const inputs = await getWeekInputs(user.id);
  if (!inputs) redirect("/workout/profile?setup=1");
  await ensureCurrentWeek(user.id);
  const { profile, today, weekStart, step, following, custom } = inputs;
  const [sessions, character] = await Promise.all([getSessionsInRange(user.id, weekStart, addDays(weekStart, 6)), getDemoCharacter(user.id)]);
  const settings = following ? programSettings(profile, following) : deriveSettings(profile, step);
  const auto = generateWeek(profile, weekStart, user.id, step, following);

  const days: EditorDay[] = auto.days.map((d, weekday) => {
    const s = sessions.find((x) => x.date === d.date);
    const started = !!s && (s.status !== "planned" || s.exercises.some((x) => x.status !== "pending"));
    return {
      weekday,
      isToday: d.date === today,
      applies: d.date < today || started ? "next week" : "this week",
      started: started && d.date >= today,
      auto: { kind: d.kind, title: d.title, items: d.kind === "rest" ? [] : d.exercises.map(({ slug, phase, sets, reps, durationSec, restSec }) => ({ slug, phase, sets, reps, durationSec, restSec })) },
      saved: custom.find((c) => c.weekday === weekday) ?? null,
      suggestion: suggestDay(profile, settings, d.date, user.id),
    };
  });
  const choices: EditorChoice[] = customChoices(profile, settings).map((e) => ({ slug: e.slug, main: customDefaults(e, profile, settings, "main"), gentle: customDefaults(e, profile, settings, "warmup") }));

  return (
    <div className="space-y-6">
      <PageHeader title="Customize your plan" back="/workout" sub="Change only the days you want. A day you change repeats every week; the others stay automatic." />
      <PlanEditor
        days={days}
        choices={choices}
        character={character}
        weightKg={profile.weightKg}
        maxSets={maxCustomSets(profile)}
        suggestedDays={settings.days}
        level={settings.maxDifficulty}
      />
    </div>
  );
}
