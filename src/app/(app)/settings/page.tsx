import { BellRing, ChevronRight, Droplets, HeartPulse, KeyRound, LogOut, type LucideIcon, Salad, Scale, Shield, ShieldAlert, ShieldCheck, Target, UserRound } from "lucide-react";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { MenuButton } from "@/components/NavMenu";
import { AvatarUploader } from "@/components/AvatarUploader";
import { requireUser } from "@/lib/auth";
import { avatarUrl } from "@/lib/avatar";
import { BASIS_LABEL, getTargets } from "@/lib/data";
import { WEIGHT_GOAL_LABEL, isWeightGoal } from "@/lib/nutrition/personal";
import { prisma } from "@/lib/db";
import { parseList } from "@/lib/json";
import { SAFETY_NOTICE } from "@/lib/nutrition/reference";
import { DIET_LABEL, isDiet } from "@/lib/nutrition/types";

const WELLNESS_LABEL: Record<string, string> = {
  balanced: "Balanced eating",
  more_protein: "More protein",
  more_fibre: "More fibre",
  energy_awareness: "Energy awareness",
};

export default async function SettingsPage() {
  const user = await requireUser();
  const [reminders, targets, profile, photo] = await Promise.all([
    prisma.reminder.findMany({ where: { userId: user.id } }),
    getTargets(user.id),
    prisma.bodyProfile.findUnique({ where: { userId: user.id }, select: { goalWeightKg: true, weightGoal: true } }),
    avatarUrl(user.id),
  ]);
  const name = user.name?.trim() || user.email.split("@")[0];
  const initials = name
    .replace(/\([^)]*\)/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  const diet = isDiet(user.dietPattern) ? DIET_LABEL[user.dietPattern] : user.dietPattern;
  const allergies = parseList(user.allergies);
  const dislikes = parseList(user.dislikes);
  const on = reminders.filter((r) => r.enabled && !r.paused).length;
  const kcal = targets.targets.energyKcal ? Math.round(targets.targets.energyKcal).toLocaleString("en-IN") : "—";

  const cards: { href: string; title: string; value: string; icon: LucideIcon; tint: string }[] = [
    { href: "/settings/personal", title: "Personal info", value: `${name}${user.weightFeatures ? " · weight features on" : ""}`, icon: UserRound, tint: "bg-accent-soft text-accent" },
    {
      href: profile ? "/body" : "/body?setup=1",
      title: "Body & weight",
      value: profile && user.weightKg ? `${user.weightKg} kg → goal ${profile.goalWeightKg} kg · ${isWeightGoal(profile.weightGoal) ? WEIGHT_GOAL_LABEL[profile.weightGoal] : ""}` : "Not set up · personalise your targets",
      icon: Scale,
      tint: "bg-spice-soft text-spice-ink",
    },
    {
      href: "/goals",
      title: "Nutrition goals",
      value: `${kcal} kcal · ${BASIS_LABEL[targets.basis]}`,
      icon: Target,
      tint: "bg-kcal-soft text-kcal",
    },
    { href: "/settings/food", title: "Food preferences", value: `${diet} · ${WELLNESS_LABEL[user.wellnessGoal] ?? user.wellnessGoal}`, icon: Salad, tint: "bg-protein-soft text-protein" },
    {
      href: "/settings/restrictions",
      title: "Restrictions & allergies",
      value: allergies.length || dislikes.length ? [allergies.length ? `Allergies: ${allergies.join(", ")}` : null, dislikes.length ? `Avoid: ${dislikes.join(", ")}` : null].filter(Boolean).join(" · ") : "None declared",
      icon: ShieldAlert,
      tint: "bg-danger-soft text-danger",
    },
    { href: "/settings/water", title: "Water preferences", value: `Goal ${(targets.waterMl / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} L a day`, icon: Droplets, tint: "bg-water-soft text-water" },
    { href: "/settings/notifications", title: "Notifications & reminders", value: on ? `${on} reminder${on === 1 ? "" : "s"} on` : reminders.length ? "All off" : "None set", icon: BellRing, tint: "bg-carbs-soft text-carbs" },
    { href: "/settings/privacy", title: "Privacy & data", value: `Export, delete logs · AI consent ${user.aiConsent ? "on" : "off"}`, icon: ShieldCheck, tint: "bg-success-soft text-success" },
    { href: "/settings/security", title: "Account security", value: "Password, sign out, delete account", icon: KeyRound, tint: "bg-calcium-soft text-calcium" },
  ];

  return (
    <div className="space-y-6 pt-6 md:pt-8">
      <h1 className="sr-only">Profile and settings</h1>

      {/* lg: who you are and Log out on the left, every setting beside them; both sides end level. */}
      <div className="space-y-6 lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:grid-rows-[1fr_auto] lg:gap-x-6 lg:gap-y-3 lg:space-y-0">
      {/* ---------- Profile overview ---------- */}
      <section className="rise card relative overflow-hidden lg:flex lg:flex-col">
        <MenuButton className="on-black absolute right-3 top-3 z-10 bg-black/50 text-white md:hidden" />
        <div className="relative aspect-[8/3] max-h-60 w-full overflow-hidden bg-spice-soft lg:aspect-auto lg:max-h-none lg:min-h-30 lg:flex-1" aria-hidden>
          {/* One drawing per shape: on phones the menu button covers a corner, on laptops the card is nearly square. */}
          <picture>
            <source media="(min-width: 96rem)" srcSet="/brand/profile-banner.webp" />
            <source media="(min-width: 64rem)" srcSet="/brand/profile-banner-tall.webp" />
            <source media="(min-width: 48rem)" srcSet="/brand/profile-banner.webp" />
            <img src="/brand/profile-banner-phone.webp" alt="" className="absolute inset-0 h-full w-full object-cover" />
          </picture>
        </div>
        <div className="relative -mt-12 flex flex-col items-center px-5 pb-5 text-center">
          <AvatarUploader src={photo} initials={initials} name={name} />
          <p className="mt-1 text-heading font-semibold leading-tight text-ink">{name}</p>
          <p className="text-small text-muted">{user.email}</p>
          <ul className="mt-4 flex flex-wrap justify-center gap-2">
            <li className="chip bg-protein-soft text-protein">
              <Salad size={14} strokeWidth={2.4} aria-hidden /> {diet}
            </li>
            <li className="chip bg-kcal-soft text-kcal">
              <HeartPulse size={14} strokeWidth={2.4} aria-hidden /> {kcal} kcal / day
            </li>
            <li className="chip bg-water-soft text-water-ink">
              <Droplets size={14} strokeWidth={2.4} aria-hidden /> {(targets.waterMl / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} L water
            </li>
          </ul>
        </div>
      </section>

      {/* ---------- Settings cards ---------- */}
      <nav aria-label="Settings" className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <ul className="grid gap-3 sm:grid-cols-2 lg:h-full lg:auto-rows-fr lg:max-2xl:[&>li:last-child:nth-child(odd)]:col-span-2 2xl:grid-cols-3 2xl:[&>li:last-child:nth-child(3n+1)]:col-span-3">
          {cards.map((c, i) => {
            const I = c.icon;
            return (
              <li key={c.href} className="rise" style={{ ["--i" as string]: i + 1 }}>
                <Link href={c.href} className="card tap relative flex h-full items-center gap-3.5 overflow-hidden p-4">
                  <span className={`pointer-events-none absolute -right-7 -top-7 h-16 w-16 rounded-full opacity-60 ${c.tint}`} aria-hidden />
                  <span className={`well h-11 w-11 shrink-0 ${c.tint}`}>
                    <I size={21} strokeWidth={2.1} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-ui font-semibold text-ink">{c.title}</span>
                    <span className="line-clamp-2 text-small leading-snug text-muted">{c.value}</span>
                  </span>
                  <ChevronRight size={18} strokeWidth={2.2} className="shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            );
          })}
          {user.role === "admin" && (
            <li>
              <Link href="/admin" className="card flex h-full items-center gap-3.5 p-4">
                <span className="well h-11 w-11 shrink-0 bg-accent text-accent-ink">
                  <Shield size={21} strokeWidth={2.1} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-ui font-semibold text-ink">Admin dashboard</span>
                  <span className="text-small text-muted">Catalogue and food reports</span>
                </span>
                <ChevronRight size={18} strokeWidth={2.2} className="shrink-0 text-muted" aria-hidden />
              </Link>
            </li>
          )}
        </ul>
      </nav>

      <form action={logout} className="lg:col-start-1 lg:row-start-2">
        <button className="cursor-pointer btn-danger w-full sm:w-auto lg:w-full">
          <LogOut size={18} strokeWidth={2.2} /> Log out
        </button>
      </form>
      </div>

      <p className="text-caption leading-snug text-muted">{SAFETY_NOTICE}</p>
    </div>
  );
}
