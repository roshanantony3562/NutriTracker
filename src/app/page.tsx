import { existsSync } from "node:fs";
import { join } from "node:path";
import { ArrowRight, ChartColumn, Droplet, Dumbbell, Target, Utensils } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FoodThumb, NUTRIENT_STYLE, ProgressRing, categoryColor } from "@/components/ui";
import { LogoMark } from "@/components/Wordmark";
import { getSession } from "@/lib/auth";
import { SAFETY_NOTICE } from "@/lib/nutrition/reference";
import type { NutrientKey } from "@/lib/nutrition/types";

/* Each feature wears one of the market colours (same source as the food-group rings). */
const FEATURES = [
  { icon: Utensils, title: "Track food & calories", text: "Log idli, puttu or a ladle of sambar in household servings.", ...categoryColor("curry") },
  { icon: ChartColumn, title: "Analyse your nutrition", text: "See which nutrients may be under-represented so far today.", ...categoryColor("mixed_dish") },
  { icon: Dumbbell, title: "Personal workouts", text: "A daily plan for your goal, time and body, with animated tutorials.", ...categoryColor("breakfast_dish") },
  { icon: Droplet, title: "Track water intake", text: "Quick glasses, your own goal, gentle reminders.", ...categoryColor("seafood") },
  { icon: Target, title: "Reach your health goals", text: "Targets you set; nothing changes without you.", ...categoryColor("side") },
];

const MARKET_ROW = [
  { category: "breakfast_dish", label: "Breakfast" },
  { category: "curry", label: "Curries" },
  { category: "side", label: "Thoran" },
  { category: "fruit", label: "Fruit" },
  { category: "beverage", label: "Chai" },
];

/* Illustrative figures for the preview card, labelled "Example" on the page. */
const EXAMPLE: { k: NutrientKey; v: string }[] = [
  { k: "energyKcal", v: "1,180 / 1,650" },
  { k: "proteinG", v: "62 / 90 g" },
  { k: "carbsG", v: "140 / 210 g" },
  { k: "fatG", v: "42 / 55 g" },
];

export default async function Home() {
  if (await getSession()) redirect("/dashboard");
  const hasHero = existsSync(join(process.cwd(), "public", "food", "hero.jpg"));
  return (
    <div className="min-h-dvh overflow-x-clip bg-bg">
      {/* Aubergine band: name, promise, actions, and the food itself. */}
      <section className="bg-accent-night text-accent-ink">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 pt-5">
          <span className="inline-flex items-center gap-2.5">
            <LogoMark size={36} />
            <span className="flex flex-col leading-none">
              <span className="font-display text-heading font-extrabold tracking-[0.04em]">VITAL</span>
              <span className="mt-1 text-[0.6rem] font-semibold tracking-[0.18em] text-on-accent-muted">HEALTH &amp; FITNESS</span>
            </span>
          </span>
          <Link href="/login" className="inline-flex min-h-11 items-center rounded-xl px-3 text-body font-semibold text-on-accent-muted hover:bg-white/10 hover:text-white">
            Sign in
          </Link>
        </header>

        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-14 pt-8 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:pb-20 lg:pt-12">
          <div className="text-center lg:text-left">
            <h1 className="text-display font-extrabold leading-[0.95] tracking-[-0.04em] md:text-hero">
              Eat smart.
              <br />
              <span className="text-spice">Live healthy.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-[44ch] text-lead leading-relaxed text-on-accent-muted lg:mx-0">
              Track your nutrition with familiar Kerala and Indian meals, see what your day may be missing, and get a daily workout made for your body and goal.
            </p>
            <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
              <Link href="/signup" className="btn-primary min-h-12 w-full max-w-xs px-7 text-lead sm:w-auto">
                Get Started <ArrowRight size={18} strokeWidth={2.4} />
              </Link>
              <Link href="/login" className="inline-flex min-h-12 w-full max-w-xs items-center justify-center rounded-xl border-2 border-white/40 px-7 text-lead font-semibold text-white transition hover:border-white hover:bg-white/10 sm:w-auto">
                I have an account
              </Link>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-md">
            {hasHero && (
              <div className="relative h-64 overflow-hidden rounded-[22px] sm:h-72">
                <Image src="/food/hero.jpg" alt="Coconut puttu with kadala curry and steamed banana" fill priority sizes="(min-width: 1024px) 450px, 92vw" className="object-cover" />
              </div>
            )}
            {/* The catalogue's own food groups, each in its market colour. */}
            <ul className="mt-4 flex justify-center gap-3 lg:justify-start" aria-label="Some of the food groups in the catalogue">
              {MARKET_ROW.map((g) => (
                <li key={g.category} className="flex flex-col items-center gap-1.5">
                  <FoodThumb category={g.category} name={g.label} size={58} rounded="rounded-full" />
                  <span className="text-caption font-medium text-on-accent-muted">{g.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <main className="mx-auto grid max-w-6xl items-start gap-10 px-5 pb-16 pt-12 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        <ul className="mx-auto grid w-full max-w-md gap-4 text-left lg:mx-0">
          {FEATURES.map((f) => {
            const I = f.icon;
            return (
              <li key={f.title} className="flex items-center gap-3.5">
                <span className="well h-12 w-12" style={{ background: f.tint, color: f.color }} aria-hidden>
                  <I size={22} strokeWidth={2.1} />
                </span>
                <span>
                  <span className="block font-display text-title font-bold">{f.title}</span>
                  <span className="block text-small leading-snug text-muted">{f.text}</span>
                </span>
              </li>
            );
          })}
        </ul>

        <div className="relative mx-auto w-full max-w-md">
          <figure className="card p-5">
            <figcaption className="mb-4 flex items-center justify-between text-small">
              <span className="font-semibold text-ink">Your day at a glance</span>
              <span className="tag tag-accent">Example</span>
            </figcaption>
            <div className="flex items-center gap-5">
              <ProgressRing value={0.72} size={140} label="Example: 72% of daily goal">
                <span className="text-h1 font-bold leading-none tracking-[-0.03em]">72%</span>
                <span className="mt-1 text-caption text-muted">of daily goal</span>
              </ProgressRing>
              <ul className="space-y-2.5">
                {EXAMPLE.map(({ k, v }) => {
                  const s = NUTRIENT_STYLE[k];
                  const I = s.icon;
                  return (
                    <li key={k} className="flex items-center gap-2.5">
                      <I size={19} strokeWidth={2.2} style={{ color: s.color }} aria-hidden />
                      <span className="leading-tight">
                        <span className="block text-caption text-muted">{s.short}</span>
                        <b className="text-ui font-semibold">{v}</b>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="mt-5 rounded-2xl bg-spice-soft p-4">
              <p className="flex items-center gap-1.5 text-caption font-semibold text-spice-ink">
                Today&apos;s workout
              </p>
              <p className="mt-1 text-body font-semibold">Full body strength</p>
              <p className="text-small text-muted">6 exercises · about 25 minutes · beginner friendly</p>
            </div>
          </figure>
        </div>
      </main>

      <footer className="mx-auto max-w-6xl px-5 pb-10">
        <p className="max-w-[72ch] text-caption leading-snug text-muted">{SAFETY_NOTICE}</p>
      </footer>
    </div>
  );
}
