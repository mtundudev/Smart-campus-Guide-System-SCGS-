import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Circle, MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { LocateFixed, Route as RouteIcon, Star } from "lucide-react";
import * as campusService from "@/services/campus.service";
import * as dashboardService from "@/services/dashboard.service";
import * as indoorService from "@/services/indoor.service";
import * as navigationService from "@/services/navigation.service";
import { ApiError } from "@/services/api";
import { useTheme } from "@/contexts/ThemeContext";
import { useAuth } from "@/contexts/AuthContext";
import { NAV_COLORS } from "@/styles/palette";
import { makeDotIcon, makeStarIcon } from "@/utils/leafletIcons";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import type { CampusBuilding } from "@/types";

const MUST_CENTER: [number, number] = [-8.9415, 33.4172];



function Recenter({ target }: { target: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.setView(target, Math.max(map.getZoom(), 16));
  }, [map, target]);
  return null;
}

interface Coords {
  latitude: number;
  longitude: number;
}

export function MapPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { resolved: resolvedTheme } = useTheme();
  const buildingIcon = useMemo(
    () => makeDotIcon(resolvedTheme === "dark" ? NAV_COLORS.primaryDark : NAV_COLORS.primaryLight),
    [resolvedTheme],
  );
  const destinationIcon = useMemo(() => makeDotIcon(NAV_COLORS.destination), []);
  const favoriteIcon = useMemo(() => makeStarIcon(NAV_COLORS.warning), []);
  const [searchParams] = useSearchParams();
  const paramCampusId = searchParams.get("campusId") ?? "";
  const paramBuildingId = searchParams.get("buildingId") ?? "";
  const [campusId, setCampusId] = useState<string>(() => paramCampusId);
  const [selected, setSelected] = useState<CampusBuilding | null>(null);
  const [userCoords, setUserCoords] = useState<Coords | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeBusy, setRouteBusy] = useState(false);
  const [routePath, setRoutePath] = useState<[number, number][]>([]);
  const [routeSummary, setRouteSummary] = useState<string | null>(null);
  const [routeSteps, setRouteSteps] = useState<import("@/types").OutdoorRoute["steps"]>([]);
  const [destRoomId, setDestRoomId] = useState<string>(() => searchParams.get("roomId") ?? "");
  const [showFavorites, setShowFavorites] = useState(false);
  const watchIdRef = useRef<number | null>(null);

  function stopWatch() {
    if (watchIdRef.current !== null && "geolocation" in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }

  function clearRoute() {
    stopWatch();
    setRoutePath([]);
    setRouteSummary(null);
    setRouteSteps([]);
    setRouteError(null);
  }

  function selectBuilding(building: CampusBuilding) {
    setSelected(building);
    setDestRoomId("");
    clearRoute();
  }

  useEffect(() => stopWatch, []);

  const campusesQuery = useQuery({ queryKey: ["campuses"], queryFn: () => campusService.listCampuses() });
  const effectiveCampusId = campusId || (campusesQuery.data?.[0] ? String(campusesQuery.data[0].id) : "");

  const buildingsQuery = useQuery({
    queryKey: ["buildings", effectiveCampusId],
    queryFn: () => campusService.listBuildings(Number(effectiveCampusId)),
    enabled: effectiveCampusId !== "",
    retry: false,
  });
  const buildings = useMemo(
    () => (buildingsQuery.data ?? []).filter((b) => b.latitude != null && b.longitude != null),
    [buildingsQuery.data],
  );

  // Deep link from search results: preselect the building (room stays preset above).
  useEffect(() => {
    if (selected || !paramBuildingId || !buildingsQuery.data) return;
    const found = buildingsQuery.data.find((b) => String(b.id) === paramBuildingId);
    if (found) setSelected(found);
  }, [buildingsQuery.data, paramBuildingId, selected]);

  const roomsQuery = useQuery({
    queryKey: ["building-rooms", effectiveCampusId, selected?.id],
    queryFn: () => indoorService.listBuildingRooms(Number(effectiveCampusId), selected?.id as number),
    enabled: effectiveCampusId !== "" && selected !== null,
    retry: false,
  });

  const favoritesQuery = useQuery({
    queryKey: ["favorites"],
    queryFn: dashboardService.listFavorites,
    enabled: user !== null,
    retry: false,
  });

  // Favorites reference buildings by code (backend contract); join to this campus's buildings.
  const favoriteGroups = useMemo(() => {
    const byCode = new Map<string, { building: CampusBuilding; roomNames: string[] }>();
    for (const fav of favoritesQuery.data ?? []) {
      if (!fav.building_code) continue;
      const building = buildings.find((b) => b.building_code === fav.building_code);
      if (!building) continue;
      const group = byCode.get(fav.building_code) ?? { building, roomNames: [] };
      if (fav.room_name) group.roomNames.push(fav.room_name);
      byCode.set(fav.building_code, group);
    }
    return [...byCode.values()];
  }, [favoritesQuery.data, buildings]);

  const center: [number, number] = useMemo(() => {
    const campus = campusesQuery.data?.find((c) => String(c.id) === effectiveCampusId);
    if (campus?.latitude != null && campus?.longitude != null) return [campus.latitude, campus.longitude];
    const first = buildings[0];
    if (first?.latitude != null && first?.longitude != null) return [first.latitude, first.longitude];
    return MUST_CENTER;
  }, [campusesQuery.data, effectiveCampusId, buildings]);

  function locateMe() {
    setGeoError(null);
    if (!("geolocation" in navigator)) {
      setGeoError(t("map.locationUnsupported"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setUserCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => setGeoError(t("map.locationDenied")),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function calculateRoute() {
    if (!selected || !effectiveCampusId) return;
    setRouteError(null);
    setRouteSummary(null);
    setRoutePath([]);
    const from = userCoords ?? (await new Promise<Coords | null>((resolve) => {
      if (!("geolocation" in navigator)) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 10000 },
      );
    }));
    if (!from) {
      setGeoError(t("map.locationDenied"));
      return;
    }
    setUserCoords(from);
    setRouteBusy(true);
    try {
      const route = await navigationService.calculateOutdoorRoute(Number(effectiveCampusId), {
        fromLatitude: from.latitude,
        fromLongitude: from.longitude,
        toBuildingId: destRoomId ? undefined : selected.id,
        toRoomId: destRoomId ? Number(destRoomId) : undefined,
      });
      setRoutePath(route.geometry.coordinates.map(([lng, lat]) => [lat, lng]));
      setRouteSteps(route.steps);
      setRouteSummary(
        t("map.routeSummary", { label: route.destination_label, distance: Math.round(route.distance_m), minutes: Math.max(1, Math.round(route.duration_seconds / 60)), provider: route.provider }),
      );
      // Live position updates while the route is on screen.
      stopWatch();
      if ("geolocation" in navigator) {
        watchIdRef.current = navigator.geolocation.watchPosition(
          (pos) => setUserCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
          () => undefined,
          { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
        );
      }
    } catch (error) {
      setRouteError(error instanceof ApiError ? error.message : t("map.routeFailed"));
    } finally {
      setRouteBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-foreground">{t("map.title")}</h1>
          <p className="mt-1 text-sm text-slate-600">{t("map.subtitle")}</p>
        </div>
        <div className="flex items-end gap-2">
          <div className="w-56">
            <Dropdown
              id="map-campus"
              label={t("map.campusLabel")}
              options={(campusesQuery.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
              value={effectiveCampusId}
              onChange={(v) => {
                setCampusId(v);
                setSelected(null);
                setDestRoomId("");
                clearRoute();
              }}
              placeholder={t("map.selectCampus")}
            />
          </div>
          <Button variant="outline" onClick={locateMe}>
            <LocateFixed className="h-4 w-4" /> {t("map.myLocation")}
          </Button>
          {user && (
            <Button
              variant={showFavorites ? "secondary" : "outline"}
              onClick={() => setShowFavorites((v) => !v)}
              aria-pressed={showFavorites}
            >
              <Star className="h-4 w-4" /> {t("map.favorites")}{favoriteGroups.length > 0 ? ` (${favoriteGroups.length})` : ""}
            </Button>
          )}
        </div>
      </div>

      {geoError && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm font-medium text-amber-800">
          {geoError}
        </p>
      )}

      {buildingsQuery.isPending && effectiveCampusId ? (
        <LoadingState message={t("map.loadingBuildings")} />
      ) : buildingsQuery.isError ? (
        <ErrorState
          message={buildingsQuery.error instanceof Error ? buildingsQuery.error.message : t("map.loadBuildingsError")}
          onRetry={() => void buildingsQuery.refetch()}
        />
      ) : buildings.length === 0 && effectiveCampusId ? (
        <EmptyState title={t("map.noBuildingsTitle")} description={t("map.noBuildingsText")} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
          <MapContainer center={center} zoom={16} style={{ height: "520px", width: "100%" }} scrollWheelZoom>
            <TileLayer
              attribution="Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            />
            <Recenter target={selected?.latitude != null && selected?.longitude != null ? [selected.latitude, selected.longitude] : center} />
            {userCoords && (
              <>
                <Circle center={[userCoords.latitude, userCoords.longitude]} radius={25} pathOptions={{ color: NAV_COLORS.currentLocation, fillColor: NAV_COLORS.currentLocation, fillOpacity: 0.25 }} />
                <Marker position={[userCoords.latitude, userCoords.longitude]} icon={buildingIcon}>
                  <Tooltip permanent direction="top" offset={[0, -14]}>
                    {t("map.yourPosition")}
                  </Tooltip>
                  <Popup>{t("map.yourPosition")}</Popup>
                </Marker>
              </>
            )}
            {routePath.length > 1 && (
              <Polyline
                positions={routePath}
                pathOptions={{ color: resolvedTheme === "dark" ? NAV_COLORS.routeDark : NAV_COLORS.routeLight, weight: 5 }}
              />
            )}
            {showFavorites &&
              favoriteGroups.map(({ building, roomNames }) => (
                <Marker
                  key={`fav-${building.id}`}
                  position={[building.latitude as number, building.longitude as number]}
                  icon={favoriteIcon}
                  eventHandlers={{ click: () => selectBuilding(building) }}
                >
                  <Popup>
                    <b>{building.building_name ?? building.building_code}</b>
                    <br />
                    {roomNames.join(", ")}
                  </Popup>
                </Marker>
              ))}
            {buildings.map((building) => (
              <Marker
                key={building.id}
                position={[building.latitude as number, building.longitude as number]}
                icon={selected?.id === building.id ? destinationIcon : buildingIcon}
                eventHandlers={{ click: () => selectBuilding(building) }}
              >
                {selected?.id === building.id && (
                  <Tooltip permanent direction="top" offset={[0, -14]}>
                    {building.building_name ?? building.building_code}
                  </Tooltip>
                )}
                <Popup>{building.building_name ?? building.building_code}</Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      )}

      {selected && (
        <Card title={selected.building_name ?? selected.building_code} description={selected.building_code}>
          <p className="text-sm text-slate-600">{selected.description}</p>
          <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
            <Dropdown
              id="route-destination"
              label={t("map.destinationLabel")}
              options={[
                { value: "", label: t("map.buildingEntrance") },
                ...(roomsQuery.data ?? []).map((r) => ({ value: String(r.id), label: `${r.room_name}${r.floor_name ? ` · ${r.floor_name}` : ""}` })),
              ]}
              value={destRoomId}
              onChange={setDestRoomId}
              placeholder={t("map.buildingEntrance")}
            />
            <Button variant="secondary" onClick={() => void calculateRoute()} disabled={routeBusy}>
              <RouteIcon className="h-4 w-4" /> {routeBusy ? t("map.calculatingRoute") : t("map.routeFromLocation")}
            </Button>
          </div>
          {routeSummary && (
            <p role="status" className="mt-3 rounded-xl bg-primary/10 px-3.5 py-2.5 text-sm font-medium text-foreground">
              {routeSummary}
            </p>
          )}
          <div className="mt-4 rounded-xl bg-slate-50 p-4">
            <h4 className="font-heading text-sm font-bold text-foreground">{t("map.textDirectionsTitle")}</h4>
            {routeSteps.length > 0 ? (
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700">
                {routeSteps.map((step, i) => (
                  <li key={i}>
                    {step.instruction ?? t("map.continueStep")}
                    {step.distance_m != null ? ` (${Math.round(step.distance_m)} m)` : ""}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-1.5 text-sm text-slate-600">{t("map.textDirectionsHint")}</p>
            )}
          </div>
          {routeError && (
            <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
              {routeError}
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
