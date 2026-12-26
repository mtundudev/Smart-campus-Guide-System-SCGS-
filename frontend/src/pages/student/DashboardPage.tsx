import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { BadgeCheck, Building2, Clock, LocateFixed, Mail, MapPin, Route as RouteIcon, Search, ShieldCheck, Star, Trash2, UserRound } from "lucide-react";
import * as authService from "@/services/auth.service";
import * as campusService from "@/services/campus.service";
import * as dashboardService from "@/services/dashboard.service";
import * as indoorService from "@/services/indoor.service";
import * as navigationService from "@/services/navigation.service";
import { ApiError } from "@/services/api";
import { badgeStyle, NAV_COLORS } from "@/styles/palette";
import { useCampus } from "@/contexts/CampusContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

const DashboardMap = lazy(() => import("@/components/maps/DashboardMap"));

const STATUS_COLORS: Record<string, string> = {
  APPROVED: NAV_COLORS.success,
  PENDING: NAV_COLORS.warning,
  REJECTED: NAV_COLORS.destination,
  SUSPENDED: NAV_COLORS.secondaryText,
};

/** Authenticated dashboard: real profile + memberships + favorites/history from the backend. */
export function DashboardPage() {
  const { t } = useTranslation();
  const userQuery = useQuery({ queryKey: ["auth", "me"], queryFn: authService.fetchCurrentUser });
  const queryClient = useQueryClient();
  const membershipsQuery = useQuery({ queryKey: ["memberships"], queryFn: campusService.listMyMemberships, retry: false });
  const favoritesQuery = useQuery({ queryKey: ["favorites"], queryFn: dashboardService.listFavorites, retry: false });
  const searchHistoryQuery = useQuery({ queryKey: ["search-history"], queryFn: dashboardService.listSearchHistory, retry: false });
  const navHistoryQuery = useQuery({ queryKey: ["navigation-history"], queryFn: dashboardService.listNavigationHistory, retry: false });
  const removeFavoriteMutation = useMutation({
    mutationFn: (roomId: number) => dashboardService.removeFavorite(roomId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["favorites"] }),
  });
  const campusesQuery = useQuery({ queryKey: ["campuses"], queryFn: () => campusService.listCampuses(), retry: false });
  const universitiesQuery = useQuery({ queryKey: ["universities"], queryFn: campusService.listUniversities, retry: false });
  const { universityId, campusId } = useCampus();

  const allCampuses = campusesQuery.data ?? [];
  const effectiveUniversityId =
    universityId ||
    (allCampuses.some((c) => String(c.university_id) === universityId) ? universityId : "") ||
    (universitiesQuery.data?.[0] ? String(universitiesQuery.data[0].id) : "") ||
    (allCampuses[0] ? String(allCampuses[0].university_id) : "");
  const filteredCampuses = effectiveUniversityId
    ? allCampuses.filter((c) => String(c.university_id) === effectiveUniversityId)
    : allCampuses;
  const effectiveCampusId =
    campusId && filteredCampuses.some((c) => String(c.id) === campusId)
      ? campusId
      : filteredCampuses[0]
        ? String(filteredCampuses[0].id)
        : "";
  const selectedCampus = allCampuses.find((c) => String(c.id) === effectiveCampusId);
  const buildingsQuery = useQuery({
    queryKey: ["buildings", effectiveCampusId],
    queryFn: () => campusService.listBuildings(Number(effectiveCampusId)),
    enabled: effectiveCampusId !== "",
    retry: false,
  });
  const mapBuildings = buildingsQuery.data ?? [];
  const mapCenter: [number, number] = useMemo(() => {
    if (selectedCampus?.latitude != null && selectedCampus?.longitude != null) {
      return [selectedCampus.latitude, selectedCampus.longitude];
    }
    const first = mapBuildings.find((b) => b.latitude != null && b.longitude != null);
    return first?.latitude != null && first?.longitude != null ? [first.latitude, first.longitude] : [-8.9415, 33.4172];
  }, [selectedCampus, mapBuildings]);

  const location = useLocation();
  const [selectedBuildingId, setSelectedBuildingId] = useState<number | null>(null);
  const [panelCoords, setPanelCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [panelRoute, setPanelRoute] = useState<{ distance_m: number; duration_seconds: number } | null>(null);
  const [panelPath, setPanelPath] = useState<[number, number][]>([]);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelBusy, setPanelBusy] = useState(false);

  const selectedBuilding =
    mapBuildings.find((b) => b.id === selectedBuildingId) ??
    mapBuildings.find((b) => b.latitude != null && b.longitude != null) ??
    mapBuildings[0] ??
    null;

  const roomsTotalQuery = useQuery({
    queryKey: ["campus-rooms-total", effectiveCampusId],
    queryFn: async () => {
      const lists = await Promise.all(
        mapBuildings.map((b) => indoorService.listBuildingRooms(Number(effectiveCampusId), b.id)),
      );
      return lists.reduce((sum, list) => sum + list.length, 0);
    },
    enabled: effectiveCampusId !== "" && mapBuildings.length > 0,
    retry: false,
  });

  const selectedFloorsQuery = useQuery({
    queryKey: ["building-floors", effectiveCampusId, selectedBuilding?.id],
    queryFn: () => campusService.listFloors(Number(effectiveCampusId), selectedBuilding?.id as number),
    enabled: effectiveCampusId !== "" && selectedBuilding !== null,
    retry: false,
  });

  useEffect(() => {
    if (location.hash) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "smooth" });
    }
  }, [location.hash]);

  function locateForPanel() {
    setPanelError(null);
    setPanelRoute(null);
    setPanelPath([]);
    if (!("geolocation" in navigator)) {
      setPanelError(t("map.locationUnsupported"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setPanelCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => setPanelError(t("map.locationDenied")),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function getPanelDirections() {
    if (!selectedBuilding || !panelCoords || !effectiveCampusId) return;
    setPanelError(null);
    setPanelBusy(true);
    try {
      const route = await navigationService.calculateOutdoorRoute(Number(effectiveCampusId), {
        fromLatitude: panelCoords.latitude,
        fromLongitude: panelCoords.longitude,
        toBuildingId: selectedBuilding.id,
      });
      setPanelRoute({ distance_m: route.distance_m, duration_seconds: route.duration_seconds });
      setPanelPath(route.geometry.coordinates.map(([lng, lat]) => [lat, lng]));
    } catch (e) {
      setPanelError(e instanceof ApiError ? e.message : t("dashboard.routeFailed"));
    } finally {
      setPanelBusy(false);
    }
  }

  if (userQuery.isPending) return <LoadingState message={t("dashboard.loadingProfile")} />;
  if (userQuery.isError) {
    return (
      <ErrorState
        message={userQuery.error instanceof Error ? userQuery.error.message : t("dashboard.loadProfileError")}
        onRetry={() => void userQuery.refetch()}
      />
    );
  }

  const user = userQuery.data;
  if (!user) return <EmptyState title={t("dashboard.noProfile")} description={t("dashboard.noProfileText")} />;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-2xl font-bold text-foreground">
          {t("dashboard.welcomeBack", { name: user.full_name.split(" ")[0] })} 👋
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {t("dashboard.welcomeSubtitle", { campus: selectedCampus?.name ?? "" })}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([
          { icon: Building2, label: t("dashboard.statBuildings"), value: buildingsQuery.isPending ? "—" : String(mapBuildings.length), chip: "bg-primary/10 text-primary" },
          { icon: MapPin, label: t("dashboard.statRooms"), value: roomsTotalQuery.isPending ? "—" : String(roomsTotalQuery.data ?? 0), chip: "bg-nav-success/10 text-nav-success" },
          { icon: RouteIcon, label: t("dashboard.statSearches"), value: searchHistoryQuery.isPending ? "—" : String(searchHistoryQuery.data?.length ?? 0), chip: "bg-violet-500/10 text-violet-600" },
          { icon: Star, label: t("dashboard.statFavorites"), value: favoritesQuery.isPending ? "—" : String(favoritesQuery.data?.length ?? 0), chip: "bg-nav-warning/10 text-nav-warning" },
        ]).map(({ icon: Icon, label, value, chip }) => (
          <Card key={label} className="transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex items-center gap-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${chip}`}>
                <Icon className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-xs font-semibold text-slate-500">{label}</span>
                <span className="block font-heading text-xl font-bold leading-tight text-foreground">{value}</span>
              </span>
            </div>
          </Card>
        ))}
      </div>

      <Card>
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="h-[340px] overflow-hidden rounded-xl border border-border md:h-[520px]">
            {buildingsQuery.isPending && effectiveCampusId ? (
              <LoadingState message={t("map.loadingBuildings")} />
            ) : (
              <Suspense fallback={<LoadingState />}>
                <DashboardMap
                  buildings={mapBuildings}
                  center={mapCenter}
                  selectedId={selectedBuilding?.id ?? null}
                  onSelect={(b) => {
                    setSelectedBuildingId(b.id);
                    setPanelRoute(null);
                    setPanelPath([]);
                    setPanelError(null);
                  }}
                  userCoords={panelCoords}
                  routePath={panelPath}
                />
              </Suspense>
            )}
          </div>

          <div className="rounded-xl border border-border bg-surface p-4">
            {selectedBuilding ? (
              <>
                <h3 className="font-heading text-lg font-bold text-foreground">
                  {selectedBuilding.building_name ?? selectedBuilding.building_code}
                </h3>
                <div className="relative mt-2">
                  <img src="/images/hero-campus.jpg" alt="" className="h-36 w-full rounded-lg object-cover" aria-hidden="true" />
                  <span className="absolute right-2 top-2 rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold text-on-primary">
                    {selectedBuilding.building_code}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{selectedBuilding.description}</p>
                <dl className="mt-3 space-y-1.5 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <MapPin className="h-4 w-4" /> {t("dashboard.distanceLabel")}
                    </dt>
                    <dd className="font-semibold text-foreground">{panelRoute ? `${Math.round(panelRoute.distance_m)} m` : "—"}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <Clock className="h-4 w-4" /> {t("dashboard.timeLabel")}
                    </dt>
                    <dd className="font-semibold text-foreground">
                      {panelRoute ? `~${Math.max(1, Math.round(panelRoute.duration_seconds / 60))} min` : "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <Building2 className="h-4 w-4" /> {t("indoor.floor")}
                    </dt>
                    <dd className="font-semibold text-foreground">
                      {(selectedFloorsQuery.data ?? []).map((f) => f.floor_name).join(", ") || "—"}
                    </dd>
                  </div>
                </dl>
                {!panelCoords && <p className="mt-3 text-xs text-slate-500">{t("dashboard.locationHint")}</p>}
                {panelError && (
                  <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {panelError}
                  </p>
                )}
                <div className="mt-4 flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="px-2.5"
                    aria-label={t("dashboard.useMyLocation")}
                    title={t("dashboard.useMyLocation")}
                    onClick={locateForPanel}
                  >
                    <LocateFixed className="h-4 w-4" />
                  </Button>
                  <Button size="sm" className="flex-1 bg-gradient-to-r from-primary to-accent" disabled={!panelCoords || panelBusy} onClick={() => void getPanelDirections()}>
                    <RouteIcon className="h-4 w-4" /> {panelBusy ? t("map.calculatingRoute") : t("dashboard.getDirections")}
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">{t("map.noBuildingsText")}</p>
            )}
          </div>
        </div>
      </Card>

      <Card title={t("dashboard.profileTitle")} description={t("dashboard.profileSubtitle")}>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-start gap-3">
            <UserRound className="mt-0.5 h-5 w-5 text-slate-400" />
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">{t("dashboard.name")}</dt>
              <dd className="text-sm font-medium text-slate-900">{user.full_name}</dd>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Mail className="mt-0.5 h-5 w-5 text-slate-400" />
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">{t("dashboard.email")}</dt>
              <dd className="text-sm font-medium text-slate-900">{user.email}</dd>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 text-slate-400" />
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">{t("dashboard.role")}</dt>
              <dd className="text-sm font-medium text-slate-900">
                {t(`status.${user.role}`, { defaultValue: user.role })}
                {user.is_super_admin ? t("dashboard.superAdminSuffix") : ""}
              </dd>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <BadgeCheck className="mt-0.5 h-5 w-5 text-slate-400" />
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">{t("dashboard.emailVerified")}</dt>
              <dd className="text-sm font-medium text-slate-900">{user.email_verified_at ? t("dashboard.yes") : t("dashboard.no")}</dd>
            </div>
          </div>
        </dl>
      </Card>

      <Card title={t("dashboard.membershipsTitle")} description={t("dashboard.membershipsSubtitle")}>
        {membershipsQuery.isPending ? (
          <p className="text-sm text-slate-500">{t("dashboard.loadingMemberships")}</p>
        ) : membershipsQuery.isError ? (
          <p className="text-sm text-slate-500">
            {t("dashboard.couldNotLoadMemberships")}{" "}
            <button type="button" className="font-semibold text-primary hover:underline" onClick={() => void membershipsQuery.refetch()}>
              {t("dashboard.retry")}
            </button>
          </p>
        ) : (membershipsQuery.data ?? []).length === 0 ? (
          <p className="text-sm text-slate-600">
            {t("dashboard.noMemberships")}{" "}
            <Link to="/campuses" className="font-semibold text-primary hover:underline">
              {t("dashboard.browseCampuses")}
            </Link>
            .
          </p>
        ) : (
          <ul className="space-y-2">
            {(membershipsQuery.data ?? []).map((m) => {
              const campus = (campusesQuery.data ?? []).find((c) => c.id === m.campus_id);
              return (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm">
                  <span className="flex items-center gap-2 font-medium text-slate-800">
                    <Building2 className="h-4 w-4 text-slate-400" />
                    {campus ? campus.name : `Campus #${m.campus_id}`}
                  </span>
                  <span className="rounded-full px-2.5 py-1 text-xs font-bold" style={badgeStyle(STATUS_COLORS[m.status] ?? NAV_COLORS.secondaryText)}>
                    {t(`status.${m.role}`, { defaultValue: m.role })} · {t(`status.${m.status}`, { defaultValue: m.status })}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/campuses"><Button variant="outline" size="sm"><Building2 className="h-4 w-4" /> {t("dashboard.quickCampuses")}</Button></Link>
          <Link to="/search"><Button variant="outline" size="sm"><Search className="h-4 w-4" /> {t("dashboard.quickSearch")}</Button></Link>
          <Link to="/map"><Button variant="secondary" size="sm"><MapPin className="h-4 w-4" /> {t("dashboard.quickMap")}</Button></Link>
        </div>
      </Card>

      <Card id="favorites" className="scroll-mt-24" title={t("dashboard.favoritesTitle")} description={t("dashboard.favoritesSubtitle")}>
        {favoritesQuery.isPending ? (
          <p className="text-sm text-slate-500">{t("dashboard.loadingFavorites")}</p>
        ) : (favoritesQuery.data ?? []).length === 0 ? (
          <p className="text-sm text-slate-600">{t("dashboard.noFavorites")}</p>
        ) : (
          <ul className="space-y-2">
            {(favoritesQuery.data ?? []).map((fav) => (
              <li key={fav.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm">
                <span className="flex items-center gap-2">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  <span><b>{fav.room_name}</b> {fav.building_name ? `· ${fav.building_name}` : ""}</span>
                </span>
                <button
                  type="button"
                  aria-label={t("dashboard.removeFavorite")}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                  onClick={() => removeFavoriteMutation.mutate(fav.room_id)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div id="history" className="grid scroll-mt-24 gap-4 md:grid-cols-2">
        <Card title={t("dashboard.recentSearches")}>
          {searchHistoryQuery.isPending ? (
            <p className="text-sm text-slate-500">{t("dashboard.loadingShort")}</p>
          ) : (searchHistoryQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">{t("dashboard.noSearches")}</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {(searchHistoryQuery.data ?? []).slice(0, 10).map((entry) => (
                <li key={entry.id} className="rounded-lg bg-slate-50 px-3 py-1.5">{entry.query}</li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={t("dashboard.navigationHistory")}>
          {navHistoryQuery.isPending ? (
            <p className="text-sm text-slate-500">{t("dashboard.loadingShort")}</p>
          ) : (navHistoryQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">{t("dashboard.noNavHistory")}</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {(navHistoryQuery.data ?? []).slice(0, 10).map((entry) => (
                <li key={entry.id} className="rounded-lg bg-slate-50 px-3 py-1.5">
                  {entry.kind} · {entry.detail ?? "-"}
                  {entry.distance_m != null ? ` · ${Math.round(entry.distance_m)} m` : ""}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <EmptyState
        title={t("dashboard.indoorPromptTitle")}
        description={t("dashboard.indoorPromptText")}
        action={
          <Link to="/indoor">
            <Button variant="secondary" size="sm">{t("dashboard.openIndoor")}</Button>
          </Link>
        }
      />
    </div>
  );
}
