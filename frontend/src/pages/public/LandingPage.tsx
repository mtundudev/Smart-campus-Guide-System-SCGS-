import { useState } from "react";
import { ArrowRight, Building2, Home, LogIn, Map, MapPin, Menu, Route, ScanLine, Search, Star, UserPlus, UserRound, X, Zap } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/Button";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { ThemeSwitcher } from "@/components/layout/ThemeSwitcher";
import { cn } from "@/utils/cn";

export function LandingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [heroQuery, setHeroQuery] = useState("");

  const navLinks = [
    { label: t("landing.navHome"), href: "#top" },
    { label: t("landing.navFeatures"), href: "#features" },
    { label: t("landing.howItWorks"), href: "#how-it-works" },
    { label: t("landing.navAbout"), href: "#about" },
  ];

  const features = [
    { icon: Map, title: t("landing.searchTitle"), text: t("landing.searchText") },
    { icon: Route, title: t("landing.outdoorTitle"), text: t("landing.outdoorText") },
    { icon: Building2, title: t("landing.indoorTitle"), text: t("landing.indoorText") },
    { icon: Zap, title: t("landing.accessTitle"), text: t("landing.accessText") },
  ];

  const steps = [
    { icon: Search, title: t("landing.step1Title"), text: t("landing.step1Text") },
    { icon: Route, title: t("landing.step2Title"), text: t("landing.step2Text") },
    { icon: ScanLine, title: t("landing.step3Title"), text: t("landing.step3Text") },
  ];

  function scrollToId(id: string) {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div id="top" className="min-h-screen scroll-mt-20">
      <header className="sticky top-0 z-40 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 md:px-6">
          <span className="flex items-center gap-2.5">
            <MapPin className="h-8 w-8 fill-accent text-accent" aria-hidden="true" />
            <span className="font-heading text-base font-bold leading-tight text-foreground">
              Smart Campus
              <br className="hidden sm:block" /> Compass
            </span>
          </span>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-700 lg:flex" aria-label="Primary">
            {navLinks.map((link, index) => (
              <button
                key={link.label}
                type="button"
                onClick={() => scrollToId(link.href.slice(1))}
                className={
                  index === 0
                    ? "font-heading font-semibold text-primary underline decoration-primary decoration-2 underline-offset-8 transition hover:text-primary"
                    : "font-heading transition hover:text-primary"
                }
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden sm:block">
              <LanguageSwitcher />
            </div>
            <div className="hidden sm:block">
              <ThemeSwitcher />
            </div>
            <Link to="/login" className="hidden sm:block">
              <Button size="sm">{t("landing.signIn")}</Button>
            </Link>
            <button
              type="button"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label={t("common.close")}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t border-border bg-surface px-4 py-3 lg:hidden" aria-label="Primary mobile">
            <div className="flex flex-col gap-1">
              {navLinks.map((link) => (
                <button
                  key={link.label}
                  type="button"
                  onClick={() => scrollToId(link.href.slice(1))}
                  className="rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {link.label}
                </button>
              ))}
              <div className="flex items-center gap-2 px-3 pt-2 sm:hidden">
                <LanguageSwitcher />
              </div>
              <Link to="/login" className="px-3 py-2 sm:hidden">
                <span className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <LogIn className="h-4 w-4" /> {t("landing.signIn")}
                </span>
              </Link>
            </div>
          </nav>
        )}
      </header>

      <section className="relative overflow-hidden bg-secondary">
        <img src="/images/hero-campus.jpg" alt="" className="absolute inset-0 h-full w-full object-cover object-[72%_center]" aria-hidden="true" />
        <div className="absolute inset-0 bg-gradient-to-r from-navy-950/85 via-navy-950/55 to-navy-950/10" />
        <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-16 md:px-6 md:pb-12 md:pt-20">
          <div className="mt-16 max-w-2xl text-on-navy md:mt-0">

            <h1 className="font-heading text-4xl font-bold leading-[1.05] tracking-tight md:text-5xl">{t("landing.headingMain")}</h1>
            <p className="mt-3 font-heading text-2xl font-bold text-accent md:text-3xl">{t("landing.heroTitle")}</p>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-on-navy/90">{t("landing.heroText")}</p>
            <form
              className="mt-6 flex max-w-xl flex-wrap gap-2 sm:flex-nowrap"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                const q = heroQuery.trim();
                if (q) navigate(`/search?q=${encodeURIComponent(q)}`);
              }}
            >
              <div className="relative w-full min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder={t("search.placeholder")}
                  aria-label={t("search.label")}
                  className="h-12 w-full rounded-full border border-white/40 bg-surface pl-12 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-accent/40"
                />
              </div>
              <Button type="submit" variant="secondary" size="lg" className="shrink-0 rounded-full" disabled={!heroQuery.trim()}>
                <Search className="h-5 w-5" /> {t("search.searchButton")}
              </Button>
            </form>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link to="/register" className="w-full sm:w-auto">
                <Button variant="secondary" size="lg" className="w-full rounded-full sm:w-auto">
                  {t("landing.createFreeAccount")} <ArrowRight className="h-5 w-5" />
                </Button>
              </Link>
              <Button
                variant="outline"
                size="lg"
                className="rounded-full border-on-navy/70 bg-transparent text-on-navy hover:bg-on-navy/10"
                onClick={() => scrollToId("features")}
              >
                {t("landing.learnMore")}
              </Button>
            </div>

          </div>
          <h2 className="mb-3 mt-8 text-center font-heading text-lg font-bold text-on-navy lg:hidden">{t("landing.keyFeatures")}</h2>
          <div id="features" className="mt-6 grid scroll-mt-28 grid-cols-1 gap-x-4 gap-y-4 rounded-2xl border border-border bg-surface p-5 shadow-lg sm:grid-cols-3 lg:grid-cols-4 lg:divide-x lg:divide-border">
          {features.map(({ icon: Icon, title, text }, index) => (
            <div key={title} className={index === 3 ? "hidden items-start gap-3 lg:flex" : "flex items-start gap-3"}>
              <span className="mt-0.5 shrink-0 text-primary">
                <Icon className="h-7 w-7 fill-primary" />
              </span>
              <span>
                <span className="block text-sm font-bold text-foreground">{title}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{text}</span>
              </span>
            </div>
          ))}
        </div>
        </div>
      </section>

      <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-28 px-4 py-16 md:px-6">
        <h2 className="text-center font-heading text-2xl font-bold text-foreground md:text-3xl">{t("landing.howItWorks")}</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <div key={title} className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-nav-current/10 text-nav-current">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-heading font-bold text-foreground">
                {i + 1}. {title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{text}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 text-center">
          <Link to="/register">
            <Button variant="secondary" size="lg" className="rounded-full">
              <UserPlus className="h-5 w-5" /> {t("landing.createFreeAccount")}
            </Button>
          </Link>
        </div>
      </section>

      <nav aria-label={t("nav.dashboard")} className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface md:hidden">
        <div className="flex items-stretch justify-around">
          <button
            type="button"
            onClick={() => scrollToId("top")}
            className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium text-primary"
          >
            <Home className="h-5 w-5" />
            {t("landing.navHome")}
          </button>
          <Link to="/search" className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium text-slate-500">
            <Search className="h-5 w-5" />
            {t("nav.searchShort")}
          </Link>
          <Link to="/dashboard#favorites" className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium text-slate-500">
            <Star className="h-5 w-5" />
            {t("nav.favorites")}
          </Link>
          <Link to="/profile" className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium text-slate-500">
            <UserRound className="h-5 w-5" />
            {t("nav.profile")}
          </Link>
        </div>
      </nav>

      <footer id="about" className="scroll-mt-28 border-t border-border bg-surface py-8 pb-24 md:pb-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 px-4 text-center md:px-6">
          <span className="flex items-center gap-2 font-heading font-bold text-foreground">
            <MapPin className="h-5 w-5 text-primary" /> {t("brand.appName")}
          </span>
          <p className={cn("max-w-xl text-sm text-slate-500")}>{t("landing.footer")}</p>
          <p className="font-heading text-sm font-semibold italic text-primary">{t("landing.heroTitle")}</p>
        </div>
      </footer>
    </div>
  );
}
