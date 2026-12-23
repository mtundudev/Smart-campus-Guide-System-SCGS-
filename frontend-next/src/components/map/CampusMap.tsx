"use client";

import { useEffect, useMemo } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, Polyline, CircleMarker, useMap } from "react-leaflet";
import type { Building, NavigationResponse, ScreenMode } from "@/types/campus";

type Props = {
  center: [number, number];
  buildings: Building[];
  allBuildings?: Building[];
  selected: Building | null;
  userCoords: { latitude: number; longitude: number } | null;
  route: NavigationResponse | null;
  mode: ScreenMode;
  activeStepIndex?: number;
  recenterSignal?: number;
  onSelect: (b: Building) => void;
};

function makeBuildingIcon(color: string, selected = false) {
  const s = selected ? 34 : 24;
  return L.divIcon({
    className: "",
    html: selected
      ? `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:${s}px;height:${s}px;">
           <span style="position:absolute;inset:-6px;border-radius:999px;background:rgba(245,158,11,0.28);"></span>
           <svg viewBox="0 0 24 24" width="32" height="32" style="filter:drop-shadow(0 4px 10px rgba(11,37,69,.32))">
             <path d="M12 21s-7-6.2-7-11.2a7 7 0 1 1 14 0c0 5-7 11.2-7 11.2Z" fill="#F59E0B" stroke="#ffffff" stroke-width="2"/>
             <circle cx="12" cy="9.8" r="2.6" fill="#ffffff"/>
           </svg>
         </div>`
      : `<div style="width:${s}px;height:${s}px;border-radius:999px;background:${color};border:3px solid #ffffff;box-shadow:0 4px 12px rgba(11,37,69,.22);display:grid;place-items:center;">
           <div style="width:6px;height:6px;border-radius:999px;background:#ffffff;"></div>
         </div>`,
    iconSize: [s, s],
    iconAnchor: [s / 2, selected ? s - 2 : s / 2],
    popupAnchor: [0, -14],
  });
}

function makeNavArrowIcon(angleDeg = 0) {
  return L.divIcon({
    className: "",
    html: `<div style="position:relative;width:44px;height:44px;display:grid;place-items:center;">
             <span style="position:absolute;inset:0;border-radius:999px;background:rgba(29,111,216,0.20);"></span>
             <div style="transform:rotate(${angleDeg}deg);width:32px;height:32px;border-radius:999px;background:#ffffff;box-shadow:0 4px 14px rgba(11,37,69,.28);display:grid;place-items:center;">
               <svg viewBox="0 0 24 24" width="20" height="20" fill="#1D6FD8">
                 <path d="M12 2 4.5 20.3l.7.7L12 18l6.8 3 .7-.7Z"/>
               </svg>
             </div>
           </div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

function categoryColor(category: Building["category"]): string {
  switch (category) {
    case "ofisi": return "#0B2545";
    case "maabara": return "#0EA5E9";
    case "maktaba": return "#1D6FD8";
    case "chakula": return "#F59E0B";
    case "huduma": return "#DC2626";
    case "michezo": return "#15803D";
    case "hostel": return "#6366F1";
    case "atm": return "#0D9488";
    default: return "#0F2C59";
  }
}

function MapController({
  selected,
  userCoords,
  routePoints,
  mode,
  activeStepIndex = 0,
  recenterSignal = 0,
}: {
  selected: Building | null;
  userCoords: { latitude: number; longitude: number } | null;
  routePoints: [number, number][];
  mode: ScreenMode;
  activeStepIndex?: number;
  recenterSignal?: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (mode === "navigate" && routePoints.length > 0) {
      const idx = Math.min(activeStepIndex, routePoints.length - 1);
      map.flyTo(routePoints[idx], 18, { duration: 0.7 });
      return;
    }
    if ((mode === "route" || routePoints.length >= 2) && routePoints.length >= 2) {
      map.fitBounds(L.latLngBounds(routePoints.map((p) => L.latLng(p[0], p[1]))), {
        paddingTopLeft: [40, 180],
        paddingBottomRight: [40, 240],
        maxZoom: 18,
      });
      return;
    }
    if (selected) {
      map.flyTo(selected.coords, Math.max(map.getZoom(), 17), { duration: 0.65 });
    }
  }, [selected, routePoints, mode, activeStepIndex, map]);

  useEffect(() => {
    if (recenterSignal > 0 && userCoords) {
      map.flyTo([userCoords.latitude, userCoords.longitude], 18, { duration: 0.65 });
    }
  }, [recenterSignal, userCoords, map]);

  return null;
}

export default function CampusMap({
  center,
  buildings,
  allBuildings,
  selected,
  userCoords,
  route,
  mode,
  activeStepIndex = 0,
  recenterSignal = 0,
  onSelect,
}: Props) {
  const lookupBuildings = allBuildings && allBuildings.length > 0 ? allBuildings : buildings;

  const routePoints = useMemo<[number, number][]>(() => {
    if (route && route.steps?.length) {
      const byBackendId = new Map<number, Building>();
      for (const b of lookupBuildings) if (b.backendId) byBackendId.set(b.backendId, b);
      const pts: [number, number][] = [];
      const start = byBackendId.get(route.start_location_id);
      if (start) pts.push(start.coords);
      for (const step of route.steps) {
        const to = byBackendId.get(step.to_location_id);
        if (to) pts.push(to.coords);
      }
      if (pts.length >= 2) return pts;
    }
    // Demo/fallback straight route line when user previews route in Screen 4/5 without backend edges
    if ((mode === "route" || mode === "navigate") && selected) {
      const origin: [number, number] = userCoords
        ? [userCoords.latitude, userCoords.longitude]
        : [center[0] + 0.0014, center[1] - 0.0012];
      // Slight gentle corner waypoint to echo clean campus path feel in demo mode
      const mid: [number, number] = [origin[0], selected.coords[1]];
      return [origin, mid, selected.coords];
    }
    return [];
  }, [route, lookupBuildings, selected, userCoords, mode, center]);

  const navMarkerPos = useMemo<{ pos: [number, number]; angle: number } | null>(() => {
    if (mode !== "navigate" || routePoints.length === 0) return null;
    const idx = Math.min(activeStepIndex, routePoints.length - 1);
    const cur = userCoords && idx === 0 ? ([userCoords.latitude, userCoords.longitude] as [number, number]) : routePoints[idx];
    const next = routePoints[Math.min(idx + 1, routePoints.length - 1)];
    const dLat = next[0] - cur[0];
    const dLng = next[1] - cur[1];
    const angle = dLat === 0 && dLng === 0 ? 0 : (Math.atan2(dLng, dLat) * 180) / Math.PI;
    return { pos: cur, angle };
  }, [mode, routePoints, activeStepIndex, userCoords]);

  return (
    <MapContainer center={center} zoom={16} className="h-full w-full" zoomControl={false}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>'
        url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
        maxZoom={20}
      />

      <MapController
        selected={selected}
        userCoords={userCoords}
        routePoints={routePoints}
        mode={mode}
        activeStepIndex={activeStepIndex}
        recenterSignal={recenterSignal}
      />

      {buildings.map((b) => {
        const isSelected = selected?.id === b.id;
        return (
          <Marker
            key={b.id}
            position={b.coords}
            icon={makeBuildingIcon(categoryColor(b.category), isSelected)}
            zIndexOffset={isSelected ? 800 : 100}
            eventHandlers={{ click: () => onSelect(b) }}
          >
            <Popup>
              <div style={{ minWidth: 170 }}>
                <div style={{ fontWeight: 700, color: "#0B2545", fontSize: 13 }}>{b.name}</div>
                <div style={{ fontSize: 11, color: "#64748B", marginTop: 2 }}>{b.shortCode}</div>
                <div style={{ fontSize: 12, color: "#334155", marginTop: 4 }}>{b.description}</div>
              </div>
            </Popup>
          </Marker>
        );
      })}

      {/* User blue GPS dot */}
      {userCoords && mode !== "navigate" && (
        <>
          <CircleMarker
            center={[userCoords.latitude, userCoords.longitude]}
            radius={22}
            pathOptions={{ color: "#1D6FD8", weight: 1, fillColor: "#1D6FD8", fillOpacity: 0.14 }}
          />
          <CircleMarker
            center={[userCoords.latitude, userCoords.longitude]}
            radius={8}
            pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#1D6FD8", fillOpacity: 1 }}
          >
            <Popup>Ulipo Sasa (My Location)</Popup>
          </CircleMarker>
        </>
      )}

      {/* Bright blue route polyline with white casing */}
      {routePoints.length >= 2 && (
        <>
          <Polyline positions={routePoints} pathOptions={{ color: "#FFFFFF", weight: 11, opacity: 0.92, lineCap: "round", lineJoin: "round" }} />
          <Polyline positions={routePoints} pathOptions={{ color: "#1D6FD8", weight: 6, opacity: 0.98, lineCap: "round", lineJoin: "round" }} />
        </>
      )}

      {/* Directional arrow marker for Screen 5 live nav */}
      {navMarkerPos && <Marker position={navMarkerPos.pos} icon={makeNavArrowIcon(navMarkerPos.angle)} zIndexOffset={1000} />}
    </MapContainer>
  );
}
