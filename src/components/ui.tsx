import {
  Apple,
  Atom,
  Bean,
  BicepsFlexed,
  Bone,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Cookie,
  CookingPot,
  Croissant,
  Droplet,
  Drumstick,
  Egg,
  Fish,
  Flame,
  IceCreamCone,
  Leaf,
  type LucideIcon,
  Nut,
  Package,
  Pizza,
  Salad,
  Soup,
  UtensilsCrossed,
  Wheat,
  Carrot,
} from "lucide-react";
import Image from "next/image";
import { DatePicker } from "./DatePicker";
import Link from "next/link";
import { MenuButton } from "@/components/NavMenu";
import { foodKindPhoto } from "@/lib/catalogue/foodKinds";
import { addDays, formatDay, todayIso } from "@/lib/dates";
import type { Completeness, GapStatus } from "@/lib/engine/gaps";
import { round } from "@/lib/nutrition/calc";
import { MEAL_LABEL, MEAL_TYPES, type MealType, NUTRIENT_META, type NutrientKey } from "@/lib/nutrition/types";

export function fmt(v: number, key?: NutrientKey): string {
  if (key === "energyKcal" || v >= 100) return Math.round(v).toLocaleString("en-IN");
  return String(round(v, 1));
}

/* ------------------------------------------------------------------ */
/* Nutrient identity: one icon and one colour per nutrient, everywhere */
/* ------------------------------------------------------------------ */

/** Colours are CSS custom properties from globals.css, so charts, icons and bars share one source. */
export const NUTRIENT_STYLE: Record<NutrientKey, { icon: LucideIcon; color: string; tint: string; short: string }> = {
  energyKcal: { icon: Flame, color: "var(--kcal)", tint: "var(--kcal-soft)", short: "Calories" },
  proteinG: { icon: BicepsFlexed, color: "var(--protein)", tint: "var(--protein-soft)", short: "Protein" },
  carbsG: { icon: Wheat, color: "var(--carbs)", tint: "var(--carbs-soft)", short: "Carbs" },
  fatG: { icon: Droplet, color: "var(--fat)", tint: "var(--fat-soft)", short: "Fats" },
  fibreG: { icon: Leaf, color: "var(--fibre)", tint: "var(--fibre-soft)", short: "Fibre" },
  ironMg: { icon: Atom, color: "var(--iron)", tint: "var(--iron-soft)", short: "Iron" },
  calciumMg: { icon: Bone, color: "var(--calcium)", tint: "var(--calcium-soft)", short: "Calcium" },
};

export function NutrientIcon({ k, size = 40 }: { k: NutrientKey; size?: number }) {
  const s = NUTRIENT_STYLE[k];
  const I = s.icon;
  return (
    <span className="well" style={{ width: size, height: size, background: s.tint, color: s.color }} aria-hidden>
      <I size={Math.round(size * 0.5)} strokeWidth={2.2} />
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Food thumbnails: a photo of this type of food, else an icon.         */
/* ------------------------------------------------------------------ */

/**
 * Photo for a food, chosen by its name (src/lib/catalogue/foodKinds.ts). Named Indian dishes mostly have their own;
 * similar catalogue foods share one, e.g. every cut of raw beef. All photos are free of credit (CC0 / public domain).
 */
export function foodPhoto(name: string, kind?: string, category?: string): string | undefined {
  // Packaged products and recipes: only when the name itself says what it is, never by food group.
  return foodKindPhoto(name, kind === "product" || kind === "recipe" ? undefined : category);
}

/*
  The market palette: one vivid colour per food group, drawn as the ring around a food photo,
  the dot on a chip and the icon tile when there is no photo. Eight market colours:
  chilli, turmeric, leaf, olive, sky, coconut, guava, curry-leaf teal.
  It lives only here; nutrient colours come from globals.css.
*/
const MARKET = {
  chilli: { color: "#d9381e", tint: "#fde5df" },
  turmeric: { color: "#e09a00", tint: "#fff1cc" },
  leaf: { color: "#2e9e4f", tint: "#e1f4e6" },
  olive: { color: "#5f7a1f", tint: "#eff4dc" },
  sky: { color: "#1f86d6", tint: "#e0effc" },
  coconut: { color: "#9a5a26", tint: "#f6e9dc" },
  guava: { color: "#e04a63", tint: "#fde6e9" },
  teal: { color: "#0f8f83", tint: "#ddf3f0" },
};
const CATEGORY_ICON: Record<string, { icon: LucideIcon; color: string; tint: string }> = {
  breakfast_dish: { icon: CookingPot, ...MARKET.turmeric },
  rice_grain: { icon: Wheat, ...MARKET.coconut },
  bread: { icon: Croissant, ...MARKET.coconut },
  curry: { icon: Soup, ...MARKET.chilli },
  side: { icon: Salad, ...MARKET.leaf },
  dairy_egg: { icon: Egg, ...MARKET.sky },
  beverage: { icon: Coffee, ...MARKET.teal },
  fruit: { icon: Apple, ...MARKET.guava },
  snack: { icon: Cookie, ...MARKET.turmeric },
  ingredient: { icon: Carrot, ...MARKET.chilli },
  vegetable: { icon: Carrot, ...MARKET.leaf },
  legume: { icon: Bean, ...MARKET.turmeric },
  grain_cereal: { icon: Wheat, ...MARKET.coconut },
  meat_poultry: { icon: Drumstick, ...MARKET.chilli },
  seafood: { icon: Fish, ...MARKET.sky },
  nuts_seeds: { icon: Nut, ...MARKET.coconut },
  snack_dessert: { icon: IceCreamCone, ...MARKET.guava },
  fast_food: { icon: Pizza, ...MARKET.chilli },
  mixed_dish: { icon: UtensilsCrossed, ...MARKET.olive },
  soup_sauce: { icon: Soup, ...MARKET.teal },
};

/** The food group's market colour (ring, chip dot). Falls back to olive. */
export function categoryColor(category: string | null | undefined, kind?: string): { color: string; tint: string } {
  if (kind === "product" || kind === "recipe" || !category) return MARKET.olive;
  return CATEGORY_ICON[category] ?? MARKET.olive;
}

export function FoodThumb({
  category,
  kind,
  name,
  size = 52,
  rounded = "rounded-2xl",
  banner = false,
  priority = false,
}: {
  category: string;
  kind?: string;
  name: string;
  size?: number;
  rounded?: string;
  /** Full-width image strip (h-44) instead of a square. */
  banner?: boolean;
  /** Load eagerly (use for the largest image above the fold). */
  priority?: boolean;
}) {
  const photo = foodPhoto(name, kind, category);
  const box = banner ? { className: "relative flex h-44 w-full shrink-0 items-center justify-center overflow-hidden", style: {} } : { className: `relative flex shrink-0 items-center justify-center overflow-hidden ${rounded}`, style: { width: size, height: size } };
  if (photo) {
    // Small thumbs wear their food group's colour as a ring; the photo itself is never tinted.
    const ring = banner ? {} : { border: `${size >= 44 ? 3 : 2}px solid ${categoryColor(category, kind).color}` };
    return (
      <span className={box.className} style={{ ...box.style, ...ring, background: "var(--line)" }}>
        <Image src={photo} alt={banner ? `Photo of ${name}` : ""} fill priority={priority} sizes={banner ? "(min-width: 1024px) 560px, 100vw" : `${size * 2}px`} className="object-cover" />
      </span>
    );
  }
  const brand = { color: "var(--board)", tint: "var(--accent-soft)" };
  const c =
    kind === "product"
      ? { icon: Package, ...brand }
      : kind === "recipe"
        ? { icon: ChefHat, ...brand }
        : (CATEGORY_ICON[category] ?? { icon: Salad, ...brand });
  const I = c.icon;
  return (
    <span className={box.className} style={{ ...box.style, background: c.tint, color: c.color }} aria-hidden>
      <I size={banner ? 72 : Math.round(size * 0.48)} strokeWidth={banner ? 1.4 : 1.9} />
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Page header: back arrow, centred title (phone); left title (desktop) */
/* ------------------------------------------------------------------ */

export function PageHeader({
  title,
  sub,
  back = "/dashboard",
  action,
  children,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  back?: string | null;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="pt-4 md:pt-8">
      <div className={`grid items-center md:flex md:gap-3 ${action ? "grid-cols-[88px_1fr_88px]" : "grid-cols-[44px_1fr_44px]"}`}>
        {back ? (
          <Link href={back} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-accent-soft md:hidden">
            <ChevronLeft size={24} strokeWidth={2.2} />
          </Link>
        ) : (
          <span className="md:hidden" />
        )}
        <h1 className="text-balance text-center text-heading font-semibold leading-tight text-ink md:flex-1 md:text-left md:text-h1 md:font-bold md:tracking-[-0.02em]">
          {title}
        </h1>
        <div className="flex items-center justify-end md:justify-start">
          {action}
          <MenuButton className="text-ink hover:bg-accent-soft md:hidden" />
        </div>
      </div>
      {sub && <p className="mx-auto mt-2 max-w-[62ch] text-center text-ui leading-snug text-muted md:mx-0 md:text-left">{sub}</p>}
      {children && <div className="mt-4">{children}</div>}
    </header>
  );
}

/** Back-compat names used across pages. */
export function PageTitle({ title, sub, back }: { title: string; sub?: React.ReactNode; back?: string | null }) {
  return <PageHeader title={title} sub={sub} back={back} />;
}
export function PageBand(props: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode; aside?: React.ReactNode; back?: string | null }) {
  return <PageHeader title={props.title} sub={props.sub} action={props.aside} back={props.back}>{props.children}</PageHeader>;
}

function longWeekday(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

/** Day switcher pill: ‹ Today · Tue, 15 Dec › */
export function DateSwitcher({ date, basePath, extraQuery = "", marked }: { date: string; basePath: string; extraQuery?: string; marked?: string[] }) {
  const today = todayIso();
  const isToday = date === today;
  const name = isToday ? "Today" : date === addDays(today, -1) ? "Yesterday" : longWeekday(date);
  const href = (d: string) => `${basePath}?date=${d}${extraQuery}`;
  const btn = "flex h-9 w-9 items-center justify-center rounded-full text-accent-deep";
  return (
    <div className="inline-flex items-center gap-1 rounded-full bg-surface p-1 shadow-card">
      <Link href={href(addDays(date, -1))} className={`${btn} hover:bg-accent-soft`} aria-label="Previous day">
        <ChevronLeft size={18} strokeWidth={2.4} />
      </Link>
      <DatePicker
        date={date}
        today={today}
        basePath={basePath}
        extraQuery={extraQuery}
        marked={marked}
        label={
          <>
            <b className="font-semibold text-ink">{name}</b> <span className="text-muted">· {formatDay(date)}</span>
          </>
        }
      />
      {isToday ? (
        <span className={`${btn} opacity-30`} aria-hidden>
          <ChevronRight size={18} strokeWidth={2.4} />
        </span>
      ) : (
        <Link href={href(addDays(date, 1))} className={`${btn} hover:bg-accent-soft`} aria-label="Next day">
          <ChevronRight size={18} strokeWidth={2.4} />
        </Link>
      )}
    </div>
  );
}

/** A page header with a date switcher under the title. */
export function DayBand({ date, basePath, title, extraQuery = "", children }: { date: string; basePath: string; title?: string; extraQuery?: string; children?: React.ReactNode }) {
  return (
    <PageHeader title={title ?? "Today"}>
      <div className="flex justify-center md:justify-start">
        <DateSwitcher date={date} basePath={basePath} extraQuery={extraQuery} />
      </div>
      {children && <div className="mt-4">{children}</div>}
    </PageHeader>
  );
}
export function DateNav({ date, basePath }: { date: string; basePath: string }) {
  return <DateSwitcher date={date} basePath={basePath} />;
}

/* ------------------------------------------------------------------ */
/* Progress ring                                                        */
/* ------------------------------------------------------------------ */

export function ProgressRing({
  value,
  size = 150,
  stroke = 14,
  color = "var(--kcal)",
  track = "var(--kcal-soft)",
  children,
  label,
}: {
  value: number; // 0..1 (clamped)
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: React.ReactNode;
  label: string;
}) {
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" style={{ stroke: track }} strokeWidth={stroke} />
        {v > 0 && (
          <circle
            className="ring-arc"
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={len}
            strokeDashoffset={len * (1 - v)}
            style={{ stroke: color, ["--ring-len" as string]: `${len}` }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Meal slots and completeness                                          */
/* ------------------------------------------------------------------ */

const LEVEL_LABEL: Record<Completeness["level"], string> = {
  none: "Nothing logged yet",
  low: "Low completeness",
  medium: "Medium completeness",
  high: "High completeness",
};
const LEVEL_CLS: Record<Completeness["level"], string> = {
  none: "bg-line text-muted",
  low: "bg-warn-soft text-warn",
  medium: "bg-info-soft text-accent-deep",
  high: "bg-success-soft text-success",
};

export function MealSlots({ logged }: { logged: MealType[]; tone?: "band" | "light" }) {
  return (
    <ul className="grid grid-cols-2 gap-2 xs:grid-cols-4" aria-label="Meals logged">
      {MEAL_TYPES.map((m) => {
        const done = logged.includes(m);
        return (
          <li
            key={m}
            className={`flex min-h-9 items-center justify-center rounded-full px-1 text-caption font-medium ${
              done ? "bg-accent text-accent-ink" : "bg-surface text-muted ring-1 ring-line-strong"
            }`}
          >
            {MEAL_LABEL[m]}
            <span className="sr-only">{done ? " logged" : " not logged"}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function CompletenessStrip({ c }: { c: Completeness; tone?: "band" | "light" }) {
  return (
    <div className="space-y-2.5">
      <MealSlots logged={c.mealsLogged} />
      <p className="text-small leading-snug text-muted">
        <span className={`chip mr-1.5 ${LEVEL_CLS[c.level]}`}>{LEVEL_LABEL[c.level]}</span>
        {c.summary}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Nutrient row: icon well, label, figure, thin coloured progress bar   */
/* ------------------------------------------------------------------ */

export function NutrientLine({
  k,
  logged,
  target,
  partial,
  itemCount,
  low = false,
}: {
  k: NutrientKey;
  logged: number | null;
  target: number | null;
  partial: boolean;
  itemCount: number;
  low?: boolean;
}) {
  const { label, unit } = NUTRIENT_META[k];
  const s = NUTRIENT_STYLE[k];
  const unknown = itemCount > 0 && logged === null;
  const pct = logged !== null && target ? Math.min(100, (logged / target) * 100) : 0;
  return (
    <li className="flex items-center gap-3 py-2.5">
      <NutrientIcon k={k} size={38} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-ui font-medium text-ink">
            {label}
            {low && <span className="tag tag-low ml-2 align-middle">possibly low</span>}
          </span>
          {itemCount === 0 ? (
            <span className="text-small text-muted">Not logged</span>
          ) : unknown ? (
            <span className="text-small font-semibold text-warn">Unknown</span>
          ) : (
            <span className="whitespace-nowrap text-small text-muted">
              <b className="text-body font-semibold text-ink">
                {partial ? "≥ " : ""}
                {fmt(logged as number, k)}
              </b>
              {target ? ` / ${fmt(target, k)}` : ""} {unit}
            </span>
          )}
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
          {!unknown && <div className="h-full rounded-full" style={{ width: `${pct}%`, background: s.color, opacity: partial ? 0.55 : 1 }} />}
        </div>
        {partial && itemCount > 0 && !unknown && <p className="hint">Some items lack {label.toLowerCase()} data, so the true total may be higher.</p>}
        {unknown && <p className="hint">No {label.toLowerCase()} data for the items logged. Unknown is not zero.</p>}
      </div>
    </li>
  );
}
export const NutrientBar = NutrientLine;

export const STATUS_STYLE: Record<GapStatus, { label: string; cls: string }> = {
  below: { label: "Possibly low", cls: "bg-danger-soft text-low" },
  above: { label: "Above expected", cls: "bg-info-soft text-accent-deep" },
  on_track: { label: "On track", cls: "bg-success-soft text-success" },
  unknown: { label: "Unknown", cls: "bg-warn-soft text-warn" },
  insufficient_data: { label: "Not enough data", cls: "bg-line text-muted" },
  no_target: { label: "No target", cls: "bg-line text-muted" },
};

export function EmptyState({ title, children, icon }: { title: string; children?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="card relative overflow-hidden px-5 pb-8 pt-9 text-center">
      {/* Layered backdrop: a warm wash and two soft rings behind the icon. */}
      <span className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#fdf0e6] to-transparent" aria-hidden />
      {icon && (
        <div className="relative mb-4 flex justify-center" aria-hidden>
          <span className="absolute top-1/2 h-28 w-28 -translate-y-1/2 rounded-full border border-dashed border-[#efd2bf]" />
          <span className="absolute top-1/2 h-20 w-20 -translate-y-1/2 rounded-full bg-white shadow-[0_10px_24px_-14px_rgb(28_28_31/0.35)]" />
          <span className="absolute left-[calc(50%+2.6rem)] top-0 h-2.5 w-2.5 rounded-full bg-spice" />
          <span className="absolute right-[calc(50%+2.9rem)] bottom-1 h-2 w-2 rounded-full bg-cta/60" />
          <span className="relative">{icon}</span>
        </div>
      )}
      <p className="relative text-title font-bold text-ink">{title}</p>
      {children && <div className="relative mx-auto mt-1.5 max-w-[42ch] text-ui leading-snug text-muted">{children}</div>}
    </div>
  );
}

export function SourceBadge({ verified, source }: { verified: boolean; source: string }) {
  return (
    <span title={source} className={`tag ${verified ? "bg-success-soft text-success" : "tag-warn"}`}>
      {verified ? "Verified source" : "Estimate"}
    </span>
  );
}

/** Section heading with an optional link on the right ("View Details →"). */
export function SectionHead({ id, children, action }: { id?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 id={id} className="text-title font-semibold text-ink">
        {children}
      </h2>
      {action && <div className="text-small font-semibold text-accent">{action}</div>}
    </div>
  );
}
