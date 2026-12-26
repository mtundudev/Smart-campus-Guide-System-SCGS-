import { Building2, LayoutDashboard, Map, ScanLine, Search, UserRound } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "@/utils/cn";

/** Mobile bottom navigation (hidden from md up, where the sidebar takes over). */
export function BottomNav() {
  const { t } = useTranslation();
  const links = [
    { to: "/dashboard", label: t("nav.dashboard"), icon: LayoutDashboard },
    { to: "/campuses", label: t("nav.campuses"), icon: Building2 },
    { to: "/search", label: t("nav.searchShort"), icon: Search },
    { to: "/map", label: t("nav.map"), icon: Map },
    { to: "/indoor", label: t("nav.indoor"), icon: ScanLine },
    { to: "/profile", label: t("nav.profile"), icon: UserRound },
  ];

  return (
    <nav aria-label={t("nav.dashboard")} className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface md:hidden">
      <div className="flex items-stretch justify-around">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                "flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium",
                isActive ? "text-primary" : "text-slate-500",
              )
            }
          >
            <Icon className="h-5 w-5" />
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
