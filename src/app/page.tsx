import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BarsGlyph, BowlGlyph, DumbbellGlyph, PeakGlyph, TumblerGlyph } from "@/components/LandingGlyphs";
import { NUTRIENT_STYLE, ProgressRing } from "@/components/ui";
import { LogoMark } from "@/components/Wordmark";
import { getSession } from "@/lib/auth";
import { SAFETY_NOTICE } from "@/lib/nutrition/reference";
import type { NutrientKey } from "@/lib/nutrition/types";

const FEATURES = [
  { glyph: BowlGlyph, title: "Track food & calories", text: "Log idli, puttu or a ladle of sambar in household servings." },
  { glyph: BarsGlyph, title: "Analyse your nutrition", text: "See which nutrients may be under-represented so far today." },
  { glyph: DumbbellGlyph, title: "Personal workouts", text: "A daily plan for your goal, time and body, with animated tutorials." },
  { glyph: TumblerGlyph, title: "Track water intake", text: "Quick glasses, your own goal, gentle reminders." },
  { glyph: PeakGlyph, title: "Reach your health goals", text: "Targets you set; nothing changes without you." },
];

/* Illustrative figures for the preview card, labelled "Example" on the page. */
const EXAMPLE: { k: NutrientKey; v: string }[] = [
  { k: "energyKcal", v: "1,180 / 1,650" },
  { k: "proteinG", v: "62 / 90 g" },
  { k: "carbsG", v: "140 / 210 g" },
  { k: "fatG", v: "42 / 55 g" },
];

/** Eased fade from the hero photo into the black the next section starts with: several stops, so neither end shows an edge. */
const HERO_FADE = `linear-gradient(to bottom, ${[
  [0, 0],
  [4, 15],
  [15, 30],
  [34, 45],
  [57, 59],
  [79, 73],
  [94, 87],
  [100, 97],
]
  .map(([a, at]) => `rgb(0 0 0 / ${a}%) ${at}%`)
  .join(", ")})`;

export default async function Home() {
  if (await getSession()) redirect("/dashboard");
  return (
    <div className="on-black flex min-h-dvh flex-col overflow-x-clip bg-black text-white">
      {/* Photo band. Upright phones and tablets: photo on top, fading down into the text. `wide` (laptops and
          phones held sideways, see globals.css): photo on the right, fading towards the text. */}
      <section className="relative isolate flex flex-col overflow-hidden [--photo:min(50svh,95vw)] wide:min-h-[calc(min(80svh,50rem,56vw)+5rem)]">
        <div className="absolute inset-x-0 top-0 -z-10 h-(--photo) wide:bottom-0 wide:left-auto wide:h-auto wide:w-[min(68%,50vw+22rem)]" aria-hidden>
          <Image src="/brand/hero-gym.webp" alt="" fill priority unoptimized className="object-cover object-[45%_35%]" />
          <div className="absolute inset-0 bg-linear-to-b from-black/75 via-black/10 via-35% to-black wide:hidden" />
          <div className="absolute inset-0 hidden bg-linear-to-r from-black via-black/35 via-25% to-transparent to-60% wide:block" />
          <div className="absolute inset-x-0 top-0 hidden h-28 bg-linear-to-b from-black/80 to-transparent wide:block" />
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-28" style={{ background: HERO_FADE }} aria-hidden />
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 pt-5">
          <span className="inline-flex items-center gap-2.5">
            <LogoMark size={36} />
            <span className="flex flex-col leading-none">
              <span className="font-display text-heading font-extrabold tracking-[0.04em]">VITAL</span>
              <span className="mt-1 text-[0.6rem] font-semibold tracking-[0.18em] text-white/80">HEALTH &amp; FITNESS</span>
            </span>
          </span>
          <Link href="/login" className="-mr-3 inline-flex min-h-11 items-center rounded-xl px-3 text-body font-semibold text-white hover:bg-white/10">
            Sign in
          </Link>
        </header>

        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 pb-10 pt-[calc(var(--photo)-9rem)] wide:pb-30 wide:pt-6">
          <div className="text-center wide:text-left">
            <h1 className="text-[clamp(2.5rem,1.5rem+5vw,4rem)] font-extrabold leading-[0.95] tracking-[-0.04em] wide:text-[clamp(2.25rem,5.2vw,4.5rem)]">
              Eat smart.
              <br />
              <span className="text-spice">Live healthy.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-[44ch] text-lead leading-relaxed text-white/80 wide:mx-0 wide:max-w-[min(24rem,34vw)] short:mt-3 short:max-w-[42vw] short:text-ui short:leading-snug">
              Track your nutrition with familiar Kerala and Indian meals, see what your day may be missing, and get a daily workout made for your body and goal.
            </p>
            <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row sm:justify-center wide:flex-row wide:justify-start short:mt-4">
              <Link href="/signup" className="btn-primary min-h-12 w-full max-w-xs px-7 text-lead sm:w-auto">
                Get Started <ArrowRight size={18} strokeWidth={2.4} />
              </Link>
              <Link href="/login" className="inline-flex min-h-12 w-full max-w-xs items-center justify-center rounded-xl border-2 border-white/40 px-7 text-lead font-semibold text-white transition hover:border-white hover:bg-white/10 sm:w-auto">
                I have an account
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Same black as the hero, easing into charcoal towards the end of the page. */}
      <div className="flex-1 bg-linear-to-b from-black via-[#141416] via-55% to-[#2a2a2e]">
        <main className="mx-auto grid w-full max-w-6xl items-start gap-10 px-5 pb-16 pt-8 wide:pt-6 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
          <ul className="mx-auto grid w-full max-w-md gap-4 text-left lg:mx-0">
            {FEATURES.map((f) => {
              const G = f.glyph;
              return (
                <li key={f.title} className="flex items-center gap-3.5">
                  <span className="flex h-12 w-12 shrink-0 items-center">
                    <G />
                  </span>
                  <span>
                    <span className="block font-display text-title font-bold">{f.title}</span>
                    <span className="block text-small leading-snug text-white/70">{f.text}</span>
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="relative mx-auto w-full max-w-md lg:mr-0">
            <figure className="rounded-[22px] border border-white/12 bg-linear-to-b from-[#1f1f22] to-[#121214] p-5 shadow-[0_24px_48px_-24px_rgb(0_0_0/0.9)]">
              <figcaption className="mb-4 flex items-center justify-between text-small">
                <span className="font-semibold">Your day at a glance</span>
                <span className="tag bg-white/10 text-white/85">Example</span>
              </figcaption>
              <div className="flex items-center gap-5">
                <ProgressRing value={0.72} size={140} track="rgb(255 255 255 / 0.12)" label="Example: 72% of daily goal">
                  <span className="text-h1 font-bold leading-none tracking-[-0.03em]">72%</span>
                  <span className="mt-1 text-caption text-white/70">of daily goal</span>
                </ProgressRing>
                <ul className="space-y-2.5">
                  {EXAMPLE.map(({ k, v }) => {
                    const s = NUTRIENT_STYLE[k];
                    return (
                      <li key={k} className="flex items-center gap-3">
                        <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
                        <span className="leading-tight">
                          <span className="block text-caption text-white/70">{s.short}</span>
                          <b className="text-ui font-semibold">{v}</b>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="mt-5 rounded-2xl bg-spice/10 p-4 ring-1 ring-spice/25">
                <p className="flex items-center gap-1.5 text-caption font-semibold text-spice">
                  Today&apos;s workout
                </p>
                <p className="mt-1 text-body font-semibold">Full body strength</p>
                <p className="text-small text-white/70">6 exercises · about 25 minutes · beginner friendly</p>
              </div>
            </figure>
          </div>
        </main>

        <footer className="mx-auto max-w-6xl px-5 pb-10">
          <p className="max-w-[72ch] text-caption leading-snug text-white/65">{SAFETY_NOTICE}</p>
          <p className="mt-4 text-small font-medium text-white/80">Designed and developed by Roshan Antony</p>
        </footer>
      </div>
    </div>
  );
}
