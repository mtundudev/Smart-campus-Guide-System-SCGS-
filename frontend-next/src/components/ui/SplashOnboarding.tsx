"use client";

import Link from "next/link";
import { IconSparkle } from "@/lib/icons";

export default function SplashOnboarding() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-between overflow-hidden bg-[#0B2545] px-6 py-10 text-white">
      {/* Subtle radial glow matching mockup */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_22%,rgba(29,111,216,0.28),transparent_58%)]"
      />

      {/* Top crest & brand */}
      <div className="relative z-10 flex w-full max-w-md flex-col items-center pt-4 text-center">
        <div className="mb-5 grid h-20 w-20 place-items-center rounded-full border-2 border-amber-400/70 bg-white/10 shadow-float backdrop-blur-sm">
          <svg viewBox="0 0 64 64" width="52" height="52" fill="none" aria-hidden="true">
            <path d="M32 6 52 14v17c0 13-8.5 22.8-20 27C20.5 53.8 12 44 12 31V14L32 6Z" fill="#0F3562" stroke="#F59E0B" strokeWidth="2.5" />
            <path d="M22 25h20M32 18v22" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="32" cy="25" r="5" fill="#F59E0B" />
            <path d="M20 39c4-3 8-3 12 0 4-3 8-3 12 0" stroke="#93C5FD" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </div>

        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-amber-300/90">
          Mbeya University of Science and Technology
        </p>
        <h1 className="mt-3 font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
          SMART MUST
          <span className="block text-white/95">CAMPUS LOCATION</span>
        </h1>
        <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-300">
          Chunguza na Ufikie Maeneo ya Chuo kwa Urahisi — majengo, maabara, ofisi na msaada wa AI.
        </p>
      </div>

      {/* Isometric campus illustration (Screen 1 hero) */}
      <div className="relative z-10 my-6 flex w-full max-w-sm items-center justify-center">
        <svg viewBox="0 0 360 220" className="h-auto w-full drop-shadow-2xl" aria-hidden="true">
          {/* Isometric base diamond */}
          <polygon points="180,26 330,110 180,196 30,110" fill="#E2E8F0" stroke="#CBD5E1" strokeWidth="3" />
          {/* Campus grass & paths */}
          <polygon points="180,38 310,110 180,184 50,110" fill="#F1F5F9" />
          <polygon points="180,68 258,110 180,154 102,110" fill="#BBF7D0" opacity="0.65" />
          {/* Roads */}
          <path d="M90 144 270 76M110 70 250 150" stroke="#FFFFFF" strokeWidth="14" strokeLinecap="round" />
          <path d="M90 144 270 76M110 70 250 150" stroke="#93C5FD" strokeWidth="3" strokeDasharray="6 6" opacity="0.7" />
          {/* Isometric Building Left */}
          <polygon points="94,108 134,86 164,103 124,125" fill="#CBD5E1" />
          <polygon points="94,108 124,125 124,148 94,131" fill="#94A3B8" />
          <polygon points="124,125 164,103 164,126 124,148" fill="#64748B" />
          {/* Isometric Building Right */}
          <polygon points="200,98 242,75 274,93 232,116" fill="#FFFFFF" />
          <polygon points="200,98 232,116 232,140 200,122" fill="#CBD5E1" />
          <polygon points="232,116 274,93 274,117 232,140" fill="#94A3B8" />
          {/* Isometric Building Bottom */}
          <polygon points="154,134 190,114 218,130 182,150" fill="#DBEAFE" />
          <polygon points="154,134 182,150 182,170 154,154" fill="#93C5FD" />
          <polygon points="182,150 218,130 218,150 182,170" fill="#3B82F6" />
          {/* Isometric Building Top */}
          <polygon points="154,66 184,49 212,65 182,82" fill="#F8FAFC" />
          <polygon points="154,66 182,82 182,99 154,83" fill="#CBD5E1" />
          <polygon points="182,82 212,65 212,82 182,99" fill="#64748B" />
          {/* Glowing blue navigation route */}
          <path d="M118 148 L158 124 L184 106 L184 88" fill="none" stroke="#1D6FD8" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          {/* Floating amber pin */}
          <g transform="translate(184, 52)">
            <ellipse cx="0" cy="40" rx="14" ry="7" fill="#F59E0B" opacity="0.28" />
            <path d="M0 36c0 0-20-16.5-20-28a20 20 0 1 1 40 0c0 11.5-20 28-20 28Z" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="3.5" />
            <circle cx="0" cy="8" r="7.5" fill="#FFFFFF" />
            <circle cx="0" cy="8" r="3.5" fill="#0B2545" />
          </g>
        </svg>
      </div>

      {/* Bottom Actions */}
      <div className="relative z-10 flex w-full max-w-sm flex-col items-center gap-3 pb-2">
        <Link
          href="/map"
          className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#F59E0B] px-6 text-base font-bold text-[#0B2545] shadow-float transition hover:brightness-105 active:scale-[0.99]"
        >
          <span>Anza Sasa / Get Started</span>
        </Link>

        <div className="flex w-full items-center justify-center gap-5 pt-1 text-sm">
          <Link href="/map" className="font-semibold text-white/90 transition hover:text-amber-300">
            Karibu MUST
          </Link>
          <span className="h-3.5 w-px bg-white/25" aria-hidden="true" />
          <Link href="/login" className="font-medium text-slate-300 transition hover:text-white">
            Ingia (Login)
          </Link>
        </div>

        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] text-slate-300">
          <IconSparkle size={12} className="text-amber-300" />
          Inaendeshwa na Gemini AI + Voice Search
        </p>
      </div>
    </main>
  );
}
