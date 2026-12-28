"use client";

import {
  Apple,
  ArrowRight,
  Atom,
  BicepsFlexed,
  Camera,
  ChartColumn,
  Droplet,
  Egg,
  ChevronDown,
  Fish,
  GlassWater,
  ImagePlus,
  Leaf,
  Lightbulb,
  type LucideIcon,
  MessageCircleQuestion,
  Milk,
  NotebookPen,
  Nut,
  RotateCcw,
  Send,
  User,
  Utensils,
  Wheat,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { analyzeFoodImage, askAssistant, getAssistantSuggestions } from "@/app/actions/assistant";
import { AquaShell, DropBot } from "@/components/assistant/AquaShell";
import { PhotoCard, photoForUpload, photoSummary, photoThumb } from "@/components/assistant/PhotoEstimate";
import type { AiSuggestion, PhotoAnalysis } from "@/lib/ai/gemini";
import { MAX_PHOTO_BYTES, MAX_PHOTO_MB } from "@/lib/limits";
import { useSaving } from "@/components/saving";

type Message = {
  id: string;
  role: "user" | "model";
  text: string;
  failed?: boolean;
  /** Why it wasn't answered, shown inside the bubble (e.g. which Gemini limit was hit). */
  reason?: string;
  ideas?: AiSuggestion[];
  /** User turn: a small preview of the food photo sent (data URL). */
  image?: string;
  /** Model turn: the photo estimate card; `logged` once added to the log. */
  photo?: { analysis: PhotoAnalysis; thumb?: string; logged?: string };
};

const MORE_QUESTIONS = [
  "What should I eat for my next meal?",
  "How can I add more protein today?",
  "A light Kerala snack idea?",
  "Am I getting enough fibre?",
  "Am I drinking enough water?",
];

const NETWORK_ERROR = "Couldn't reach the server. Check your connection.";
const newId = () => Math.random().toString(36).slice(2, 10);

/* ------------------------------------------------------------------ */
/* Reply formatting: "- Label: detail" bullets become icon rows         */
/* ------------------------------------------------------------------ */

type Block = { type: "p"; text: string } | { type: "list"; items: { label?: string; text: string }[] };

function parseReply(raw: string): Block[] {
  const blocks: Block[] = [];
  for (const line of raw.replace(/\*\*|__/g, "").split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const bullet = t.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      const body = bullet[1];
      const lab = body.match(/^([^:]{2,40}):\s+(.+)$/);
      const item = lab ? { label: lab[1], text: lab[2] } : { text: body };
      const last = blocks[blocks.length - 1];
      if (last?.type === "list") last.items.push(item);
      else blocks.push({ type: "list", items: [item] });
    } else {
      const last = blocks[blocks.length - 1];
      // Consecutive plain lines read as one paragraph.
      if (last?.type === "p" && !/[.!?:]$/.test(last.text)) last.text += ` ${t}`;
      else blocks.push({ type: "p", text: t });
    }
  }
  return blocks;
}

/** Pick a food or nutrient icon for a bullet from its words. Colours match the app's nutrient palette. */
const TOPIC: [RegExp, LucideIcon, string][] = [
  [/protein|dal|paneer|chana|kadala|gram|lentil|sprout/i, BicepsFlexed, "var(--protein)"],
  [/water|hydrat|drink|fluid/i, GlassWater, "var(--water)"],
  [/egg/i, Egg, "var(--carbs)"],
  [/fish|seafood|sardine|prawn/i, Fish, "var(--fat)"],
  [/fibre|fiber|vegetable|veg|greens|salad|thoran|avial/i, Leaf, "var(--fibre)"],
  [/carb|grain|rice|oats|wheat|millet|ragi|puttu|idli|dosa|appam|chapati|roti/i, Wheat, "var(--carbs)"],
  [/fat|nut|seed|ghee|oil|coconut|almond|peanut/i, Nut, "var(--kcal)"],
  [/calcium|milk|curd|yogurt|buttermilk|dairy/i, Milk, "var(--calcium)"],
  [/iron/i, Atom, "var(--iron)"],
  [/fruit|banana|apple|papaya|guava|orange/i, Apple, "#e0407a"],
  [/log|track|record/i, NotebookPen, "var(--aqua-blue)"],
];
function topicIcon(text: string): { Icon: LucideIcon; color: string } {
  const hit = TOPIC.find(([re]) => re.test(text));
  return hit ? { Icon: hit[1], color: hit[2] } : { Icon: Utensils, color: "var(--aqua-blue)" };
}

function IconRow({ label, text, children }: { label?: string; text: string; children?: React.ReactNode }) {
  const { Icon, color } = topicIcon(`${label ?? ""} ${text}`);
  return (
    <li className="flex items-start gap-3">
      <span className="glass mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full" aria-hidden>
        <Icon size={19} strokeWidth={2.2} style={{ color }} />
      </span>
      <div className="min-w-0 flex-1 pt-1.5">
        <p className="text-body leading-snug">
          {label && <b className="font-bold">{label}: </b>}
          {text}
        </p>
        {children}
      </div>
    </li>
  );
}

function Reply({ text }: { text: string }) {
  const blocks = parseReply(text);
  const hasList = blocks.some((b) => b.type === "list");
  return (
    <div className="space-y-3">
      {blocks.map((b, i) =>
        b.type === "list" ? (
          <ul key={i} className="space-y-3">
            {b.items.map((it, j) => (
              <IconRow key={j} label={it.label} text={it.text} />
            ))}
          </ul>
        ) : (
          // A closing question after a list sits below a hairline, as an invitation.
          <p key={i} className={`text-body leading-snug ${hasList && i === blocks.length - 1 && i > 0 && /\?$/.test(b.text) ? "border-t border-[#9fbbe6]/50 pt-3" : ""}`}>
            {b.text}
          </p>
        ),
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bubbles                                                              */
/* ------------------------------------------------------------------ */

function BotBubble({ children, waving = false, label = "Assistant" }: { children: React.ReactNode; waving?: boolean; label?: string }) {
  return (
    <div className="aqua-in flex items-start gap-2.5 pr-2 sm:pr-10">
      <span className="-mt-1">
        <DropBot size={44} waving={waving} />
      </span>
      <div className="glass min-w-0 max-w-[36rem] flex-1 rounded-[26px] rounded-tl-lg px-5 py-4 sm:flex-none">
        <span className="sr-only">{label}: </span>
        {children}
      </div>
    </div>
  );
}

function UserBubble({ m }: { m: Message }) {
  return (
    <div className="aqua-in flex items-center justify-end gap-2.5 pl-10">
      <p
        className={`max-w-[34rem] whitespace-pre-wrap break-words rounded-[26px] rounded-br-lg px-5 py-3.5 text-body leading-snug shadow-[0_16px_28px_-16px_rgb(16_41_79/0.8)] ${
          m.failed ? "bg-[#fde8ec] text-[#a3223c] ring-1 ring-[#e5a3b0]" : "bg-[var(--aqua-navy)] text-white"
        }`}
      >
        <span className="sr-only">You: </span>
        {m.image && (
          // eslint-disable-next-line @next/next/no-img-element -- local data URL preview
          <img src={m.image} alt="Food photo you sent" className="-mx-2 -mt-1.5 mb-2 block max-h-56 w-[calc(100%+1rem)] max-w-64 rounded-[18px] object-cover" />
        )}
        {m.text}
        {m.failed && (
          <span role="alert" className="mt-1.5 block border-t border-[#e5a3b0] pt-1.5 text-caption leading-snug">
            <span className="font-semibold">Not answered</span>
            {m.reason && <span className="mt-0.5 block font-medium">{m.reason}</span>}
          </span>
        )}
      </p>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--aqua-navy)] text-white shadow-[0_8px_16px_-8px_rgb(16_41_79/0.8)]" aria-hidden>
        <User size={20} strokeWidth={2.2} />
      </span>
    </div>
  );
}

function IdeasBubble({ ideas, onAsk, busy }: { ideas: AiSuggestion[]; onAsk: (q: string) => void; busy: boolean }) {
  return (
    <BotBubble>
      <p className="text-body leading-snug">Here are a few ideas for the rest of your day:</p>
      <ul className="mt-3 space-y-3.5">
        {ideas.map((s) => (
          <IconRow key={s.title} label={s.title} text={s.detail}>
            <button
              type="button"
              onClick={() => onAsk(s.ask)}
              disabled={busy}
              className="mt-1 inline-flex min-h-8 items-center gap-1 rounded-full text-small font-semibold text-[var(--aqua-blue)] hover:underline disabled:opacity-50"
            >
              Ask about this <ArrowRight size={14} strokeWidth={2.4} aria-hidden />
            </button>
          </IconRow>
        ))}
      </ul>
      <div className="mt-4 border-t border-[#9fbbe6]/50 pt-3.5 text-center">
        <p className="text-body leading-snug">Ready to add one of these?</p>
        <Link
          href="/log"
          className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-full bg-[var(--aqua-navy)] px-6 text-body font-semibold text-white shadow-[0_14px_24px_-14px_rgb(16_41_79/0.9)] transition hover:bg-[var(--aqua-navy-hover)]"
        >
          <Utensils size={18} strokeWidth={2.3} aria-hidden /> Log food <ArrowRight size={16} strokeWidth={2.4} aria-hidden />
        </Link>
      </div>
    </BotBubble>
  );
}

/* ------------------------------------------------------------------ */
/* Quick actions: one dropdown in the header, beside New chat           */
/* ------------------------------------------------------------------ */

function QuickMenu({
  open,
  setOpen,
  busy,
  questions,
  onCheck,
  onTips,
  onAsk,
}: {
  /** Controlled by the chat, which blurs the conversation while the menu is open. */
  open: boolean;
  setOpen: (v: boolean | ((v: boolean) => boolean)) => void;
  busy: boolean;
  questions: string[];
  onCheck: () => void;
  onTips: () => void;
  onAsk: (q: string) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close on a click outside or Escape (focus back on the button); focus the first item on open.
  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>("[role=menuitem]:not([disabled])")?.focus();
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, setOpen]);

  // Arrow keys move between items.
  function onMenuKey(e: React.KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>("[role=menuitem]:not([disabled])") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
  }

  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  const item =
    "flex min-h-11 w-full touch-manipulation items-center gap-3 rounded-xl px-3 text-left text-ui font-medium text-[var(--aqua-ink)] transition hover:bg-white/80 focus-visible:bg-white/80 active:bg-[#dce8fa] disabled:opacity-50";

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="quick-menu"
        aria-label="Quick actions"
        title="Quick actions"
        className="glass flex h-12 shrink-0 touch-manipulation items-center gap-1 rounded-full pl-3.5 pr-2.5 text-[var(--aqua-ink)] transition hover:bg-white/80 active:bg-white"
      >
        <Lightbulb size={20} strokeWidth={2.2} className="text-[var(--aqua-blue)]" />
        <ChevronDown size={17} strokeWidth={2.4} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          ref={menuRef}
          id="quick-menu"
          role="menu"
          aria-label="Quick actions"
          onKeyDown={onMenuKey}
          className="glass aqua-in no-scrollbar absolute right-0 top-full z-30 mt-2 max-h-[min(70dvh,28rem)] w-[min(19rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-[22px] p-2 !bg-white/90"
        >
          {busy && (
            <p role="status" className="mb-1 rounded-xl bg-[#e3edfb] px-3 py-2 text-small font-medium text-[var(--aqua-muted)]">
              Wait for the current reply to finish, then pick an action.
            </p>
          )}
          <button type="button" role="menuitem" onClick={run(onCheck)} disabled={busy} className={item}>
            <ChartColumn size={19} strokeWidth={2.4} className="shrink-0 text-[var(--aqua-blue)]" aria-hidden /> Check my nutrition
          </button>
          <button type="button" role="menuitem" onClick={run(onTips)} disabled={busy} className={item}>
            <Lightbulb size={19} strokeWidth={2.2} className="shrink-0 text-[#c98a00]" aria-hidden /> Get tips
          </button>
          <Link href="/water" role="menuitem" onClick={() => setOpen(false)} className={item}>
            <Droplet size={19} strokeWidth={2.2} className="shrink-0 fill-[var(--water)]/70 text-[var(--water)]" aria-hidden /> Track water
          </Link>

          <p className="mt-1.5 border-t border-[#9fbbe6]/50 px-3 pb-1 pt-2.5 text-caption font-semibold uppercase tracking-[0.06em] text-[var(--aqua-muted)]" role="presentation">
            Ask a question
          </p>
          {questions.map((q) => (
            <button key={q} type="button" role="menuitem" onClick={run(() => onAsk(q))} disabled={busy} className={`${item} text-small`}>
              <MessageCircleQuestion size={18} strokeWidth={2.1} className="shrink-0 text-[var(--aqua-blue)]" aria-hidden />
              <span className="min-w-0 flex-1 leading-snug">{q}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Chat                                                                 */
/* ------------------------------------------------------------------ */

/**
 * The Vital Assistant: Gemini chat plus contextual ideas, in the water-glass theme.
 * The conversation lives in this tab (sessionStorage) and is sent with each message,
 * so the server keeps no chat history.
 */
export function AssistantChat({ storageKey, firstName }: { storageKey: string; firstName: string | null }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, startSend] = useSaving();
  const [loadingIdeas, startIdeas] = useSaving();
  const [readingPhoto, startPhoto] = useSaving();
  const [restored, setRestored] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const busy = sending || loadingIdeas || readingPhoto;

  // Restore this tab's conversation once, then keep it saved. (State, not a ref: the save effect
  // must not run with the empty initial list and wipe the stored chat before it is restored.)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      const saved = raw ? (JSON.parse(raw) as unknown) : null;
      if (Array.isArray(saved)) setMessages(saved.filter((m): m is Message => typeof m?.text === "string" && (m.role === "user" || m.role === "model")));
    } catch {
      /* ignore a corrupt or blocked store */
    }
    setRestored(true);
  }, [storageKey]);
  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-60)));
    } catch {
      /* storage full or blocked: the chat still works for this visit */
    }
  }, [messages, storageKey, restored]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setError(null);
    setDraft("");
    const history = messages.filter((m) => !m.failed).map(({ role, text }) => ({ role, text }));
    const userMsg: Message = { id: newId(), role: "user", text: message };
    setMessages((prev) => [...prev, userMsg]);
    const fail = (msg: string) => {
      setMessages((prev) => prev.map((m) => (m.id === userMsg.id ? { ...m, failed: true, reason: msg } : m)));
    };
    startSend(async () => {
      try {
        const r = await askAssistant({ message, history });
        if (r.ok) setMessages((prev) => [...prev, { id: newId(), role: "model", text: r.reply }]);
        else fail(r.error);
      } catch {
        fail(NETWORK_ERROR);
      }
      inputRef.current?.focus();
    });
  }

  /** A food photo from the camera or gallery: preview in the chat, Gemini estimate as a card. */
  function sendPhoto(file: File | undefined) {
    if (!file || busy) return;
    if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|hei[cf])$/i.test(file.name)) {
      setError("That file isn't a photo. Choose a JPEG, PNG, WebP or HEIC image.");
      return;
    }
    setError(null);
    startPhoto(async () => {
      const [upload, thumb] = await Promise.all([photoForUpload(file), photoThumb(file)]);
      if (upload.size > MAX_PHOTO_BYTES) {
        setError(`That photo is too large. Please use one under ${MAX_PHOTO_MB} MB.`);
        return;
      }
      const userMsg: Message = { id: newId(), role: "user", text: "Food photo", image: thumb };
      setMessages((prev) => [...prev, userMsg]);
      const fail = (msg: string) => {
        setMessages((prev) => prev.map((m) => (m.id === userMsg.id ? { ...m, failed: true, reason: msg } : m)));
      };
      try {
        const fd = new FormData();
        fd.append("photo", upload, upload instanceof File ? upload.name : "photo.jpg");
        const r = await analyzeFoodImage(fd);
        if (!r.ok) return fail(r.error);
        const a = r.analysis;
        setMessages((prev) => [
          ...prev,
          a.recognized
            ? { id: newId(), role: "model", text: photoSummary(a), photo: { analysis: a, thumb } }
            : {
                id: newId(),
                role: "model",
                text: `I couldn't clearly identify food in that photo.${a.note ? ` ${a.note}` : ""}\n- Light: use daylight or a bright room, without flash glare.\n- Angle: shoot from above with the whole plate in the frame.\n- Focus: hold steady and tap the food to focus.\nYou can also type what you ate, or use Log food.`,
              },
        ]);
      } catch {
        fail(NETWORK_ERROR);
      }
    });
  }

  function loadIdeas() {
    if (busy) return;
    setError(null);
    startIdeas(async () => {
      try {
        const r = await getAssistantSuggestions();
        if (r.ok) {
          // Stored as a model turn too, so follow-up questions have the ideas in context.
          const text = `Ideas for today:\n${r.suggestions.map((s) => `- ${s.title}: ${s.detail}`).join("\n")}`;
          setMessages((prev) => [...prev, { id: newId(), role: "model", text, ideas: r.suggestions }]);
        } else setError(r.error);
      } catch {
        setError(NETWORK_ERROR);
      }
    });
  }

  const latestIdeas = [...messages].reverse().find((m) => m.ideas?.length)?.ideas ?? [];
  const moreQuestions = [...new Set([...latestIdeas.map((s) => s.ask), ...MORE_QUESTIONS])].slice(0, 8);
  const blurred = "pointer-events-none select-none blur-[6px] opacity-70 transition-[filter,opacity] duration-200 motion-reduce:transition-none";
  const unblurred = "transition-[filter,opacity] duration-200 motion-reduce:transition-none";

  const newChat = (
    <button
      type="button"
      onClick={() => {
        setMessages([]);
        setError(null);
      }}
      disabled={busy || messages.length === 0}
      aria-label="Start a new chat"
      title="New chat"
      className="glass flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[var(--aqua-ink)] transition hover:bg-white/80 disabled:opacity-40"
    >
      <RotateCcw size={21} strokeWidth={2.2} />
    </button>
  );

  return (
    <AquaShell
      action={
        <div className="flex shrink-0 items-center gap-2">
          <QuickMenu open={menuOpen} setOpen={setMenuOpen} busy={busy} questions={moreQuestions} onCheck={() => send("How is my nutrition looking today?")} onTips={loadIdeas} onAsk={send} />
          {newChat}
        </div>
      }
    >
      {/* ---------- Conversation ---------- */}
      {/* While the quick-actions menu is open, the chat behind it blurs and ignores taps (a tap closes the menu). */}
      <div
        ref={listRef}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        aria-hidden={menuOpen || undefined}
        className={`${menuOpen ? blurred : unblurred} no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-4 [mask-image:linear-gradient(to_bottom,transparent_0,#000_28px,#000_calc(100%-16px),transparent_100%)] sm:px-6`}
      >
        <div className="mx-auto flex max-w-3xl flex-col xl:max-w-4xl gap-6">
          <BotBubble waving>
            <p className="text-lead font-bold">Hello{firstName ? ` ${firstName}` : ""}! 👋</p>
            <p className="mt-0.5 text-body leading-snug">I&apos;m your Vital assistant. How can I help you today?</p>
          </BotBubble>

          {messages.map((m) =>
            m.role === "user" ? (
              <UserBubble key={m.id} m={m} />
            ) : m.ideas?.length ? (
              <IdeasBubble key={m.id} ideas={m.ideas} onAsk={send} busy={busy} />
            ) : m.photo ? (
              <BotBubble key={m.id} label="Food photo estimate">
                <PhotoCard
                  analysis={m.photo.analysis}
                  thumb={m.photo.thumb}
                  logged={m.photo.logged}
                  onLogged={(msg) => setMessages((prev) => prev.map((x) => (x.id === m.id && x.photo ? { ...x, photo: { ...x.photo, logged: msg } } : x)))}
                />
              </BotBubble>
            ) : (
              <BotBubble key={m.id}>
                <Reply text={m.text} />
              </BotBubble>
            ),
          )}

          {busy && (
            <div className="flex items-start gap-2.5" role="status">
              <span className="-mt-1">
                <DropBot size={44} />
              </span>
              <span className="glass inline-flex items-center gap-1.5 rounded-[22px] rounded-tl-lg px-5 py-4">
                <span className="sr-only">{loadingIdeas ? "Reading your day" : readingPhoto ? "Looking at your photo" : "The assistant is typing"}</span>
                {readingPhoto && <span className="mr-1.5 text-small font-medium text-[var(--aqua-muted)]" aria-hidden>Looking at your photo</span>}
                {[0, 1, 2].map((i) => (
                  <span key={i} className="aqua-dot h-2 w-2 rounded-full bg-[var(--aqua-blue)]" style={{ animationDelay: `${i * 160}ms` }} aria-hidden />
                ))}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ---------- Quick actions + input ---------- */}
      <div aria-hidden={menuOpen || undefined} className={`${menuOpen ? blurred : unblurred} mx-auto w-full max-w-3xl space-y-3 xl:max-w-4xl px-4 pb-4 pt-1 sm:px-6`}>
        {error && (
          <p role="alert" className="glass rounded-2xl px-4 py-2.5 text-small font-medium text-[#a3223c]">
            {error}
          </p>
        )}

        {/* Food photo inputs. Camera: opens the rear camera on phones (a file picker on desktop). Gallery: existing photos. */}
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            sendPhoto(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*"
          className="hidden"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            sendPhoto(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <form
          className="glass flex items-end gap-1 rounded-full py-2 pl-2 pr-2 transition focus-within:ring-2 focus-within:ring-[var(--aqua-navy)]/35 sm:gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
        >
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            disabled={busy}
            aria-label="Take a food photo"
            title="Take a food photo"
            className="flex h-12 w-11 shrink-0 items-center justify-center rounded-full text-[var(--aqua-navy)] transition hover:bg-white/70 disabled:opacity-50 sm:w-12"
          >
            <Camera size={22} strokeWidth={2.1} />
          </button>
          <button
            type="button"
            onClick={() => galleryRef.current?.click()}
            disabled={busy}
            aria-label="Upload a food photo from the gallery"
            title="Upload a food photo"
            className="-ml-1 flex h-12 w-11 shrink-0 items-center justify-center rounded-full text-[var(--aqua-navy)] transition hover:bg-white/70 disabled:opacity-50 sm:ml-0 sm:w-12"
          >
            <ImagePlus size={22} strokeWidth={2.1} />
          </button>
          <label htmlFor="assistant-input" className="sr-only">
            Message the assistant
          </label>
          <textarea
            ref={inputRef}
            id="assistant-input"
            rows={1}
            value={draft}
            maxLength={1000}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(draft);
              }
            }}
            placeholder="Ask anything…"
            className="aqua-input max-h-32 min-h-12 flex-1 resize-none bg-transparent py-3 text-lead text-[var(--aqua-ink)] caret-[var(--aqua-navy)] placeholder:text-[var(--aqua-muted)] focus:outline-none [field-sizing:content]"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            aria-label="Send"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--aqua-navy)] text-white shadow-[0_10px_18px_-10px_rgb(16_41_79/0.9)] transition hover:bg-[var(--aqua-navy-hover)] disabled:opacity-60"
          >
            <Send size={20} strokeWidth={2.2} className="-ml-0.5" />
          </button>
        </form>
        <p className="text-center text-caption text-[var(--aqua-muted)]">AI answers can be wrong. Not medical advice.</p>
      </div>
    </AquaShell>
  );
}
