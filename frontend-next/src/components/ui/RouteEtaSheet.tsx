"use client";

import { estimateEtaSeconds, formatMeters, formatTime, haversineMeters } from "@/lib/api";
import { IconBack, IconPin, IconSwap, TravelModeIcon } from "@/lib/icons";
import type { Building, NavigationResponse, TravelMode } from "@/types/campus";

const TRAVEL_MODES: { value: TravelMode; label: string }[] = [
  { value: "walk", label: "Kwa Miguu" },
  { value: "bike", label: "Baiskeli / Pikipiki" },
  { value: "drive", label: "Gari" },
];

type Props = {
  destination: Building;
  userCoords: { latitude: number; longitude: number } | null;
  route: NavigationResponse | null;
  travelMode: TravelMode;
  loading: boolean;
  onChangeMode: (mode: TravelMode) => void;
  onBack: () => void;
  onStartNavigation: () => void;
  onRequestLocation: () => void;
};

export default function RouteEtaSheet({
  destination,
  userCoords,
  route,
  travelMode,
  loading,
  onChangeMode,
  onBack,
  onStartNavigation,
  onRequestLocation,
}: Props) {
  const rawDistance = route?.total_distance
    ? route.total_distance
    : userCoords
    ? haversineMeters([userCoords.latitude, userCoords.longitude], destination.coords)
    : 220;

  const etaSeconds = estimateEtaSeconds(
    rawDistance,
    travelMode,
    travelMode === "walk" ? route?.total_estimated_time : undefined
  );

  const originLabel = route?.start_name
    ? route.start_name
    : userCoords
    ? "Ulipo Sasa (My Location)"
    : "Chagua / Ruhusu GPS";

  return (
    <>
      {/* Floating top Origin/Destination Card (Screen 4) */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[800] p-3 md:p-4">
        <div className="pointer-events-auto mx-auto max-w-md rounded-2xl border border-slate-200 bg-white/98 p-3 shadow-float backdrop-blur">
          <div className="flex items-start gap-2.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="Rudi nyuma"
              className="mt-1 grid h-9 w-9 flex-none place-items-center rounded-xl text-[#0B2545] hover:bg-slate-100"
            >
              <IconBack size={18} />
            </button>

            <div className="flex-1 space-y-2">
              <button
                type="button"
                onClick={onRequestLocation}
                className="flex h-10 w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <span className="h-2.5 w-2.5 flex-none rounded-full bg-[#1D6FD8] ring-4 ring-blue-100" />
                <span className="truncate">{originLabel}</span>
              </button>
              <div className="flex h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0B2545]">
                <IconPin size={15} className="flex-none text-[#F59E0B]" />
                <span className="truncate">{destination.name}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onRequestLocation}
              title="Sasisha eneo langu"
              aria-label="Sasisha eneo langu"
              className="mt-6 grid h-9 w-9 flex-none place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
            >
              <IconSwap size={16} />
            </button>
          </div>

          {/* Travel Mode Selector */}
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
            {TRAVEL_MODES.map((m) => {
              const active = travelMode === m.value;
              const modeEta = estimateEtaSeconds(
                rawDistance,
                m.value,
                m.value === "walk" ? route?.total_estimated_time : undefined
              );
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => onChangeMode(m.value)}
                  className={`flex flex-col items-center rounded-xl border px-2 py-2 text-center transition ${
                    active
                      ? "border-[#1D6FD8] bg-blue-50 text-[#1D6FD8]"
                      : "border-transparent bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <TravelModeIcon mode={m.value} size={18} />
                  <span className="mt-1 truncate text-[10px] font-bold">{m.label}</span>
                  <span className="text-[10px] font-medium opacity-80">{formatTime(modeEta)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Route Summary Sheet (Screen 4) */}
      <div className="fixed inset-x-0 bottom-0 z-[850] p-3 md:p-4">
        <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-float">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate font-heading text-lg font-bold text-[#0B2545]">
                {destination.name}
              </h2>
              <p className="mt-0.5 text-sm font-semibold text-[#1D6FD8]">
                {loading ? "Inahesabu njia..." : `${formatTime(etaSeconds)} · ${formatMeters(rawDistance)}`}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {route
                  ? `Njia rasmi ya kampasi (${route.steps.length} hatua)`
                  : destination.backendId
                  ? "Ruhusu GPS kwa njia ya hatua kwa hatua"
                  : "Makadirio ya moja kwa moja (Demo mode)"}
              </p>
            </div>
            <div className="flex flex-none flex-col items-end">
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#1D6FD8]">
                <TravelModeIcon mode={travelMode} size={13} />
                {travelMode === "walk" ? "Miguu" : travelMode === "bike" ? "Baiskeli" : "Gari"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartNavigation}
            disabled={loading}
            className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-2xl bg-[#1D6FD8] px-5 text-sm font-bold text-white shadow-soft transition hover:bg-blue-700 disabled:opacity-60"
          >
            {loading ? "Subiri kidogo..." : "Anza Safari / Start Navigation"}
          </button>
        </div>
      </div>
    </>
  );
}
