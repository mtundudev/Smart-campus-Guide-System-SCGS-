import L from "leaflet";
import { NAV_COLORS } from "@/styles/palette";

/** Shared Leaflet div-icons (kept out of palette.ts so badge-only pages don't bundle Leaflet). */
export function makeDotIcon(color: string) {
  return L.divIcon({
    className: "",
    html: `<div style="width:18px;height:18px;border-radius:9999px;background:${color};border:3px solid ${NAV_COLORS.surfaceLight};box-shadow:0 1px 4px rgba(0,0,0,.4)"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

export function makeStarIcon(color: string) {
  return L.divIcon({
    className: "",
    html: `<div style="font-size:26px;line-height:1;color:${color};text-shadow:0 1px 3px rgba(0,0,0,.45)">★</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}
