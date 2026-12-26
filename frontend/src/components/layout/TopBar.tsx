import { useEffect, useRef, useState, type FormEvent } from "react";
import { LogOut, MapPin, Search, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useCampus } from "@/contexts/CampusContext";
import * as campusService from "@/services/campus.service";
import { profilePictureUrl } from "@/services/profile.service";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { ThemeSwitcher } from "@/components/layout/ThemeSwitcher";
import { Dropdown } from "@/components/ui/Dropdown";

export function TopBar() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const { universityId, campusId, setUniversityId, setCampusId } = useCampus();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  const universitiesQuery = useQuery({
    queryKey: ["universities"],
    queryFn: campusService.listUniversities,
    enabled: user !== null,
    retry: false,
  });
  const campusesQuery = useQuery({
    queryKey: ["campuses"],
    queryFn: () => campusService.listCampuses(),
    enabled: user !== null,
    retry: false,
  });

  const universities = universitiesQuery.data ?? [];
  const campuses = campusesQuery.data ?? [];
  const effectiveUniversityId =
    universityId ||
    (campuses.find((c) => String(c.id) === campusId)?.university_id
      ? String(campuses.find((c) => String(c.id) === campusId)?.university_id)
      : "") ||
    (universities[0] ? String(universities[0].id) : "");
  const filteredCampuses = effectiveUniversityId
    ? campuses.filter((c) => String(c.university_id) === effectiveUniversityId)
    : campuses;
  const effectiveCampusId =
    campusId && campuses.some((c) => String(c.id) === campusId) ? campusId : filteredCampuses[0] ? String(filteredCampuses[0].id) : "";

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [menuOpen]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const q = searchText.trim();
    if (q) navigate(`/search?q=${encodeURIComponent(q)}`);
  }

  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-border bg-surface px-4 py-3 md:px-6">
      <Link to="/dashboard" className="flex items-center gap-2 md:hidden">
        <MapPin className="h-7 w-7 fill-accent text-accent" aria-hidden="true" />
        <span className="font-heading text-sm font-bold text-foreground">{t("brand.appName")}</span>
      </Link>

      {user && (
      <div className="hidden items-center gap-2 md:flex">
        <div className="w-auto">
          <Dropdown
            id="topbar-university"
            variant="ghost"
            ariaLabel={t("dashboard.universityLabel")}
            options={universities.map((u) => ({ value: String(u.id), label: u.short_name }))}
            value={effectiveUniversityId}
            onChange={(v) => {
              setUniversityId(v);
              setCampusId("");
            }}
            placeholder={t("dashboard.selectUniversity")}
          />
        </div>
        <div className="w-auto">
          <Dropdown
            id="topbar-campus"
            variant="ghost"
            ariaLabel={t("dashboard.campusLabel")}
            options={filteredCampuses.map((c) => ({ value: String(c.id), label: c.name }))}
            value={effectiveCampusId}
            onChange={(v) => {
              setCampusId(v);
              const campus = campuses.find((c) => String(c.id) === v);
              if (campus) setUniversityId(String(campus.university_id));
            }}
            placeholder={t("dashboard.selectCampus")}
          />
        </div>
      </div>
      )}

      <form onSubmit={onSearch} className="relative hidden min-w-0 flex-1 md:block md:max-w-md" role="search">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder={t("dashboard.globalSearchPlaceholder")}
          aria-label={t("search.label")}
          className="h-11 w-full rounded-full border border-border bg-slate-50 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-accent-600 focus:outline-none focus:ring-4 focus:ring-accent-50"
        />
      </form>

      <div className="ml-auto flex flex-wrap items-center gap-2 md:ml-0">
        <LanguageSwitcher />
        <ThemeSwitcher />
        {user ? (
          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={t("nav.profile")}
              onClick={() => setMenuOpen((v) => !v)}
              className="flex items-center gap-2 rounded-full focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <span className="hidden text-sm text-slate-600 lg:block">{user.email}</span>
              {profilePictureUrl(user.profile_picture) ? (
                <img
                  src={profilePictureUrl(user.profile_picture) as string}
                  alt=""
                  className="h-9 w-9 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 font-heading text-sm font-bold text-primary" aria-hidden="true">
                  {user.full_name.charAt(0).toUpperCase()}
                </span>
              )}
            </button>
            {menuOpen && (
              <div role="menu" className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-2xl border border-border bg-surface shadow-lg">
                <div className="border-b border-border px-4 py-3">
                  <p className="truncate text-sm font-semibold text-foreground">{user.full_name}</p>
                  <p className="truncate text-xs text-slate-500">{user.email}</p>
                </div>
                <Link
                  to="/profile"
                  role="menuitem"
                  className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
                  onClick={() => setMenuOpen(false)}
                >
                  <UserRound className="h-4 w-4" /> {t("nav.profile")}
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                  onClick={() => {
                    setMenuOpen(false);
                    void logout();
                  }}
                >
                  <LogOut className="h-4 w-4" /> {t("nav.signOut")}
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </header>
  );
}
