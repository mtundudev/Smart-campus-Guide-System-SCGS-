"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import CategoryChips from "@/components/ui/CategoryChips";
import SearchCategoriesOverlay from "@/components/ui/SearchCategoriesOverlay";
import RouteEtaSheet from "@/components/ui/RouteEtaSheet";
import LiveNavigationView from "@/components/ui/LiveNavigationView";
import BuildingDetailsSheet from "@/components/ui/BuildingDetailsSheet";
import CampusAssistant from "@/components/ui/CampusAssistant";
import {
  fetchBuildings,
  fetchRouteFromGps,
  formatMeters,
  getFavorites,
  getStoredToken,
  haversineMeters,
  me,
  setToken,
  toggleFavorite,
  type User,
} from "@/lib/api";
import { MUST_CENTER } from "@/data/buildings";
import {
  IconLocate,
  IconNavigateArrow,
  IconSearch,
  IconStar,
} from "@/lib/icons";
import type {
  Building,
  BuildingCategory,
  NavigationResponse,
  ScreenMode,
  TravelMode,
} from "@/types/campus";

const CampusMap = dynamic(() => import("@/components/map/CampusMap"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full animate-pulse bg-slate-200" aria-label="Inapakia ramani" />
  ),
});

export default function MapAppPage() {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [routeLocations, setRouteLocations] = useState<Building[]>([]);
  const [source, setSource] = useState<"api" | "fallback" | null>(null);
  const [category, setCategory] = useState<BuildingCategory>("all");
  const [selected, setSelected] = useState<Building | null>(null);
  const [screenMode, setScreenMode] = useState<ScreenMode>("home");
  const [travelMode, setTravelMode] = useState<TravelMode>("walk");
  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [route, setRoute] = useState<NavigationResponse | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }

  useEffect(() => {
    setFavorites(getFavorites());
    let mounted = true;
    fetchBuildings()
      .then((res) => {
        if (!mounted) return;
        setBuildings(res.buildings);
        setSource(res.source);
      })
      .catch(() => {
        if (mounted) showToast("Imeshindikana kupakia maeneo ya kampasi.");
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!getStoredToken()) return;
    me()
      .then(setCurrentUser)
      .catch(() => {
        setToken(null);
        setCurrentUser(null);
      });
  }, []);

  // Track GPS softly while in Screen 5 Live Navigation
  useEffect(() => {
    if (screenMode !== "navigate" || typeof navigator === "undefined" || !("geolocation" in navigator)) {
      if (watchIdRef.current !== null && "geolocation" in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setUserCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [screenMode]);

  const allKnownBuildings = useMemo(() => {
    if (routeLocations.length === 0) return buildings;
    const byId = new Map<string, Building>();
    for (const b of buildings) byId.set(b.id, b);
    for (const l of routeLocations) if (!byId.has(l.id)) byId.set(l.id, l);
    return Array.from(byId.values());
  }, [buildings, routeLocations]);

  const filtered = useMemo(() => {
    if (category === "all") return buildings;
    return buildings.filter((b) => b.category === category);
  }, [buildings, category]);

  function requestLocation(): Promise<{ latitude: number; longitude: number }> {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      const msg = "Kifaa hii haiungi mkono GPS.";
      showToast(msg);
      return Promise.reject(new Error(msg));
    }
    setLocating(true);
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          setUserCoords(coords);
          setRecenterSignal((n) => n + 1);
          setLocating(false);
          showToast("Location yako imepatikana.");
          resolve(coords);
        },
        (err) => {
          let msg = "Imeshindikana kupata location.";
          if (err.code === err.PERMISSION_DENIED) msg = "Ruhusa ya location imekataliwa.";
          setLocating(false);
          showToast(msg);
          reject(new Error(msg));
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
      );
    });
  }

  async function openRoutePreview(target?: Building) {
    const dest = target || selected || filtered[0] || buildings[0];
    if (!dest) {
      showToast("Chagua jengo kwanza.");
      return;
    }
    setSelected(dest);
    setScreenMode("route");
    setActiveStepIndex(0);

    if (!dest.backendId) {
      setRoute(null);
      return;
    }

    try {
      setRouteLoading(true);
      const coords = userCoords || (await requestLocation());
      const nav = await fetchRouteFromGps({
        latitude: coords.latitude,
        longitude: coords.longitude,
        endId: dest.backendId,
      });
      setRoute(nav);
    } catch {
      setRoute(null);
    } finally {
      setRouteLoading(false);
    }
  }

  function handleSelectOnMap(b: Building) {
    setSelected(b);
    setRoute(null);
    if (screenMode === "home") {
      // Keep on Home preview card so user can tap Details or Nenda / Navigate
      setScreenMode("home");
    }
  }

  function handleSelectFromSearch(b: Building) {
    setSelected(b);
    setRoute(null);
    setScreenMode("details");
  }

  function handleAssistantSelect(b: Building) {
    const existing = allKnownBuildings.find(
      (item) => item.backendId && b.backendId && item.backendId === b.backendId
    );
    const target = existing || b;
    setSelected(target);
    setRoute(null);
    setScreenMode("details");
  }

  function handleAssistantRoute(nav: NavigationResponse, locations: Building[]) {
    setRouteLocations(locations);
    const byId = new Map<number, Building>();
    for (const b of buildings) if (b.backendId) byId.set(b.backendId, b);
    for (const l of locations) if (l.backendId) byId.set(l.backendId, l);
    const dest = byId.get(nav.end_location_id);
    if (dest) setSelected(dest);
    setRoute(nav);
    setActiveStepIndex(0);
    setScreenMode("route");
    showToast("Njia imepatikana na M-SNAP AI.");
  }

  const activeBuilding = selected || filtered[0] || buildings[0] || null;
  const activeDistance =
    activeBuilding && userCoords
      ? haversineMeters([userCoords.latitude, userCoords.longitude], activeBuilding.coords)
      : null;

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#e9eff5]">
      {/* Full-screen Interactive Campus Map */}
      <div className="absolute inset-0">
        <CampusMap
          center={MUST_CENTER}
          buildings={filtered}
          allBuildings={allKnownBuildings}
          selected={selected}
          userCoords={userCoords}
          route={route}
          mode={screenMode}
          activeStepIndex={activeStepIndex}
          recenterSignal={recenterSignal}
          onSelect={handleSelectOnMap}
        />
      </div>

      {/* Screen 2: Home / Ramani ya Chuo Overlays */}
      {screenMode === "home" && (
        <>
          {/* Floating Top Search Bar + Category Chips + Account Actions */}
          <header className="pointer-events-none fixed inset-x-0 top-0 z-[750] p-3 md:p-4">
            <div className="mx-auto flex max-w-5xl flex-col gap-2.5">
              <div className="pointer-events-auto flex items-center gap-2">
                <Link
                  href="/"
                  title="SMART MUST Home"
                  className="hidden h-12 flex-none items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 px-3.5 text-sm font-bold text-[#0B2545] shadow-soft backdrop-blur sm:inline-flex"
                >
                  <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                  <span>MUST</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setScreenMode("search")}
                  className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-2xl border border-slate-200/90 bg-white/98 px-4 text-left text-sm text-slate-500 shadow-soft backdrop-blur transition hover:border-[#1D6FD8]"
                >
                  <IconSearch size={18} className="flex-none text-slate-400" />
                  <span className="truncate">Tafuta jengo, ofisi, darasa...</span>
                </button>

                {currentUser?.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    className="inline-flex h-12 flex-none items-center rounded-2xl border border-slate-200 bg-white/95 px-3.5 text-xs font-bold text-[#0B2545] shadow-soft backdrop-blur hover:bg-slate-50"
                  >
                    Admin
                  </Link>
                )}

                {currentUser ? (
                  <button
                    type="button"
                    onClick={() => {
                      setToken(null);
                      setCurrentUser(null);
                      showToast("Umetoka kwenye akaunti.");
                    }}
                    className="inline-flex h-12 flex-none items-center rounded-2xl bg-[#0B2545] px-3.5 text-xs font-bold text-white shadow-soft hover:opacity-95"
                  >
                    Toka
                  </button>
                ) : (
                  <Link
                    href="/login"
                    className="inline-flex h-12 flex-none items-center rounded-2xl bg-[#0B2545] px-3.5 text-xs font-bold text-white shadow-soft hover:opacity-95"
                  >
                    Ingia
                  </Link>
                )}
              </div>

              <div className="pointer-events-auto">
                <CategoryChips value={category} onChange={setCategory} />
              </div>
            </div>
          </header>

          {/* Right Floating GPS Button */}
          <div className="fixed bottom-[226px] right-3 z-[740] flex flex-col gap-2 md:bottom-24 md:right-5">
            <button
              type="button"
              onClick={() => requestLocation().catch(() => {})}
              aria-label="Tumia Location Yangu"
              title="Tumia Location Yangu"
              className={`grid h-12 w-12 place-items-center rounded-full border border-slate-200 bg-white shadow-float transition hover:bg-slate-50 ${
                locating ? "animate-pulse text-[#1D6FD8]" : userCoords ? "text-[#1D6FD8]" : "text-[#0B2545]"
              }`}
            >
              <IconLocate size={20} />
            </button>
          </div>

          {/* Bottom Home Card + Floating Amber Nenda / Navigate Pill (Screen 2) */}
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[760] p-3 md:p-4">
            <div className="mx-auto flex max-w-md flex-col gap-2.5 md:mx-0">
              {/* Amber Nenda / Navigate Pill */}
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`pointer-events-auto rounded-full px-3 py-1 text-[11px] font-bold shadow-card backdrop-blur ${
                    source === "api"
                      ? "bg-emerald-50/95 text-emerald-700"
                      : "bg-amber-50/95 text-amber-800"
                  }`}
                >
                  {source === "api" ? "Live Data" : "Demo Data"}
                </span>

                <button
                  type="button"
                  onClick={() => openRoutePreview(activeBuilding || undefined)}
                  className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[#F59E0B] px-5 py-2.5 text-sm font-bold text-[#0B2545] shadow-float transition hover:brightness-105 active:scale-[0.98]"
                >
                  <IconNavigateArrow size={14} />
                  <span>Nenda / Navigate</span>
                </button>
              </div>

              {/* Karibu MUST / Selected Building Preview Card */}
              <button
                type="button"
                onClick={() => activeBuilding && setScreenMode("details")}
                className="pointer-events-auto flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white/98 p-3 text-left shadow-float backdrop-blur transition hover:border-[#1D6FD8]"
              >
                <img
                  src={activeBuilding?.image || "/images/placeholder-building.svg"}
                  alt={activeBuilding?.name || "MUST Campus"}
                  className="h-16 w-20 flex-none rounded-xl bg-slate-100 object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = "/images/placeholder-building.svg";
                  }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate font-heading text-sm font-bold text-[#0B2545]">
                      {selected ? selected.name : "Karibu MUST (Main Campus)"}
                    </p>
                    {selected && favorites.includes(selected.id) && (
                      <IconStar size={13} filled className="flex-none text-[#F59E0B]" />
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {selected
                      ? `${selected.shortCode}${activeDistance !== null ? ` · ${formatMeters(activeDistance)}` : ""}`
                      : `${filtered.length} maeneo yamepatikana · Gusa kuona maelezo`}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D6FD8]">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {userCoords ? "GPS iko tayari" : "Gusa kuona ghorofa & maelekezo"}
                  </p>
                </div>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Screen 3: Tafuta & Jamii */}
      <SearchCategoriesOverlay
        open={screenMode === "search"}
        buildings={buildings}
        userCoords={userCoords}
        onClose={() => setScreenMode("home")}
        onSelectBuilding={handleSelectFromSearch}
        onPickCategory={(cat) => {
          setCategory(cat);
          setScreenMode("home");
          showToast(`Imepanga category: ${cat}`);
        }}
      />

      {/* Screen 4: Njia & Makadirio (Route & ETA) */}
      {screenMode === "route" && activeBuilding && (
        <RouteEtaSheet
          destination={activeBuilding}
          userCoords={userCoords}
          route={route}
          travelMode={travelMode}
          loading={routeLoading}
          onChangeMode={setTravelMode}
          onBack={() => setScreenMode("home")}
          onRequestLocation={() => requestLocation().catch(() => {})}
          onStartNavigation={() => {
            setActiveStepIndex(0);
            setScreenMode("navigate");
          }}
        />
      )}

      {/* Screen 5: Uelekezaji wa Hatua kwa Hatua (Live Navigation) */}
      {screenMode === "navigate" && activeBuilding && (
        <LiveNavigationView
          destination={activeBuilding}
          userCoords={userCoords}
          route={route}
          travelMode={travelMode}
          activeStepIndex={activeStepIndex}
          onChangeStep={setActiveStepIndex}
          onRecenter={() => {
            if (userCoords) setRecenterSignal((n) => n + 1);
            else requestLocation().catch(() => {});
          }}
          onFinish={() => {
            setScreenMode("home");
            setRoute(null);
            showToast("Umefika! Safari imekamilika.");
          }}
        />
      )}

      {/* Screen 6: Maelezo ya Jengo (Building Details) */}
      {screenMode === "details" && activeBuilding && (
        <BuildingDetailsSheet
          building={activeBuilding}
          userCoords={userCoords}
          isFavorite={favorites.includes(activeBuilding.id)}
          onToggleFavorite={(id) => {
            const next = toggleFavorite(id);
            setFavorites(next);
            showToast(next.includes(id) ? "Imehifadhiwa kwenye vipendwa." : "Imeondolewa kwenye vipendwa.");
          }}
          onBack={() => setScreenMode("home")}
          onGetDirections={() => openRoutePreview(activeBuilding)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="pointer-events-none fixed left-1/2 top-28 z-[980] -translate-x-1/2 rounded-full bg-[#0B2545]/92 px-4 py-2 text-xs font-semibold text-white shadow-float backdrop-blur"
        >
          {toast}
        </div>
      )}

      {/* Gemini AI Campus Assistant (visible cleanly on Home screen) */}
      {screenMode === "home" && (
        <CampusAssistant
          userCoords={userCoords}
          selected={selected}
          drawerOpen={false}
          onSelectLocation={handleAssistantSelect}
          onRouteFound={handleAssistantRoute}
        />
      )}
    </main>
  );
}
