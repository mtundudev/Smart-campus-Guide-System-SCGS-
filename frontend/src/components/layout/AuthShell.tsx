import type { ReactNode } from "react";
import { MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { ThemeSwitcher } from "@/components/layout/ThemeSwitcher";

/**
 * Full-bleed split-screen auth layout matching the approved login reference:
 * navy branding panel (logo top-left, headline mid-panel, campus photo along
 * the bottom with a blue swoosh) beside a clean white form panel.
 * The photo in /public/images is a swap-in placeholder asset.
 */
export function AuthShell({
  title,
  description,
  children,
  footer,
  align = "left",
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
    <main className="min-h-screen bg-surface lg:grid lg:grid-cols-[42%_58%]">
      {/* Branding panel */}
      <div className="relative flex min-h-72 flex-col overflow-hidden bg-gradient-to-br from-secondary via-navy-900 to-primary lg:min-h-screen">
        <img
          src="/images/hero-campus.jpg"
          alt=""
          className="absolute inset-x-0 bottom-0 h-[52%] w-full object-cover object-bottom lg:h-[42%]"
          aria-hidden="true"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950/50 via-transparent to-navy-950/20" aria-hidden="true" />
        <svg
          className="pointer-events-none absolute bottom-0 right-0 z-10 h-24 w-full lg:h-36"
          viewBox="0 0 400 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="auth-swoosh" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--primary)" />
              <stop offset="100%" stopColor="var(--accent)" />
            </linearGradient>
          </defs>
          <path d="M0,120 C150,30 270,8 400,48 L400,120 Z" fill="url(#auth-swoosh)" opacity="0.95" />
        </svg>

        <div className="relative z-10 flex items-center gap-2.5 p-6 text-on-navy lg:p-8">
          <MapPin className="h-9 w-9 fill-accent text-accent" aria-hidden="true" />
          <span className="font-heading text-sm font-bold leading-tight">
            Smart Campus
            <br />
            Compass
          </span>
        </div>

        <div className="relative z-10 mt-auto px-6 pb-24 text-on-navy sm:px-8 lg:mt-[18vh] lg:px-10 lg:pb-0">
          <h2 className="font-heading text-[28px] font-bold leading-[1.15] lg:text-[32px]">
            {panelTitle ?? t("loginPanel.title")}
          </h2>
          <p className="mt-3 max-w-[300px] text-[15px] leading-relaxed text-on-navy/85">
            {panelText ?? t("loginPanel.text")}
          </p>
        </div>
      </div>

      {/* Form panel */}
      <div className="relative flex items-center justify-center px-5 py-10 sm:px-10 lg:justify-start lg:py-16 lg:pl-20">
        <div className="absolute right-5 top-5 flex items-center gap-2">
          <LanguageSwitcher />
          <ThemeSwitcher />
        </div>
        <div className="w-full max-w-[440px]">
          <div className={align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left"}>
            <h1 className="font-heading text-[26px] font-bold leading-tight text-foreground">{title}</h1>
            {description && <p className="mb-7 mt-2 text-[15px] text-slate-500">{description}</p>}
          </div>
          {children}
          {footer}
        </div>
      </div>
    </main>
  );
}
