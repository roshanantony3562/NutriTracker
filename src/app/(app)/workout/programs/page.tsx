import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { FigureStill } from "@/components/workout/Figure3D";
import { ProgramButton } from "@/components/workout/ProgramButton";
import { requireUser } from "@/lib/auth";
import { WEEKDAYS } from "@/lib/workout/custom";
import { getCustomDays, getDemoCharacter, getFollowing, getWorkoutProfile } from "@/lib/workout/data";
import { type Program, PROGRAMS, SOURCES, type SourceKey } from "@/lib/workout/programs";
import { EXPERIENCE_LABEL, EXPERIENCE_LEVELS, type Experience } from "@/lib/workout/types";

export const metadata = { title: "Workout programs · Vital" };

const rank = (x: Experience) => EXPERIENCE_LEVELS.indexOf(x);

export default async function ProgramsPage() {
  const user = await requireUser();
  const [profile, following, character, custom] = await Promise.all([getWorkoutProfile(user.id), getFollowing(user.id), getDemoCharacter(user.id), getCustomDays(user.id)]);
  if (!profile) redirect("/workout/profile?setup=1");
  const current = following?.now ? following.program.slug : null;

  return (
    <div className="space-y-6">
      <PageHeader title="Workout programs" back="/workout" sub="Plans that build up over several weeks. Each one still follows your level, equipment and limitations." />

      {following && !following.now && (
        <p role="status" className="rounded-2xl bg-success-soft px-4 py-3 text-ui text-success">
          You reached the end of {following.program.name}. Your automatic plan is back; start another program any time.
        </p>
      )}

      {custom.length > 0 && (
        <p className="rounded-2xl bg-accent-soft px-4 py-3 text-ui leading-snug text-accent-deep">
          The days you set up yourself ({custom.map((c) => WEEKDAYS[c.weekday]).join(", ")}) stay as they are in any program.{" "}
          <Link href="/workout/customize" className="font-semibold underline">
            Edit them
          </Link>
        </p>
      )}

      <ul className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
        {PROGRAMS.map((p) => (
          <li key={p.slug} className={`card flex flex-col p-4 sm:p-5 ${current === p.slug ? "ring-2 ring-accent" : ""}`}>
            <div className="flex gap-4">
              <span className="block aspect-[160/138] w-28 shrink-0 self-start overflow-hidden rounded-xl bg-bg sm:w-36" aria-hidden>
                <FigureStill slug={p.cover} character={character} className="h-full w-full" />
              </span>
              <div className="min-w-0">
                <h2 className="text-title font-semibold text-ink">{p.name}</h2>
                <p className="mt-0.5 text-small font-medium text-muted">
                  {p.weeks} weeks · {p.days} days a week · {EXPERIENCE_LABEL[p.level]}
                </p>
                <p className="mt-2 text-ui leading-snug text-ink">{p.summary}</p>
              </div>
            </div>

            <p className="mt-3 text-small leading-snug text-muted">
              <b className="font-semibold text-ink">Best for:</b> {p.bestFor}.
            </p>
            {current === p.slug && following?.now && (
              <p className="mt-3 rounded-xl bg-accent-soft px-3.5 py-2.5 text-ui font-semibold text-accent-deep">
                You&apos;re in week {following.now.week} of {p.weeks}: {following.now.block.name}
              </p>
            )}
            <Fit program={p} experience={profile.experience} minutes={profile.minutesPerSession} equipment={profile.equipment.length} />

            <details className="group mt-3">
              <summary className="cursor-pointer text-small font-semibold text-accent">Week by week</summary>
              <table className="mt-2 w-full text-left text-small">
                <thead className="text-muted">
                  <tr>
                    {["Weeks", "Sets", "Reps", "Rest"].map((h) => (
                      <th key={h} scope="col" className="py-1.5 pr-2 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {p.blocks.map((b, i) => {
                    const from = (p.blocks[i - 1]?.until ?? 0) + 1;
                    return (
                      <tr key={b.name}>
                        <th scope="row" className="py-1.5 pr-2 font-medium text-ink">
                          {from === b.until ? from : `${from}–${b.until}`} <span className="font-normal text-muted">{b.name}</span>
                        </th>
                        <td className="py-1.5 pr-2 tabular-nums">{b.sets}</td>
                        <td className="py-1.5 pr-2 tabular-nums">
                          {b.reps} or {b.time} s
                        </td>
                        <td className="py-1.5 tabular-nums">{b.rest} s</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="mt-2 text-caption leading-snug text-muted">Your profile can lower the sets or lengthen the rests.</p>
            </details>

            <div className="mt-auto pt-4">
              <ProgramButton slug={p.slug} name={p.name} state={current === p.slug ? "current" : current ? "switch" : "start"} />
            </div>
          </li>
        ))}
      </ul>

      <section aria-labelledby="src-h" className="card p-5">
        <h2 id="src-h" className="text-title font-semibold text-ink">
          What these programs are based on
        </h2>
        <ul className="mt-3 grid gap-4 lg:grid-cols-2">
          {(Object.keys(SOURCES) as SourceKey[]).map((k) => (
            <li key={k} className="text-ui leading-snug text-ink">
              <a href={SOURCES[k].url} target="_blank" rel="noreferrer" className="font-semibold text-accent hover:underline">
                {SOURCES[k].name}
              </a>
              <p className="mt-1 text-small leading-snug text-muted">{SOURCES[k].says}</p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-small leading-snug text-muted">
          We wrote these programs ourselves from the guidelines above. They have not been reviewed by a certified trainer or endorsed by these organisations, and they are not medical advice. Stop any exercise that causes pain, dizziness or chest discomfort.{" "}
          <Link href="/workout/profile" className="font-semibold text-accent hover:underline">
            Update your limitations
          </Link>
        </p>
      </section>
    </div>
  );
}

/** Says plainly when a program asks for more than the person's settings allow. */
function Fit({ program, experience, minutes, equipment }: { program: Program; experience: Experience; minutes: number; equipment: number }) {
  const notes: string[] = [];
  if (rank(experience) < rank(program.level)) notes.push(`Made for ${EXPERIENCE_LABEL[program.level].toLowerCase()} level. You're set to ${EXPERIENCE_LABEL[experience].toLowerCase()}, so you'll get easier exercises.`);
  if (minutes < program.minutes) notes.push(`Works best with ${program.minutes} minutes. Yours are set to ${minutes}.`);
  if (!equipment && (program.goal === "strength" || program.goal === "muscle_building")) notes.push("Dumbbells, bands or a pull-up bar make this one work much better.");
  if (!notes.length) return null;
  return (
    <ul className="mt-3 space-y-1 rounded-xl bg-warn-soft px-3.5 py-2.5 text-small leading-snug text-warn">
      {notes.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>
  );
}
