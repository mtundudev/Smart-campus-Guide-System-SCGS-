import { useEffect, useMemo } from "react";
import L from "leaflet";
import { useTranslation } from "react-i18next";
import { Circle, MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { useTheme } from "@/contexts/ThemeContext";
import { NAV_COLORS } from "@/styles/palette";
import { makeDotIcon } from "@/utils/leafletIcons";
import type { CampusBuilding } from "@/types";

function LocateControl({ target, label }: { target: [number, number] | null; label: string }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    const ctrl = new L.Control({ position: "topleft" });
    ctrl.onAdd = () => {
      const div = L.DomUtil.create("div", "leaflet-bar leaflet-control");
      const anchor = document.createElement("a");
      anchor.href = "#";
      anchor.setAttribute("aria-label", label);
      anchor.title = label;
      anchor.textContent = "◎";
      anchor.addEventListener("click", (e) => {
        e.preventDefault();
        map.flyTo(target, 16);
      });
      div.appendChild(anchor);
      return div;
    };
    ctrl.addTo(map);
    return () => {
      ctrl.remove();
    };
  }, [map, target, label]);
  return null;
}

function Recenter({ target }: { target: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(target, Math.max(map.getZoom(), 15));
  }, [map, target]);
  return null;
}

/** Compact campus map used as the dashboard centerpiece (real building data only). */
export default function DashboardMap({
  buildings,
  center,
  selectedId,
  onSelect,
  userCoords,
  routePath,
}: {
  buildings: CampusBuilding[];
  center: [number, number];
  selectedId?: number | null;
  onSelect?: (building: CampusBuilding) => void;
  userCoords?: { latitude: number; longitude: number } | null;
  routePath?: [number, number][];
}) {
  const { t } = useTranslation();
  const { resolved } = useTheme();
  const icon = useMemo(
    () => makeDotIcon(resolved === "dark" ? NAV_COLORS.primaryDark : NAV_COLORS.primaryLight),
    [resolved],
  );
  const destinationIcon = useMemo(() => makeDotIcon(NAV_COLORS.destination), []);
  const mapped = useMemo(
    () => buildings.filter((b) => b.latitude != null && b.longitude != null),
    [buildings],
  );
  return (
    <MapContainer center={center} zoom={16} style={{ height: "100%", width: "100%" }} scrollWheelZoom={false}>
      <TileLayer
        attribution="Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics"
        url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
      />
      <Recenter target={center} />
      <LocateControl
        target={userCoords ? [userCoords.latitude, userCoords.longitude] : null}
        label={t("dashboard.useMyLocation")}
      />
      {userCoords && (
        <>
          <Circle
            center={[userCoords.latitude, userCoords.longitude]}
            radius={25}
            pathOptions={{ color: NAV_COLORS.currentLocation, fillColor: NAV_COLORS.currentLocation, fillOpacity: 0.25 }}
          />
          <Marker position={[userCoords.latitude, userCoords.longitude]} icon={icon}>
            <Tooltip permanent direction="top" offset={[0, -14]}>
              {t("map.yourPosition")}
            </Tooltip>
          </Marker>
        </>
      )}
      {routePath && routePath.length > 1 && (
        <Polyline
          positions={routePath}
          pathOptions={{ color: resolved === "dark" ? NAV_COLORS.routeDark : NAV_COLORS.routeLight, weight: 5, dashArray: "8 8" }}
        />
      )}
      {mapped.map((building) => (
        <Marker
          key={building.id}
          position={[building.latitude as number, building.longitude as number]}
          icon={selectedId === building.id ? destinationIcon : icon}
          eventHandlers={onSelect ? { click: () => onSelect(building) } : undefined}
        >
          {selectedId === building.id && (
            <Tooltip permanent direction="top" offset={[0, -14]}>
              {building.building_name ?? building.building_code}
            </Tooltip>
          )}
          <Popup>
            <b>{building.building_name ?? building.building_code}</b>
            <br />
            {building.description}
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
