import { ChevronLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { LogoMark } from "@/components/Wordmark";

/** Centred card on the warm ground (with a sadya photo on wide screens), used by sign-in, sign-up and not-found. */
export function AuthShell({ title, sub, back = "/", children }: { title: string; sub?: string; back?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg px-4 py-6 sm:py-12 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:items-start lg:gap-12 lg:px-10 xl:px-16">
      {/* A real Kerala meal beside the form on wide screens. */}
      <div className="relative hidden h-[calc(100dvh-6rem)] max-h-[44rem] overflow-hidden rounded-[22px] lg:col-start-1 lg:block" aria-hidden>
        <Image src="/food/sadya.jpg" alt="" fill sizes="55vw" className="object-cover" priority />
      </div>
      <div className="mx-auto w-full max-w-md lg:col-start-2">
        <div className="flex items-center justify-between">
          <Link href={back} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink shadow-card hover:text-accent">
            <ChevronLeft size={22} strokeWidth={2.2} />
          </Link>
          <Link href="/" aria-label="NutriTrack home" className="inline-flex items-center gap-2">
            <LogoMark size={32} />
            <span className="font-display text-title font-extrabold tracking-[-0.03em] text-accent-night">NutriTrack</span>
          </Link>
        </div>
        <div className="card mt-6 p-6 sm:p-8">
          <h1 className="text-h1 font-bold leading-tight tracking-[-0.02em] text-ink">{title}</h1>
          {sub && <p className="mt-1 text-body text-muted">{sub}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
