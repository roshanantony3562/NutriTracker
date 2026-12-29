"use client";

import { Check, ChefHat, LoaderCircle, Mic, PackagePlus, Plus, Search, Bot, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { aiFoodSearch, type AiFoodItem } from "@/app/actions/assistant";
import { addLogItem } from "@/app/actions/meals";
import { MealItemRow } from "@/components/MealItemRow";
import { FoodThumb, fmt } from "@/components/ui";
import { highlightParts } from "@/lib/catalogue/highlight";
import { BROWSE_GROUPS, categoryLabel } from "@/lib/catalogue/taxonomy";
import { newClientKey } from "@/lib/clientKey";
import { MEAL_THEME } from "@/lib/mealTheme";
import { MEAL_LABEL, MEAL_TYPES, type MealType } from "@/lib/nutrition/types";
import { ServingPicker } from "./ServingPicker";

interface SearchResult {
  id: string;
  name: string;
  localNames: string[];
  category: string;
  kind: string;
  region: string | null;
  verified: boolean;
  mine: boolean;
  sourceTag: "Yours" | "Verified source" | "Estimate";
  defaultServing: { id: string; label: string; grams: number } | null;
  per100: { energyKcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null; unit: string } | null;
}

interface SearchPage {
  results: SearchResult[];
  hasMore: boolean;
  didYouMean: string[];
  highlight: string[];
}

/** Food text with the letters that matched the search picked out. */
function Matched({ text, terms }: { text: string; terms: string[] }) {
  return highlightParts(text, terms).map((p, i) =>
    p.hit ? (
      <mark key={i} className="rounded-[3px] bg-accent-soft text-accent-deep">
        {p.text}
      </mark>
    ) : (
      p.text
    ),
  );
}

/** Two regional names for the result line, the ones that matched the search first. */
function shownLocalNames(names: string[], terms: string[]): string {
  const hit = (n: string) => highlightParts(n, terms).some((p) => p.hit);
  return [...names.filter(hit), ...names.filter((n) => !hit(n))].slice(0, 2).join(" · ");
}

interface Phrase {
  phrase: string;
  quantity: number;
  quantityStated: boolean;
  amount: { value: number; unit: "g" | "ml" } | null;
  matches: { id: string; name: string; confidence: number }[];
}

export interface TrayItem {
  id: string;
  foodId: string | null;
  foodName: string;
  /** For the thumbnail; "" when the food was removed from the catalogue. */
  category: string;
  kind?: string;
  servingLabel: string;
  servingQty: number;
  grams: number;
  /** "g" or "ml". */
  unit?: string;
  energyKcal: number | null;
  proteinG: number | null;
  estimated: boolean;
  source: string;
}

export interface MealTray {
  items: TrayItem[];
  totals: { energyKcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null };
  /** Some items have no energy value, so the total is a lower bound. */
  partial: boolean;
}

type Tab = "search" | "describe";

/** Gemini in the search bar: hidden when the server has no key; asks for consent before first use. */
export type AiSearchMode = "off" | "needs-consent" | "on";

export function LogFood({
  date,
  initialMeal,
  recent,
  trays,
  dayKcal,
  initialFoodId,
  ai = "off",
}: {
  date: string;
  initialMeal: MealType;
  recent: { id: string; name: string; category: string; kind?: string }[];
  trays: Record<MealType, MealTray>;
  dayKcal: { eaten: number | null; target: number | null };
  initialFoodId?: string;
  ai?: AiSearchMode;
}) {
  const [meal, setMeal] = useState<MealType>(initialMeal);
  const [tab, setTab] = useState<Tab>("search");
  const [selected, setSelected] = useState<{ id: string; qty: number; grams?: number } | null>(initialFoodId ? { id: initialFoodId, qty: 1 } : null);
  const [toast, setToast] = useState<string | null>(null);

  // The toast clears itself so a later add is announced again.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const added = (msg: string) => {
    setSelected(null);
    setToast(msg);
  };

  const tray = trays[meal];
  const left = dayKcal.eaten !== null && dayKcal.target ? Math.round(dayKcal.target - dayKcal.eaten) : null;

  return (
    <div className="space-y-5">
      {/* Meal slot */}
      <div role="radiogroup" aria-label="Meal" className="grid grid-cols-2 gap-2 xs:grid-cols-4">
        {MEAL_TYPES.map((m) => {
          const n = trays[m].items.length;
          return (
            <button key={m} type="button" role="radio" aria-checked={meal === m} onClick={() => setMeal(m)} className={`pick relative px-1 ${meal === m ? "pick-on" : ""}`} style={meal === m ? { background: MEAL_THEME[m].solid, ["--tw-ring-color" as string]: MEAL_THEME[m].solid } : undefined}>
              {MEAL_LABEL[m]}
              {n > 0 && (
                <span className={`ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-micro font-semibold ${meal === m ? "bg-surface/25" : "bg-accent-soft text-accent-deep"}`}>
                  {n}
                  <span className="sr-only"> items</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* lg: finding food on the left, this meal beside it and always in view. */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] lg:items-start xl:gap-6">
      <div className="space-y-5 lg:sticky lg:top-3 lg:col-start-2 lg:row-start-1 lg:-m-3 lg:max-h-[calc(100dvh-1.5rem)] lg:overflow-y-auto lg:p-3">
      {/* This meal: everything added so far, with combined totals */}
      <section aria-labelledby="tray-h" className="card overflow-hidden">
        {/* Header in the meal's own colours (dinner is the night version). */}
        <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-1 overflow-hidden px-4 py-3.5 sm:px-5" style={{ background: MEAL_THEME[meal].wash }}>
          <span className={`pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full ${meal === "dinner" ? "bg-white/10" : "bg-white/50"}`} aria-hidden />
          <h2 id="tray-h" className={`relative flex items-center gap-2.5 text-title font-bold ${meal === "dinner" ? "text-white" : "text-ink"}`}>
            <span className="well h-9 w-9 bg-white shadow-sm" style={{ color: MEAL_THEME[meal].solid }} aria-hidden>
              {(() => {
                const MI = MEAL_THEME[meal].icon;
                return <MI size={18} strokeWidth={2.3} />;
              })()}
            </span>
            <span>
              Your {MEAL_LABEL[meal].toLowerCase()}
              <span className={`block text-small font-medium ${meal === "dinner" ? "text-white/80" : "text-muted"}`}>
                {tray.items.length === 0 ? "nothing added yet" : `${tray.items.length} ${tray.items.length === 1 ? "item" : "items"}`}
              </span>
            </span>
          </h2>
          {left !== null && (
            <span className={`relative rounded-full px-3 py-1 text-small font-semibold ${meal === "dinner" ? "bg-white/15 text-white" : left < 0 ? "bg-white text-kcal" : "bg-white/80 text-ink"}`}>
              Day: {Math.abs(left).toLocaleString("en-IN")} kcal {left < 0 ? "over" : "left"}
            </span>
          )}
        </div>
        <div className="px-4 pb-4 sm:px-5 sm:pb-5">

        {tray.items.length > 0 ? (
          <>
            <ul className="mt-3 grid grid-cols-4 gap-2 text-center" aria-label={`${MEAL_LABEL[meal]} totals`}>
              {(
                [
                  ["energyKcal", "kcal", "bg-kcal-soft"],
                  ["proteinG", "protein", "bg-protein-soft"],
                  ["carbsG", "carbs", "bg-carbs-soft"],
                  ["fatG", "fat", "bg-fat-soft"],
                ] as const
              ).map(([k, label, bg]) => {
                const v = tray.totals[k];
                return (
                  <li key={k} className={`rounded-2xl px-1 py-2 ${bg}`}>
                    <b className="block text-lead font-semibold leading-tight text-ink">
                      {v === null ? "?" : `${k === "energyKcal" && tray.partial ? "≥" : ""}${fmt(v, k)}${k === "energyKcal" ? "" : " g"}`}
                    </b>
                    <span className="text-micro text-muted">{label}</span>
                  </li>
                );
              })}
            </ul>
            <ul className="mt-2 divide-y divide-line">
              {tray.items.map((it) => (
                <MealItemRow key={it.id} item={it} date={date} meal={meal} />
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-caption text-muted">Add more <span className="lg:hidden">below</span><span className="hidden lg:inline">on the left</span>. Each food is saved as you add it.</p>
              <Link href={`/dashboard?date=${date}`} className="btn-secondary min-h-10 px-4 text-small">
                <Check size={16} strokeWidth={2.6} /> Done
              </Link>
            </div>
          </>
        ) : (
          <p className="mt-3 text-small text-muted">Search <span className="lg:hidden">below</span><span className="hidden lg:inline">on the left</span> and add every food you had, one after another: rice, curry, a side, a drink. They all go into this meal.</p>
        )}
        </div>
      </section>

      {toast && (
        <div role="status" aria-live="polite" className="flex items-center gap-2 rounded-xl bg-success-soft px-4 py-3 text-small font-semibold text-success">
          <Check size={17} strokeWidth={2.6} /> {toast}
        </div>
      )}
      </div>

      <div className="space-y-5 lg:col-start-1 lg:row-start-1">
      <div className="flex gap-1 rounded-full bg-accent-soft p-1" role="tablist" aria-label="How to find food">
        {(
          [
            ["search", "Search & browse"],
            ["describe", "Describe or speak"],
          ] as [Tab, string][]
        ).map(([t, l]) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => {
              setTab(t);
              setSelected(null);
            }}
            className={`flex-1 rounded-full px-3 py-2 text-ui font-semibold transition ${tab === t ? "bg-surface text-accent-deep shadow-sm" : "text-muted hover:text-ink"}`}
          >
            {l}
          </button>
        ))}
      </div>

      {selected && <ServingPicker foodId={selected.id} initialQty={selected.qty} initialGrams={selected.grams} date={date} mealType={meal} onDone={added} onCancel={() => setSelected(null)} />}
      {/* Search stays mounted while the picker is open, so the query and results survive each add. */}
      <div hidden={Boolean(selected) || tab !== "search"}>
        <FoodSearch date={date} meal={meal} ai={ai} onPick={(id, qty = 1) => setSelected({ id, qty })} onQuickAdded={(m) => setToast(m)} recent={recent} />
      </div>
      {!selected && tab === "describe" && <Describe onPick={(id, qty, grams) => setSelected({ id, qty, grams })} />}

      <div className="grid gap-2 sm:grid-cols-2">
        <Link href={`/recipes/new?meal=${meal}&date=${date}`} className="btn-secondary">
          <ChefHat size={18} strokeWidth={2.2} /> Build a recipe
        </Link>
        <Link href={`/foods/new?meal=${meal}&date=${date}`} className="btn-secondary">
          <PackagePlus size={18} strokeWidth={2.2} /> Enter a food manually
        </Link>
      </div>
      </div>
      </div>
    </div>
  );
}

function FoodSearch({
  date,
  meal,
  ai,
  onPick,
  onQuickAdded,
  recent,
}: {
  date: string;
  meal: MealType;
  ai: AiSearchMode;
  onPick: (id: string, qty?: number) => void;
  onQuickAdded: (msg: string) => void;
  recent: { id: string; name: string; category: string; kind?: string }[];
}) {
  const [q, setQ] = useState("");
  // Gemini results for the text as it was when "Ask AI" was pressed; cleared when the text changes.
  const [aiItems, setAiItems] = useState<AiFoodItem[] | null>(null);
  const [aiState, setAiState] = useState<"idle" | "loading" | "consent" | string>("idle");
  const aiAsked = useRef("");

  async function askAi() {
    const text = q.trim();
    if (ai === "off" || text.length < 2 || aiState === "loading") return;
    if (ai === "needs-consent") {
      setAiState("consent");
      return;
    }
    aiAsked.current = text;
    setAiState("loading");
    setAiItems(null);
    const res = await aiFoodSearch(text).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
    if (aiAsked.current !== text) return; // the text changed while Gemini was thinking
    if (res.ok) {
      setAiItems(res.items);
      setAiState("idle");
    } else {
      setAiState(res.error);
    }
  }
  const [group, setGroup] = useState<string>("");
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [didYouMean, setDidYouMean] = useState<string[]>([]);
  const [highlight, setHighlight] = useState<string[]>([]);
  /** First pages already fetched, so deleting a letter or switching back asks nothing again. */
  const pages = useRef(new Map<string, SearchPage>());
  /** The search on screen now, so a slow "Show more" for an earlier search is dropped. */
  const current = useRef("");
  const [state, setState] = useState<"idle" | "loading" | "more" | "error">("idle");
  const [adding, setAdding] = useState<Record<string, "pending" | "done" | string>>({});

  const url = (offset: number) => `/api/foods/search?q=${encodeURIComponent(q.trim())}&group=${encodeURIComponent(group)}&offset=${offset}`;

  useEffect(() => {
    current.current = url(0);
    // Nothing typed and no group picked: show no list (just recent foods), not the whole catalogue.
    if (!q.trim() && !group) {
      setResults(null);
      setHasMore(false);
      setDidYouMean([]);
      setHighlight([]);
      setState("idle");
      return;
    }
    const show = (page: SearchPage) => {
      setResults(page.results);
      setHasMore(page.hasMore);
      setDidYouMean(page.didYouMean);
      setHighlight(page.highlight);
      setState("idle");
    };
    const known = pages.current.get(url(0));
    if (known) {
      show(known);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setState("loading");
      try {
        const res = await fetch(url(0), { signal: ctrl.signal });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as SearchPage;
        if (pages.current.size >= 40) pages.current.clear();
        pages.current.set(url(0), data);
        show(data);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setState("error");
      }
    }, 220);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- url() reads q and group
  }, [q, group]);

  async function loadMore() {
    if (!results) return;
    const asked = url(0);
    setState("more");
    try {
      const res = await fetch(url(results.length));
      if (!res.ok) throw new Error();
      const data = (await res.json()) as SearchPage;
      if (current.current !== asked) return;
      setHighlight((h) => [...new Set([...h, ...data.highlight])]);
      setResults([...results, ...data.results.filter((r) => !results.some((x) => x.id === r.id))]);
      setHasMore(data.hasMore);
      setState("idle");
    } catch {
      if (current.current === asked) setState("error");
    }
  }

  async function quickAdd(r: SearchResult) {
    if (!r.defaultServing || adding[r.id] === "pending") return;
    setAdding((a) => ({ ...a, [r.id]: "pending" }));
    const res = await addLogItem({ date, mealType: meal, foodId: r.id, servingId: r.defaultServing.id, quantity: 1, clientKey: newClientKey() }).catch(() => ({
      ok: false as const,
      error: "Couldn't reach the server. Try again.",
    }));
    if (res.ok) {
      setAdding((a) => ({ ...a, [r.id]: "done" }));
      onQuickAdded(`${r.name} (${r.defaultServing.label}) added to ${MEAL_LABEL[meal].toLowerCase()}`);
      setTimeout(() => setAdding((a) => ({ ...a, [r.id]: "" })), 1800);
    } else {
      setAdding((a) => ({ ...a, [r.id]: res.error }));
    }
  }

  const groupLabel = BROWSE_GROUPS.find((g) => g.key === group)?.label;

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="food-q" className="sr-only">
          Search foods
        </label>
        <div className="relative">
          <Search size={19} strokeWidth={2.2} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            id="food-q"
            type="search"
            autoComplete="off"
            enterKeyHint={ai === "off" ? "search" : "go"}
            placeholder={ai === "off" ? "Search 12,000+ foods: puttu, sushi, paneer…" : "Search foods, or type a meal: 2 dosa and chutney…"}
            className={`input rounded-full pl-11 shadow-card ${ai === "off" ? "" : "pr-[6.75rem]"}`}
            style={{ borderColor: "transparent" }}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              if (aiItems || aiState !== "idle") {
                aiAsked.current = "";
                setAiItems(null);
                setAiState("idle");
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && ai !== "off" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                askAi();
              }
            }}
          />
          {ai !== "off" && (
            <button
              type="button"
              onClick={askAi}
              disabled={q.trim().length < 2 || aiState === "loading"}
              title="Gemini splits what you typed into foods and finds them in the catalogue"
              className="ai-search-btn absolute right-1.5 top-1/2 flex h-9 -translate-y-1/2 items-center gap-1.5 rounded-full px-3.5 text-small font-semibold text-white transition disabled:opacity-50"
            >
              {aiState === "loading" ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : <Bot size={16} strokeWidth={2.3} aria-hidden />}
              Ask AI
            </button>
          )}
        </div>
        <p className="hint px-1">
          {ai === "off"
            ? "Matches dish names, regional names (Malayalam / Hindi), cuisines and food groups."
            : "Search by dish or regional name, or type a whole meal and tap Ask AI (or press Enter) to have Gemini split it into foods."}
        </p>
      </div>

      {/* ---------- Gemini results ---------- */}
      {aiState === "consent" && (
        <div role="alert" className="ai-panel space-y-2 rounded-[22px] p-4 text-small">
          <p className="font-semibold text-[#0f2547]">Turn on AI processing to use Ask AI.</p>
          <p className="text-[#3b5781]">
            Ask AI sends only the text you typed to Google Gemini. Switch it on in{" "}
            <Link href="/settings/privacy" className="font-semibold text-[#245fcc] underline">
              Privacy &amp; data
            </Link>
            . Normal search keeps working without it.
          </p>
        </div>
      )}
      {aiState === "loading" && (
        <p role="status" className="ai-panel flex items-center gap-2 rounded-[22px] px-4 py-3 text-small font-medium text-[#3b5781]">
          <Bot size={16} strokeWidth={2.3} className="animate-pulse text-[#245fcc]" aria-hidden /> Gemini is reading “{aiAsked.current}”…
        </p>
      )}
      {aiState !== "idle" && aiState !== "loading" && aiState !== "consent" && (
        <p role="alert" className="note">
          {aiState}
        </p>
      )}
      {aiItems && (
        <section aria-labelledby="ai-h" className="ai-panel space-y-3 rounded-[22px] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 id="ai-h" className="flex items-center gap-2 text-ui font-bold text-[#0f2547]">
              <Bot size={17} strokeWidth={2.3} className="text-[#245fcc]" aria-hidden />
              {aiItems.length === 0 ? "Gemini found no foods in that" : `Gemini found ${aiItems.length} ${aiItems.length === 1 ? "food" : "foods"}`}
            </h3>
            <button
              type="button"
              onClick={() => {
                setAiItems(null);
                aiAsked.current = "";
              }}
              aria-label="Close AI results"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#3b5781] hover:bg-white/70"
            >
              <X size={17} strokeWidth={2.3} />
            </button>
          </div>
          {aiItems.length === 0 && <p className="text-small text-[#3b5781]">Try naming the dishes, for example “2 idli, sambar and a chaya”.</p>}
          <ol className="space-y-3">
            {aiItems.map((it, i) => (
              <li key={i} className="rounded-2xl bg-white/75 p-3">
                <p className="text-ui font-semibold text-[#0f2547]">
                  {it.quantity !== 1 || it.portion ? `${it.quantity}${it.portion ? ` ${it.portion}` : " ×"} ` : ""}
                  {it.name}
                </p>
                {it.matches.length === 0 ? (
                  <p className="mt-1 text-caption text-[#3b5781]">
                    Not in the catalogue.{" "}
                    <Link href={`/foods/new?meal=${meal}&date=${date}`} className="font-semibold text-[#245fcc] underline">
                      Enter it manually
                    </Link>
                  </p>
                ) : (
                  <div className="mt-2 flex flex-col gap-1.5">
                    {it.matches.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onPick(m.id, it.quantity)}
                        className="flex items-center gap-3 rounded-xl px-2 py-1.5 text-left transition hover:bg-[#e3edfb]"
                      >
                        <FoodThumb category={m.category} kind={m.kind} name={m.name} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-1 text-small font-semibold text-ink">{m.name}</span>
                          {m.serving && <span className="block truncate text-micro text-muted">{m.serving}</span>}
                        </span>
                        <Plus size={18} strokeWidth={2.4} className="shrink-0 text-[#245fcc]" aria-hidden />
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>
          {aiItems.length > 0 && (
            <p className="text-caption text-[#3b5781]">
              Tap the right match to set the portion; the amount Gemini read is filled in. Nutrients come from the Vital catalogue, not the AI.
            </p>
          )}
        </section>
      )}

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0" role="group" aria-label="Browse by cuisine or food group">
        <button type="button" aria-pressed={group === ""} onClick={() => setGroup("")} className="pick min-h-9 shrink-0 px-3.5 text-small">
          All
        </button>
        {BROWSE_GROUPS.map((g) => (
          <button key={g.key} type="button" aria-pressed={group === g.key} onClick={() => setGroup(group === g.key ? "" : g.key)} className="pick min-h-9 shrink-0 px-3.5 text-small">
            {g.label}
          </button>
        ))}
      </div>

      {!q && !group && recent.length > 0 && (
        <div>
          <p className="label">Recently logged</p>
          <div className="flex flex-wrap gap-2">
            {recent.map((r) => (
              <button key={r.id} type="button" className="pick min-h-9 gap-2 pl-1 pr-3.5 text-small" onClick={() => onPick(r.id)}>
                <FoodThumb category={r.category} kind={r.kind} name={r.name} size={28} rounded="rounded-full" />
                {r.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {state === "error" && <p className="note">Search failed. Check your connection and try again.</p>}
      {state === "loading" && !results && <p className="text-sm text-muted">Searching…</p>}
      {results && results.length === 0 && state !== "loading" && (
        <div className="card p-5 text-sm text-muted">
          No match for “{q}”{groupLabel ? ` in ${groupLabel}` : ""}. Try a shorter word or a regional name, or{" "}
          <Link href={`/foods/new?meal=${meal}&date=${date}`} className="font-semibold text-accent underline">
            enter the food manually
          </Link>
          .
        </div>
      )}
      {results && results.length > 0 && (
        <>
          {!q && <p className="label">{groupLabel ?? "Popular in the catalogue"}</p>}
          {didYouMean.length > 0 && (
            <p role="status" className="px-1 text-small text-muted">
              Did you mean{" "}
              {didYouMean.map((s, i) => (
                <span key={s}>
                  {i > 0 && " or "}
                  <button type="button" onClick={() => setQ(s)} className="py-1 font-semibold text-accent-deep underline underline-offset-2">
                    {s}
                  </button>
                </span>
              ))}
              ? Showing the closest matches.
            </p>
          )}
          <ul className={`card divide-y divide-line px-2 transition-opacity 2xl:grid 2xl:grid-cols-2 2xl:gap-x-4 2xl:divide-y-0 ${state === "loading" ? "opacity-60" : ""}`}>
            {results.map((r) => {
              const p = r.per100;
              const facts = p
                ? [
                    p.energyKcal !== null ? `${Math.round(p.energyKcal)} kcal` : "kcal unknown",
                    p.proteinG !== null ? `P ${Math.round(p.proteinG * 10) / 10}` : null,
                    p.carbsG !== null ? `C ${Math.round(p.carbsG)}` : null,
                    p.fatG !== null ? `F ${Math.round(p.fatG * 10) / 10}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") + ` /100 ${p.unit}`
                : "No nutrient data";
              const st = adding[r.id];
              return (
                <li key={r.id} className="flex items-center gap-2 py-1">
                  <button type="button" onClick={() => onPick(r.id)} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-accent-soft/60">
                    <FoodThumb category={r.category} kind={r.kind} name={r.name} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-ui font-semibold leading-snug text-ink">
                        <Matched text={r.name} terms={highlight} />
                      </span>
                      <span className="block truncate text-caption text-muted">{facts}</span>
                      <span className="block truncate text-micro text-muted/90">
                        {categoryLabel(r.category)} ·{" "}
                        {r.localNames.length > 0 && (
                          <>
                            <Matched text={shownLocalNames(r.localNames, highlight)} terms={highlight} /> ·{" "}
                          </>
                        )}
                        {r.sourceTag}
                      </span>
                      {st && st !== "pending" && st !== "done" && (
                        <span role="alert" className="block text-micro text-danger">
                          {st}
                        </span>
                      )}
                    </span>
                  </button>
                  {r.defaultServing && (
                    <button
                      type="button"
                      onClick={() => quickAdd(r)}
                      disabled={st === "pending"}
                      aria-label={st === "done" ? `${r.name} added` : `Quick add 1 × ${r.defaultServing.label} of ${r.name} to ${MEAL_LABEL[meal]}`}
                      title={`Add 1 × ${r.defaultServing.label}`}
                      className={`mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${st === "done" ? "bg-success text-accent-ink" : "bg-accent text-accent-ink hover:bg-accent-deep"}`}
                    >
                      {st === "pending" ? <LoaderCircle size={18} className="animate-spin" /> : st === "done" ? <Check size={18} strokeWidth={2.8} /> : <Plus size={19} strokeWidth={2.6} />}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="hint px-1">Tap a food to choose the portion, or + to add one default serving straight to {MEAL_LABEL[meal].toLowerCase()}.</p>
          {hasMore && (
            <button type="button" className="btn-secondary w-full" onClick={loadMore} disabled={state === "more"}>
              {state === "more" ? "Loading…" : "Show more results"}
            </button>
          )}
        </>
      )}
    </div>
  );
}

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

function Describe({ onPick }: { onPick: (id: string, qty: number, grams?: number) => void }) {
  const [text, setText] = useState("");
  const [phrases, setPhrases] = useState<Phrase[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRec | null>(null);
  const [voiceSupported, setVoiceSupported] = useState(false);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    setVoiceSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);

  function startVoice() {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => setText((t) => (t ? t + ", " : "") + e.results[0][0].transcript);
    rec.onerror = () => setError("Voice input failed. You can type instead.");
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function parse() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/parse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      if (!res.ok) throw new Error();
      setPhrases(((await res.json()) as { phrases: Phrase[] }).phrases);
    } catch {
      setError("Couldn't process the description. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card space-y-4 p-5">
      <div>
        <label htmlFor="describe" className="label">
          Describe what you ate
        </label>
        <textarea
          id="describe"
          rows={3}
          className="input"
          placeholder="e.g. 2 idli, sambar and a cup of chaya"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
        />
        <p className="hint">We suggest possible catalogue matches. You confirm each food and portion before anything is saved.</p>
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn-primary flex-1" onClick={parse} disabled={busy || !text.trim()}>
          {busy ? "Matching…" : "Find matches"}
        </button>
        {voiceSupported && (
          <button type="button" className="btn-secondary" onClick={() => (listening ? recRef.current?.stop() : startVoice())} aria-pressed={listening}>
            <Mic size={18} strokeWidth={2.2} />
            {listening ? "Stop listening" : "Speak"}
          </button>
        )}
      </div>
      {!voiceSupported && <p className="hint">Voice input isn&apos;t supported in this browser. Typing works everywhere.</p>}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {phrases && (
        <ul className="divide-y divide-line">
          {phrases.map((p, i) => (
            <li key={i} className="py-3">
              <p className="text-sm">
                “{p.phrase}”{" "}
                <span className="text-xs text-muted">
                  {p.amount ? `· ${p.amount.value} ${p.amount.unit}` : p.quantityStated ? `· quantity ${p.quantity} (check the serving size)` : "· no usable quantity, using 1"}
                </span>
              </p>
              {p.matches.length === 0 ? (
                <p className="mt-1 text-xs text-warn">No confident match. Try the Search tab.</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {p.matches.map((m) => (
                    <button key={m.id} type="button" className="pick min-h-9 px-3.5 text-small" onClick={() => onPick(m.id, p.quantity, p.amount?.value)}>
                      {m.name} <span className="ml-1 opacity-70">({Math.round(m.confidence * 100)}%)</span>
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="hint">Picked foods open the portion picker and are added to the selected meal. You can add several, one after another.</p>
    </div>
  );
}
