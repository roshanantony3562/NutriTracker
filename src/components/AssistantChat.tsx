"use client";

import {
  Apple,
  ArrowRight,
  Atom,
  BicepsFlexed,
  ChartColumn,
  Droplet,
  Egg,
  Ellipsis,
  Fish,
  GlassWater,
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
import { useEffect, useRef, useState, useTransition } from "react";
import { askAssistant, getAssistantSuggestions } from "@/app/actions/assistant";
import { AquaShell, DropBot } from "@/components/assistant/AquaShell";
import type { AiSuggestion } from "@/lib/ai/gemini";

type Message = { id: string; role: "user" | "model"; text: string; failed?: boolean; ideas?: AiSuggestion[] };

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
        {m.text}
        {m.failed && <span className="mt-1 block text-caption font-semibold">Not answered</span>}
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
        <p className="text-body leading-snug">Want options ranked from your log?</p>
        <Link
          href="/radar"
          className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-full bg-[var(--aqua-navy)] px-6 text-body font-semibold text-white shadow-[0_14px_24px_-14px_rgb(16_41_79/0.9)] transition hover:bg-[var(--aqua-navy-hover)]"
        >
          <Utensils size={18} strokeWidth={2.3} aria-hidden /> Show meal ideas <ArrowRight size={16} strokeWidth={2.4} aria-hidden />
        </Link>
      </div>
    </BotBubble>
  );
}

/* ------------------------------------------------------------------ */
/* Chat                                                                 */
/* ------------------------------------------------------------------ */

/**
 * The NutriTrack Assistant: Gemini chat plus contextual ideas, in the water-glass theme.
 * The conversation lives in this tab (sessionStorage) and is sent with each message,
 * so the server keeps no chat history.
 */
export function AssistantChat({ storageKey, firstName }: { storageKey: string; firstName: string | null }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [sending, startSend] = useTransition();
  const [loadingIdeas, startIdeas] = useTransition();
  const [restored, setRestored] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const busy = sending || loadingIdeas;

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
    setShowMore(false);
    const history = messages.filter((m) => !m.failed).map(({ role, text }) => ({ role, text }));
    const userMsg: Message = { id: newId(), role: "user", text: message };
    setMessages((prev) => [...prev, userMsg]);
    const fail = (msg: string) => {
      setMessages((prev) => prev.map((m) => (m.id === userMsg.id ? { ...m, failed: true } : m)));
      setError(msg);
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

  function loadIdeas() {
    if (busy) return;
    setError(null);
    setShowMore(false);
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
  const chip = "glass inline-flex min-h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-ui font-medium text-[var(--aqua-ink)] transition hover:bg-white/80 disabled:opacity-50";
  // Phones: all four quick actions in one row, icon over label. Wider: pills with the icon beside the label.
  const action =
    "glass flex h-full min-h-14 w-full flex-col items-center justify-center gap-1 rounded-[20px] px-1.5 py-2 text-center text-caption font-semibold leading-tight text-[var(--aqua-ink)] transition hover:bg-white/80 disabled:opacity-50 sm:min-h-12 sm:w-auto sm:flex-row sm:gap-2 sm:whitespace-nowrap sm:rounded-full sm:px-4 sm:text-ui sm:font-medium";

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
    <AquaShell action={newChat}>
      {/* ---------- Conversation ---------- */}
      <div ref={listRef} role="log" aria-live="polite" aria-label="Conversation" className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-4 [mask-image:linear-gradient(to_bottom,transparent_0,#000_28px,#000_calc(100%-16px),transparent_100%)] sm:px-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          <BotBubble waving>
            <p className="text-lead font-bold">Hello{firstName ? ` ${firstName}` : ""}! 👋</p>
            <p className="mt-0.5 text-body leading-snug">I&apos;m your NutriTrack assistant. How can I help you today?</p>
          </BotBubble>

          {messages.map((m) =>
            m.role === "user" ? (
              <UserBubble key={m.id} m={m} />
            ) : m.ideas?.length ? (
              <IdeasBubble key={m.id} ideas={m.ideas} onAsk={send} busy={busy} />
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
                <span className="sr-only">{loadingIdeas ? "Reading your day" : "The assistant is typing"}</span>
                {[0, 1, 2].map((i) => (
                  <span key={i} className="aqua-dot h-2 w-2 rounded-full bg-[var(--aqua-blue)]" style={{ animationDelay: `${i * 160}ms` }} aria-hidden />
                ))}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ---------- Quick actions + input ---------- */}
      <div className="mx-auto w-full max-w-3xl space-y-3 px-4 pb-4 pt-1 sm:px-6">
        {error && (
          <p role="alert" className="glass rounded-2xl px-4 py-2.5 text-small font-medium text-[#a3223c]">
            {error}
          </p>
        )}

        {showMore && (
          <ul id="more-questions" className="aqua-in no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1" aria-label="More questions">
            {moreQuestions.map((q) => (
              <li key={q} className="shrink-0">
                <button type="button" onClick={() => send(q)} disabled={busy} className={`${chip} min-h-10 whitespace-nowrap text-small`}>
                  {q}
                </button>
              </li>
            ))}
          </ul>
        )}

        <ul className="grid grid-cols-4 gap-2 py-1 sm:flex sm:flex-wrap sm:gap-2.5" aria-label="Quick actions">
          <li>
            <button type="button" onClick={() => send("How is my nutrition looking today?")} disabled={busy} className={action}>
              <ChartColumn size={20} strokeWidth={2.4} className="shrink-0 text-[var(--aqua-blue)]" aria-hidden /> Check my nutrition
            </button>
          </li>
          <li>
            <button type="button" onClick={loadIdeas} disabled={busy} className={action}>
              <Lightbulb size={20} strokeWidth={2.2} className="shrink-0" aria-hidden /> Get tips
            </button>
          </li>
          <li>
            <Link href="/water" className={action}>
              <Droplet size={20} strokeWidth={2.2} className="shrink-0 fill-[var(--water)]/70 text-[var(--water)]" aria-hidden /> Track water
            </Link>
          </li>
          <li>
            <button type="button" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore} aria-controls="more-questions" className={action}>
              <Ellipsis size={20} strokeWidth={2.4} className="shrink-0" aria-hidden /> More
            </button>
          </li>
        </ul>

        <form
          className="glass flex items-end gap-2 rounded-full py-2 pl-5 pr-2 transition focus-within:ring-2 focus-within:ring-[var(--aqua-navy)]/35"
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
        >
          <MessageCircleQuestion size={22} strokeWidth={2} className="mb-3 shrink-0 text-[var(--aqua-navy)]" aria-hidden />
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
            className="max-h-32 min-h-12 flex-1 resize-none bg-transparent py-3 text-lead text-[var(--aqua-ink)] caret-[var(--aqua-navy)] placeholder:text-[var(--aqua-muted)] focus:outline-none [field-sizing:content]"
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
