import { ChevronLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { LogoMark } from "@/components/Wordmark";

/** Sign-in, sign-up and not-found: a smoked-glass card over a gym photo under a black shade. */
export function AuthShell({ title, sub, back = "/", children }: { title: string; sub?: string; back?: string; children: React.ReactNode }) {
  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-black px-4 py-6 sm:py-12 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:content-center lg:items-center lg:gap-12 lg:px-10 xl:px-[max(4rem,calc((100vw-90rem)/2))]">
      <div className="absolute inset-0 -z-10" aria-hidden>
        <Image src="/brand/login-gym.jpg" alt="" fill priority unoptimized className="object-cover object-[48%_50%]" />
        <div className="absolute inset-0 bg-linear-to-b from-black/70 via-black/45 to-black/75 lg:bg-linear-to-r lg:from-black/35 lg:via-black/45 lg:to-black/80" />
      </div>
      <div className="mx-auto w-full max-w-md lg:col-start-2">
        <div className="on-black flex items-center justify-between">
          <Link href={back} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur hover:bg-black/70">
            <ChevronLeft size={22} strokeWidth={2.2} />
          </Link>
          <Link href="/" aria-label="Vital home" className="inline-flex items-center gap-2">
            <LogoMark size={32} />
            <span className="font-display text-title font-extrabold tracking-[0.04em] text-white">VITAL</span>
          </Link>
        </div>
        <div className="card card-night mt-6 p-6 sm:p-8">
          <h1 className="text-h1 font-bold leading-tight tracking-[-0.02em] text-ink">{title}</h1>
          {sub && <p className="mt-1 text-body text-muted">{sub}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
