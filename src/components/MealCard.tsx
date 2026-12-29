import { Check, ChevronRight, Clock, Cookie, Moon, Plus, Salad, Sun, Sunrise, Utensils, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { ActionButton } from "@/components/ActionButton";
import { FoodThumb } from "@/components/ui";
import type { MealType } from "@/lib/nutrition/types";

/**
 * Dashboard meal card. Four compositions, one per meal, sharing the same behaviour:
 * the whole card opens the meal in Log (stretched link), with its own add/open button and "Repeat yesterday".
 *  - breakfast "sunrise": warm gradient, sun rising in the corner; photos, then calories.
 *  - lunch "fresh": white with leaf shapes; calories first, photos along the bottom (asymmetric).
 *  - dinner "evening": evening-blue card with a crescent moon and stars.
 *  - snack "playful": coral dots; compact row with calories beside a photo cluster.
 */

export interface MealThumb {
  id: string;
  name: string;
  category: string;
  kind?: string;
}

type Skin = {
  icon: LucideIcon;
  plateIcon: LucideIcon;
  dark: boolean;
  bg: string;
  border: string;
  well: { bg: string; fg: string };
  kcal: string;
  button: { bg: string; fg: string };
  pending: { bg: string; fg: string };
  empty: string;
};

const SKIN: Record<MealType, Skin> = {
  breakfast: {
    icon: Sunrise,
    plateIcon: Sun,
    dark: false,
    bg: "linear-gradient(155deg, #fff0c9 0%, #ffe3c4 34%, #fffaf3 70%)",
    border: "#fbdcae",
    well: { bg: "#ffffff", fg: "#c2410c" },
    kcal: "#c2410c",
    button: { bg: "#c2410c", fg: "#ffffff" },
    pending: { bg: "rgb(255 255 255 / 0.75)", fg: "#9a3412" },
    empty: "Had breakfast? Add it in a few taps.",
  },
  lunch: {
    icon: Sun,
    plateIcon: Salad,
    dark: false,
    bg: "linear-gradient(180deg, #ffffff 0%, #f6fbf7 100%)",
    border: "#cfe9d7",
    well: { bg: "#e3f4e8", fg: "#1f7a3d" },
    kcal: "#1f7a3d",
    button: { bg: "#1f7a3d", fg: "#ffffff" },
    pending: { bg: "#e3f4e8", fg: "#1f6b37" },
    empty: "Add lunch to keep today's totals accurate.",
  },
  dinner: {
    icon: Moon,
    plateIcon: Utensils,
    dark: true,
    bg: "linear-gradient(160deg, #123a63 0%, #1b558f 55%, #2f74b5 100%)",
    border: "#123a63",
    well: { bg: "rgb(255 255 255 / 0.14)", fg: "#f6e7c1" },
    kcal: "#ffffff",
    button: { bg: "#ffffff", fg: "#123a63" },
    pending: { bg: "rgb(255 255 255 / 0.14)", fg: "#ffffff" },
    empty: "Track your meal to complete today's food diary.",
  },
  snack: {
    icon: Cookie,
    plateIcon: Cookie,
    dark: false,
    bg: "linear-gradient(170deg, #fff0f3 0%, #ffffff 65%)",
    border: "#f8cfdb",
    well: { bg: "#ffffff", fg: "#c4314b" },
    kcal: "#c4314b",
    button: { bg: "#c4314b", fg: "#ffffff" },
    pending: { bg: "#ffe1ea", fg: "#a8283f" },
    empty: "Tea, fruit or a quick bite? Log it here.",
  },
};

export function MealCard({
  mealType,
  label,
  href,
  isToday,
  itemCount,
  names,
  thumbs,
  kcalText,
  repeat,
}: {
  mealType: MealType;
  label: string;
  href: string;
  isToday: boolean;
  itemCount: number;
  names: string[];
  thumbs: MealThumb[];
  kcalText: string;
  repeat?: () => Promise<{ ok: boolean; error?: string; message?: string } | void>;
}) {
  const s = SKIN[mealType];
  const I = s.icon;
  const logged = itemCount > 0;
  const ink = s.dark ? "text-white" : "text-ink";
  const muted = s.dark ? "text-white/75" : "text-muted";
  const ring = s.dark ? "ring-[#1b558f]" : "ring-white";

  const Photos = ({ size = 48 }: { size?: number }) => (
    <span className="flex min-w-0 items-center -space-x-2.5" aria-hidden>
      {thumbs.slice(0, 3).map((t, i) => (
        <span key={t.id} className={`rounded-full shadow-[0_4px_10px_-4px_rgb(28_28_31/0.4)] ring-[3px] ${ring} ${i === 2 ? "hidden @min-[10.5rem]:block" : ""}`}>
          <FoodThumb category={t.category} kind={t.kind} name={t.name} size={size} rounded="rounded-full" />
        </span>
      ))}
      {itemCount > 3 && (
        <span
          className={`hidden items-center justify-center rounded-full text-small font-bold ring-[3px] @min-[10.5rem]:flex ${ring} ${s.dark ? "bg-white/15 text-white" : "bg-white text-muted"}`}
          style={{ width: size, height: size }}
        >
          +{itemCount - 3}
        </span>
      )}
    </span>
  );

  const Open = () => (
    <Link
      href={href}
      className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-sm transition duration-150 active:scale-95 ${
        s.dark ? "bg-white/15 text-white hover:bg-white/25" : "border border-line bg-white text-ink hover:border-line-strong"
      }`}
      aria-label={`Add or edit ${label.toLowerCase()}`}
    >
      <ChevronRight size={20} strokeWidth={2.4} />
    </Link>
  );

  const Kcal = ({ big = true }: { big?: boolean }) => (
    <p className="flex items-baseline gap-1.5">
      <span
        className={`font-extrabold leading-none tracking-[-0.035em] tabular-nums ${big ? "text-[1.875rem] @min-[12.5rem]:text-[2.25rem]" : "text-[1.625rem] @min-[12.5rem]:text-[1.875rem]"}`}
        style={{ color: s.kcal }}
      >
        {kcalText}
      </span>
      <span className={`text-ui font-medium ${muted}`}>kcal</span>
    </p>
  );

  const Count = () => (
    <p className={`flex items-center gap-1.5 text-small font-medium ${s.dark ? "text-white/80" : "text-ink/75"}`}>
      <Utensils size={14} strokeWidth={2.3} aria-hidden /> {itemCount} {itemCount === 1 ? "item" : "items"}
    </p>
  );

  const Names = ({ className = "" }: { className?: string }) => (
    <p className={`line-clamp-2 text-small leading-snug ${muted} ${className}`} title={names.join(", ")}>
      {names.join(" • ")}
    </p>
  );

  return (
    <li
      className="meal-card @container group relative flex min-w-0 flex-col overflow-hidden rounded-[26px] border p-3.5 pb-4 shadow-[0_1px_2px_rgb(28_28_31/0.05),0_12px_26px_-18px_rgb(28_28_31/0.35)] transition duration-200 ease-out active:translate-y-0 active:scale-[0.985] has-[a.meal-link:focus-visible]:ring-2 has-[a.meal-link:focus-visible]:ring-accent has-[a.meal-link:focus-visible]:ring-offset-2 sm:p-4 sm:pb-5"
      style={{ background: s.bg, borderColor: s.border }}
    >
      <Decor mealType={mealType} />

      {/* Header: icon, name (stretched link), status */}
      <div className="relative flex items-center gap-1.5 @min-[12.5rem]:gap-2">
        <span className="well h-8 w-8 shadow-sm @min-[12.5rem]:h-11 @min-[12.5rem]:w-11" style={{ background: s.well.bg, color: s.well.fg }} aria-hidden>
          <I size={20} strokeWidth={2.3} />
        </span>
        <h3 className={`min-w-0 flex-1 truncate text-small font-bold @min-[10rem]:text-ui @min-[12.5rem]:text-body ${ink}`}>
          <Link
            href={href}
            className="meal-link after:absolute after:inset-0 after:rounded-[26px] focus-visible:outline-none"
            aria-label={`${label}: ${logged ? `${itemCount} ${itemCount === 1 ? "item" : "items"}` : "not logged"}. Open to add or edit.`}
          >
            {label}
          </Link>
        </h3>
        {logged ? (
          <span className={`tag shrink-0 px-1.5 @min-[15rem]:px-2.5 ${s.dark ? "bg-white/15 text-[#b9f5cf]" : "bg-success-soft text-success"}`}>
            <Check size={13} strokeWidth={3} aria-hidden />
            <span className="sr-only @min-[15rem]:not-sr-only">Logged</span>
          </span>
        ) : (
          <span className="tag shrink-0 px-1.5 @min-[15rem]:px-2.5" style={{ background: s.pending.bg, color: s.pending.fg }}>
            <Clock size={13} strokeWidth={2.6} aria-hidden />
            <span className="sr-only @min-[15rem]:not-sr-only">{isToday ? "Pending" : "Not logged"}</span>
          </span>
        )}
      </div>

      {logged ? (
        <div className="relative flex flex-1 flex-col">
          {mealType === "breakfast" && (
            <>
              <div className="mt-3 flex items-center justify-between gap-1.5">
                <Photos />
                <Open />
              </div>
              <div className="mt-3">
                <Kcal />
              </div>
              <div className="mt-1.5">
                <Count />
              </div>
              <Names className="mt-auto border-t border-[#f3d9b8] pt-2.5" />
            </>
          )}

          {mealType === "lunch" && (
            <>
              <div className="mt-3">
                <Kcal />
              </div>
              <div className="mt-1.5">
                <Count />
              </div>
              <Names className="mt-2" />
              <div className="mt-auto flex items-end justify-between gap-1.5 pt-3">
                <Photos size={44} />
                <Open />
              </div>
            </>
          )}

          {mealType === "dinner" && (
            <>
              <div className="mt-3.5">
                <Kcal />
              </div>
              <div className="mt-1.5">
                <Count />
              </div>
              <div className="mt-3 flex items-center justify-between gap-1.5">
                <Photos size={44} />
                <Open />
              </div>
              <Names className="mt-auto border-t border-white/15 pt-2.5" />
            </>
          )}

          {mealType === "snack" && (
            <>
              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <Kcal big={false} />
                  <div className="mt-1">
                    <Count />
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-white p-1 shadow-[0_8px_18px_-10px_rgb(196_49_75/0.6)]" aria-hidden>
                  <FoodThumb category={thumbs[0]?.category ?? ""} kind={thumbs[0]?.kind} name={thumbs[0]?.name ?? ""} size={52} rounded="rounded-full" />
                </span>
              </div>
              <div className="mt-auto flex items-end justify-between gap-2 pt-3">
                <Names className="min-w-0 flex-1" />
                <Open />
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="relative flex flex-1 flex-col items-center text-center">
          <EmptyArt mealType={mealType} icon={s.plateIcon} dark={s.dark} />
          <p className={`mt-1 text-ui font-bold leading-snug ${ink}`}>{isToday ? `Your ${label.toLowerCase()} is waiting!` : `No ${label.toLowerCase()} logged`}</p>
          <p className={`mt-0.5 text-small leading-snug ${muted}`}>{s.empty}</p>
          <div className="mt-auto w-full space-y-1 pt-3">
            <Link
              href={href}
              // Breakfast has the longest label: slightly smaller text and icon keep the space beside it equal to the other meals'.
              className={`relative z-10 flex min-h-11 w-full items-center justify-center rounded-full px-2 font-semibold shadow-[0_8px_16px_-10px_rgb(28_28_31/0.6)] transition duration-150 hover:brightness-110 active:scale-[0.98] ${
                mealType === "breakfast" ? "gap-1 whitespace-nowrap text-[0.75rem] @min-[8.75rem]:text-[0.8125rem] [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0" : "gap-1.5 text-ui"
              }`}
              style={{ background: s.button.bg, color: s.button.fg }}
            >
              <Plus size={18} strokeWidth={2.6} aria-hidden /> Log {label}
            </Link>
            {repeat && (
              <div className="relative z-10">
                <ActionButton
                  action={repeat}
                  className={`btn-ghost min-h-10 w-full px-2 text-caption ${s.dark ? "text-white hover:bg-white/10" : ""}`}
                  pendingLabel="Copying…"
                >
                  Repeat yesterday
                </ActionButton>
              </div>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/** Background decoration, different per meal. Purely visual. */
function Decor({ mealType }: { mealType: MealType }) {
  if (mealType === "breakfast")
    return (
      <span
        className="pointer-events-none absolute -right-12 top-6 h-32 w-32 rounded-full"
        style={{ background: "radial-gradient(circle, #ffc94d 0 26%, rgb(255 201 77 / 0.38) 27% 45%, rgb(255 201 77 / 0.16) 46% 64%, transparent 65%)" }}
        aria-hidden
      />
    );
  if (mealType === "lunch")
    return (
      <span className="pointer-events-none absolute -bottom-10 -right-8 h-32 w-32" aria-hidden>
        <span className="absolute inset-0 rotate-[18deg] rounded-[0_75%_0_75%] bg-[#e2f4e7]" />
        <span className="absolute bottom-10 right-16 h-12 w-12 -rotate-12 rounded-[0_75%_0_75%] bg-[#eef8f1]" />
      </span>
    );
  if (mealType === "dinner")
    return (
      <>
        <span className="deco-stars pointer-events-none absolute inset-0" aria-hidden />
        <span className="pointer-events-none absolute right-3 top-12 h-10 w-10 rounded-full opacity-90 shadow-[inset_-9px_5px_0_0_#f6e7c1] @min-[12.5rem]:right-4" aria-hidden />
      </>
    );
  return (
    <span
      className="deco-dots pointer-events-none absolute -right-4 -top-4 h-28 w-36 text-[#f6bfd0]"
      style={{ maskImage: "radial-gradient(circle at top right, #000 20%, transparent 70%)", WebkitMaskImage: "radial-gradient(circle at top right, #000 20%, transparent 70%)" }}
      aria-hidden
    />
  );
}

/** Empty-meal illustration: a plate with the meal's motif behind it. */
function EmptyArt({ mealType, icon: P, dark }: { mealType: MealType; icon: LucideIcon; dark: boolean }) {
  const motif =
    mealType === "breakfast" ? (
      <span className="absolute bottom-2 h-12 w-24 rounded-t-full bg-[#ffd36b]/55" />
    ) : mealType === "lunch" ? (
      <>
        <span className="absolute left-[calc(50%-3.4rem)] top-3 h-7 w-7 -rotate-12 rounded-[0_75%_0_75%] bg-[#bfe5ca]" />
        <span className="absolute right-[calc(50%-3.3rem)] bottom-3 h-6 w-6 rotate-45 rounded-[0_75%_0_75%] bg-[#d6efdd]" />
      </>
    ) : mealType === "dinner" ? (
      <span className="absolute h-16 w-28 rounded-full bg-white/10" />
    ) : (
      <>
        <span className="absolute left-[calc(50%-3.2rem)] top-4 h-2.5 w-2.5 rounded-full bg-[#f59ab8]" />
        <span className="absolute right-[calc(50%-3.4rem)] top-6 h-2 w-4 rotate-12 rounded-full bg-[#ffc94d]" />
        <span className="absolute bottom-3 left-[calc(50%-2.6rem)] h-2 w-2 rounded-full bg-[#8fd3a5]" />
      </>
    );
  return (
    <div className="relative mt-2 flex h-[76px] w-full items-center justify-center" aria-hidden>
      {motif}
      <span
        className={`relative flex h-14 w-14 items-center justify-center rounded-full shadow-[0_8px_18px_-10px_rgb(28_28_31/0.5)] ${dark ? "bg-white/15 ring-4 ring-white/10" : "bg-white ring-4 ring-white/70"}`}
      >
        <span className={`flex h-9 w-9 items-center justify-center rounded-full ${dark ? "bg-white/10 text-[#f6e7c1]" : "bg-bg text-ink/60"}`}>
          <P size={18} strokeWidth={2.2} />
        </span>
      </span>
    </div>
  );
}
