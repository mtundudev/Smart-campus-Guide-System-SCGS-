"use client";

import type { Building, NavigationResponse } from "@/types/campus";
import { formatMeters, formatTime } from "@/lib/api";

type Props = {
  building: Building | null;
  route: NavigationResponse | null;
  loading: boolean;
  onClose: () => void;
  onDirections: () => void;
  onClearRoute: () => void;
};

export default function BuildingDrawer({ building, route, loading, onClose, onDirections, onClearRoute }: Props) {
  const open = Boolean(building);

  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-[900] transition-transform duration-300 ${open ? "translate-y-0" : "translate-y-[110%]"}`}
      aria-hidden={!open}
    >
      <div className="mx-auto max-w-4xl px-3 pb-3 md:px-4 md:pb-4">
        <div className="rounded-2xl border border-slate-200 bg-white shadow-float">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="h-1.5 w-12 rounded-full bg-slate-200 md:hidden" aria-hidden="true" />
            <p className="hidden text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Maelezo ya Eneo</p>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-500 hover:bg-slate-50 hover:text-slate-700"
            >
              Funga
            </button>
          </div>

          {building && (
            <div className="grid gap-4 p-4 md:grid-cols-[220px_minmax(0,1fr)]">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                {/* Use plain img to avoid Next image domain config issues for local/unknown paths */}
                <img
                  src={building.image}
                  alt={building.name}
                  className="h-40 w-full object-cover md:h-full md:min-h-[180px]"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = "/images/placeholder-building.svg";
                  }}
                />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-brand-teal">{building.category}</p>
                    <h2 className="mt-1 font-heading text-2xl font-bold text-brand-primary">{building.name}</h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {building.buildingName || "MUST Campus"} {building.floorName ? `· ${building.floorName}` : ""} {building.shortCode ? `· ${building.shortCode}` : ""}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${building.indoor === false ? "bg-amber-50 text-amber-700" : "bg-blue-50 text-blue-700"}`}>
                    {building.indoor === false ? "Outdoor" : "Indoor"}
                  </span>
                </div>

                <p className="mt-3 text-sm leading-6 text-slate-700">{building.description}</p>

                <div className="mt-4 flex flex-wrap gap-2 text-xs">
                  {building.accessible && <span className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-700">Accessible</span>}
                  {building.roomType && <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-600">{building.roomType}</span>}
                </div>

                <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={onDirections}
                    disabled={loading}
                    className="inline-flex items-center justify-center rounded-xl bg-brand-secondary px-5 py-3 text-sm font-bold text-slate-900 transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? "Inahesabu njia..." : "Pata Maelekezo"}
                  </button>
                  {route && (
                    <button
                      type="button"
                      onClick={onClearRoute}
                      className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Futa Njia
                    </button>
                  )}
                  <p className="text-xs text-slate-500">Ruhusa ya location itaombwa tu ukibonyeza “Pata Maelekezo”.</p>
                </div>

                {route && (
                  <div className="mt-4 rounded-xl border border-sky-100 bg-sky-50/60 p-3">
                    <p className="text-sm font-semibold text-slate-800">
                      Umbali: {formatMeters(route.total_distance)} · Muda: {formatTime(route.total_estimated_time)}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Kutoka: {route.start_name || `Location #${route.start_location_id}`} → {route.end_name || building.name}
                    </p>
                    {route.steps?.length > 0 && (
                      <ol className="mt-3 space-y-2 text-xs text-slate-700">
                        {route.steps.map((step, i) => (
                          <li key={`${step.route_id}-${i}`} className="flex gap-2">
                            <span className="mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-full bg-sky-100 font-bold text-sky-700">{i + 1}</span>
                            <span>
                              <span className="font-medium">{step.from_name}</span> → <span className="font-medium">{step.to_name}</span>
                              <span className="text-slate-500"> ({formatMeters(step.distance)} · {formatTime(step.estimated_time)})</span>
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}
                    {route.steps?.length === 0 && (
                      <p className="mt-2 text-xs text-slate-600">Uko karibu sana na destination.</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
