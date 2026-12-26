import { History as HistoryIcon, MapPin, LayoutDashboard, LifeBuoy, LogOut, Map, ScanLine, Search, Settings2, ShieldCheck, Star, UserRound } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/contexts/AuthContext";
import * as campusService from "@/services/campus.service";
import { cn } from "@/utils/cn";

export function Sidebar() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const membershipsQuery = useQuery({
    queryKey: ["memberships"],
    queryFn: campusService.listMyMemberships,
    enabled: user !== null,
    retry: false,
  });
  const isSuperAdmin = !!user?.is_super_admin || user?.role === "ADMIN";
  const isCampusAdmin = (membershipsQuery.data ?? []).some((m) => m.role === "CAMPUS_ADMIN" && m.status === "APPROVED");

  const baseLinks = [
    { to: "/dashboard", label: t("nav.dashboard"), icon: LayoutDashboard },
    { to: "/search", label: t("nav.search"), icon: Search },
    { to: "/map", label: t("nav.map"), icon: Map },
    { to: "/indoor", label: t("nav.indoor"), icon: ScanLine },
    { to: "/dashboard#favorites", label: t("nav.favorites"), icon: Star },
    { to: "/dashboard#history", label: t("nav.history"), icon: HistoryIcon },
    { to: "/profile", label: t("nav.profile"), icon: UserRound },
  ];
  const secondaryLinks = [
    { to: "/profile#appearance", label: t("nav.settings"), icon: Settings2 },
    { to: "/help", label: t("nav.help"), icon: LifeBuoy },
    ...(isCampusAdmin || isSuperAdmin ? [{ to: "/campus-admin", label: t("nav.campusAdmin"), icon: Settings2 }] : []),
    ...(isSuperAdmin ? [{ to: "/super-admin", label: t("nav.superAdmin"), icon: ShieldCheck }] : []),
  ];

  return (
    <aside className="hidden w-20 shrink-0 flex-col bg-secondary text-on-navy md:flex lg:w-64">
      <div className="flex items-center justify-center gap-2.5 px-3 py-5 lg:justify-start lg:px-5">
        <MapPin className="h-8 w-8 fill-accent text-accent" aria-hidden="true" />
        <span className="hidden font-heading text-sm font-bold leading-tight lg:block">
          Smart Campus
          <br />
          Compass
        </span>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3" aria-label={t("nav.dashboard")}>
        {baseLinks.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                "flex items-center justify-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors lg:justify-start",
                isActive ? "bg-gradient-to-r from-accent to-primary font-bold text-on-primary" : "text-on-navy/70 hover:bg-navy-800 hover:text-on-navy",
              )
            }
            title={label}
          >
            <Icon className="h-5 w-5 shrink-0" />
            <span className="hidden lg:inline">{label}</span>
          </NavLink>
        ))}
        <div className="flex-1" />
        <div className="mx-2 my-3 border-t border-on-navy/15" aria-hidden="true" />
        {secondaryLinks.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                "flex items-center justify-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors lg:justify-start",
                isActive ? "bg-gradient-to-r from-accent to-primary font-bold text-on-primary" : "text-on-navy/70 hover:bg-navy-800 hover:text-on-navy",
              )
            }
            title={label}
          >
            <Icon className="h-5 w-5 shrink-0" />
            <span className="hidden lg:inline">{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-navy-800 px-3 py-4 lg:px-5">
        {user && (
          <div className="mb-3 hidden leading-tight lg:block">
            <p className="truncate text-sm font-semibold">{user.full_name}</p>
            <p className="truncate text-xs text-on-navy/70">{user.email}</p>
          </div>
        )}
        <button
          type="button"
          onClick={() => void logout()}
          title={t("nav.signOut")}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-on-navy/25 bg-navy-800/60 px-2 py-2.5 text-sm font-medium text-on-navy/80 transition hover:bg-navy-800 hover:text-on-navy lg:justify-start"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span className="hidden lg:inline">{t("nav.signOut")}</span>
        </button>
      </div>
    </aside>
  );
}
