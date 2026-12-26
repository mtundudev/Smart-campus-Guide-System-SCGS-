import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { ThemeSwitcher } from "@/components/layout/ThemeSwitcher";

function BrandMark() {
  return (
    <svg viewBox="0 0 48 56" className="h-12 w-12 shrink-0 lg:h-[52px] lg:w-[52px]" aria-hidden="true">
      <defs>
        <linearGradient id="auth-brand-pin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5ce1f7" />
          <stop offset="100%" stopColor="#12a8e8" />
        </linearGradient>
      </defs>
      <path
        d="M24 2.5C12.4 2.5 3 11.9 3 23.5c0 12.6 13.2 22.2 19.8 29.2.7.7 1.7.7 2.4 0C31.8 45.7 45 36.1 45 23.5 45 11.9 35.6 2.5 24 2.5Z"
        fill="url(#auth-brand-pin)"
      />
      <circle cx="24" cy="23.2" r="12.2" fill="#0b2a5e" />
      <path
        d="M24 13.2 27.2 20 34 23.2 27.2 26.4 24 33.2 20.8 26.4 14 23.2 20.8 20Z"
        fill="#ffffff"
        stroke="#ffffff"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Full-bleed split-screen auth layout matching the approved login reference:
 * a rounded white card on a soft blue-grey page, with a navy/blue branding
 * panel (logo, headline, campus photo + swoosh) and a clean form panel.
 */
export function AuthShell({
  title,
  description,
  children,
  footer,
  align = "center",
  panelTitle,
  panelText,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  align?: "left" | "center" | "right";
  panelTitle?: string;
  panelText?: string;
}) {
  const { t } = useTranslation();
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <div className="relative grid w-full max-w-[1080px] overflow-hidden rounded-[22px] bg-white shadow-[0_28px_70px_-28px_rgba(11,31,58,0.35)] ring-1 ring-slate-200/70 lg:min-h-[720px] lg:grid-cols-[44%_56%]">
        {/* Branding panel */}
        <div className="relative flex min-w-0 flex-col overflow-hidden bg-[#0a2a5e]">
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(120% 75% at 105% 52%, rgba(32,122,224,0.8) 0%, rgba(16,84,176,0.3) 38%, transparent 62%), linear-gradient(180deg, #08214f 0%, #0a2b63 30%, #0a3477 50%, #0c4b9e 100%)",
            }}
            aria-hidden="true"
          />
          {/* Campus photo with blue swoosh; fades into the navy gradient on desktop. */}
          <img
            src="/images/auth-campus.jpg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-[50%] w-full object-cover object-bottom lg:block"
            style={{
              maskImage: "linear-gradient(to bottom, transparent 0%, black 16%)",
              WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 16%)",
            }}
          />

          <div className="relative z-10 flex items-center gap-3 px-7 pt-7 text-white sm:px-9 sm:pt-9 lg:px-10 lg:pt-10">
            <BrandMark />
            <span className="font-heading text-[18px] font-bold leading-[1.15] tracking-tight text-[#ffffff] sm:text-[19px] lg:text-[20px]">
              Smart Campus
              <br />
              Compass
            </span>
          </div>

          <div className="relative z-10 px-7 pb-9 pt-8 text-white sm:px-9 sm:pb-10 sm:pt-10 lg:px-10 lg:pt-14">
            <h2 className="max-w-[380px] whitespace-pre-line font-heading text-[30px] font-extrabold leading-[1.14] tracking-[-0.01em] text-[#ffffff] sm:text-[34px] lg:text-[38px]">
              {panelTitle ?? t("loginPanel.title")}
            </h2>
            <p className="mt-4 max-w-[340px] whitespace-pre-line text-[16px] leading-[1.55] text-[#ffffff]/95 sm:text-[17px] lg:text-[18px]">
              {panelText ?? t("loginPanel.text")}
            </p>
          </div>
        </div>

        {/* Form panel */}
        <div className="relative flex min-w-0 items-center justify-center px-5 pb-10 pt-16 sm:px-10 sm:pb-12 sm:pt-16 lg:px-12 lg:pb-14 lg:pt-20">
          <div className="absolute right-4 top-4 z-20 flex items-center gap-2 sm:right-5 sm:top-5">
            <LanguageSwitcher />
            <ThemeSwitcher />
          </div>
          <div className="w-full max-w-[460px]">
            <div className={align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left"}>
              <h1 className="font-heading text-[30px] font-extrabold leading-tight tracking-[-0.01em] text-slate-900 sm:text-[32px]">
                {title}
              </h1>
              {description && <p className="mt-2 text-[16px] text-slate-700">{description}</p>}
            </div>
            <div className={description ? "mt-8" : "mt-6"}>{children}</div>
            {footer}
          </div>
        </div>
      </div>
    </main>
  );
}
