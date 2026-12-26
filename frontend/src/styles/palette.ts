/**
 * TypeScript mirror of the design-system tokens in globals.css, for places
 * CSS classes cannot reach (Leaflet/SVG paint options, inline badge styles).
 * Keep in sync with the CSS variables — these hex values are the spec palette.
 */
export const NAV_COLORS = {
  currentLocation: "#2563EB",
  routeLight: "#06B6D4",
  routeDark: "#22D3EE",
  destination: "#DC2626",
  success: "#16A34A",
  warning: "#D97706",
  restricted: "#991B1B",
  primaryLight: "#1457D9",
  primaryDark: "#4C8DFF",
  surfaceLight: "#FFFFFF",
  onPrimaryDark: "#071426",
  secondaryText: "#64748B",
} as const;

/** Hex with alpha suffix, e.g. withAlpha("#16A34A", "1A") -> soft tint background. */
export function withAlpha(hex: string, alphaHex: string): string {
  return `${hex}${alphaHex}`;
}

/** Soft tinted badge style: translucent brand color background + saturated text. */
export function badgeStyle(hex: string): { backgroundColor: string; color: string } {
  return { backgroundColor: withAlpha(hex, "1F"), color: hex };
}
